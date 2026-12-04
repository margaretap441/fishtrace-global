-- FishTrace Global - Migration 0003: batch workflow (create, submit, verify, list) + document bucket

-- Private storage bucket for documents (skipped when the storage schema is absent, e.g. plain Postgres tests)
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public) values ('documents', 'documents', false)
    on conflict (id) do nothing;
  end if;
end $$;

-- Verified data is frozen: core batch fields and catch data cannot change outside DRAFT / REVISION_REQUIRED.
create function guard_batch_edit() returns trigger language plpgsql as $$
begin
  if old.status not in ('DRAFT','REVISION_REQUIRED')
     and (new.total_weight_kg, new.vessel_id, new.product_form, new.exporter_id)
         is distinct from (old.total_weight_kg, old.vessel_id, old.product_form, old.exporter_id) then
    raise exception 'Batch % is locked (status %). Core fields cannot change.', old.code, old.status;
  end if;
  return new;
end $$;
create trigger trg_batch_guard before update on batches for each row execute function guard_batch_edit();

create function guard_catch_edit() returns trigger language plpgsql as $$
declare s batch_status;
begin
  select status into s from batches where id = old.batch_id;
  if s not in ('DRAFT','REVISION_REQUIRED') then
    raise exception 'Catch data is locked while batch status is %', s;
  end if;
  return new;
end $$;
create trigger trg_catch_guard before update on batch_catches for each row execute function guard_catch_edit();

create function create_batch(
  p_exporter_id uuid, p_vessel_id uuid, p_form product_form, p_total numeric, p_catch jsonb
) returns uuid language plpgsql as $$
declare v_id uuid;
begin
  if not exists (select 1 from vessels where id = p_vessel_id and exporter_id = p_exporter_id) then
    raise exception 'Vessel does not belong to this exporter';
  end if;
  -- ledger invariant: available + reserved + sold = total, so a new batch starts fully available
  -- (it is not sellable until LISTED)
  insert into batches(exporter_id, vessel_id, product_form, total_weight_kg, available_kg)
  values (p_exporter_id, p_vessel_id, p_form, p_total, p_total)
  returning id into v_id;

  insert into batch_catches(batch_id, species_name, scientific_name, catch_date, catch_time, catch_lat, catch_lng,
    general_origin, fishery_management_area, fishing_method, fish_count, avg_weight_kg, product_condition,
    landing_date, landing_port)
  values (v_id, p_catch->>'species_name', p_catch->>'scientific_name', (p_catch->>'catch_date')::date,
    nullif(p_catch->>'catch_time','')::time, nullif(p_catch->>'catch_lat','')::numeric, nullif(p_catch->>'catch_lng','')::numeric,
    p_catch->>'general_origin', p_catch->>'fishery_management_area', p_catch->>'fishing_method',
    nullif(p_catch->>'fish_count','')::int, nullif(p_catch->>'avg_weight_kg','')::numeric, p_catch->>'product_condition',
    nullif(p_catch->>'landing_date','')::date, p_catch->>'landing_port');
  return v_id;
end $$;

create function submit_batch(p_batch_id uuid, p_exporter_id uuid) returns void
language plpgsql as $$
declare b batches;
begin
  select * into b from batches where id = p_batch_id and exporter_id = p_exporter_id for update;
  if not found then raise exception 'Batch not found'; end if;
  if b.status not in ('DRAFT','REVISION_REQUIRED') then
    raise exception 'Batch % cannot be submitted from status %', b.code, b.status;
  end if;
  if not exists (select 1 from exporters where id = p_exporter_id and verification_status = 'VERIFIED') then
    raise exception 'Exporter is not verified yet';
  end if;
  if not exists (select 1 from vessels where id = b.vessel_id and verification_status = 'VERIFIED') then
    raise exception 'Vessel is not verified yet';
  end if;
  update batches
     set status = 'PENDING_VERIFICATION',
         version = case when b.status = 'REVISION_REQUIRED' then b.version + 1 else b.version end
   where id = b.id;
end $$;

-- Admin decision. Appends an immutable record that freezes what was verified (snapshot + SHA-256).
create function decide_batch(
  p_batch_id uuid, p_admin_id uuid, p_decision verification_status, p_notes text, p_reason text
) returns char(64) language plpgsql as $$
declare b batches; c batch_catches; snap jsonb; h char(64);
begin
  if p_decision not in ('VERIFIED','REJECTED','REVISION_REQUIRED') then
    raise exception 'Invalid decision %', p_decision;
  end if;
  if p_decision in ('REJECTED','REVISION_REQUIRED') and coalesce(trim(p_reason),'') = '' then
    raise exception 'A reason is required for %', p_decision;
  end if;

  select * into b from batches where id = p_batch_id for update;
  if not found then raise exception 'Batch not found'; end if;
  if b.status <> 'PENDING_VERIFICATION' then
    raise exception 'Batch % is not pending verification (status %)', b.code, b.status;
  end if;
  select * into c from batch_catches where batch_id = b.id;

  snap := jsonb_build_object(
    'code', b.code, 'version', b.version, 'exporter_id', b.exporter_id, 'vessel_id', b.vessel_id,
    'product_form', b.product_form, 'total_weight_kg', b.total_weight_kg, 'catch', to_jsonb(c));
  h := encode(digest(snap::text, 'sha256'), 'hex');

  insert into batch_verifications(batch_id, batch_version, admin_id, decision, notes, rejection_reason, metadata_snapshot, metadata_hash)
  values (b.id, b.version, p_admin_id, p_decision, p_notes, p_reason, snap, h);

  update batches
     set status = p_decision::text::batch_status,
         metadata_hash = case when p_decision = 'VERIFIED' then h else metadata_hash end
   where id = b.id;
  return h;
end $$;

-- Exporter lists a verified batch: Listing Eligibility -> READY_FOR_LISTING -> LISTED
create function publish_listing(
  p_batch_id uuid, p_exporter_id uuid, p_price bigint, p_currency char(3), p_min_kg numeric
) returns uuid language plpgsql as $$
declare b batches; v_id uuid;
begin
  select * into b from batches where id = p_batch_id and exporter_id = p_exporter_id for update;
  if not found then raise exception 'Batch not found'; end if;
  if b.status not in ('VERIFIED','READY_FOR_LISTING') then
    raise exception 'Batch % must be VERIFIED before listing (status %)', b.code, b.status;
  end if;
  if p_min_kg > b.total_weight_kg then raise exception 'Minimum order exceeds batch weight'; end if;
  if not check_listing_eligibility(b.id) then
    raise exception 'Listing eligibility not met: needs verified catch evidence and verified storage record';
  end if;

  update batches set status = 'READY_FOR_LISTING' where id = b.id;
  insert into marketplace_listings(batch_id, price_per_kg, currency, min_order_kg)
  values (b.id, p_price, p_currency, p_min_kg) returning id into v_id;
  perform open_batch_stock(b.id);       -- sets LISTED
  return v_id;
end $$;
