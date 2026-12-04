-- FishTrace Global - Migration 0002: transactional functions + Row Level Security

-- ============ STOCK & ORDER FUNCTIONS ============
-- Row lock on the batch inside one transaction prevents overselling.

create function check_listing_eligibility(p_batch_id uuid) returns boolean
language sql stable as $$
  select exists (
    select 1 from batches b
    join exporters e on e.id = b.exporter_id
    where b.id = p_batch_id
      and e.verification_status = 'VERIFIED'
      and b.status in ('VERIFIED','READY_FOR_LISTING','LISTED')
      and exists (select 1 from documents d where d.batch_id = b.id
                  and d.doc_type = 'CATCH_EVIDENCE' and d.verification_status = 'VERIFIED')
      and exists (select 1 from batch_storage_records s where s.batch_id = b.id
                  and s.verification_status = 'VERIFIED')
  );
$$;

-- Open stock when a batch becomes LISTED (called by the API after list_batch succeeds)
create function open_batch_stock(p_batch_id uuid) returns void
language plpgsql as $$
begin
  if not check_listing_eligibility(p_batch_id) then
    raise exception 'Batch % is not eligible for listing', p_batch_id;
  end if;
  update batches
     set available_kg = total_weight_kg - reserved_kg - sold_kg,
         status = 'LISTED'
   where id = p_batch_id;
end $$;

create function create_order_from_offer(p_offer_id uuid, p_reservation_hours int default 72)
returns uuid language plpgsql as $$
declare
  o offers; b batches; v_order uuid; v_total bigint;
begin
  select * into o from offers where id = p_offer_id and status = 'ACCEPTED' for update;
  if not found then raise exception 'Offer % not found or not accepted', p_offer_id; end if;

  select * into b from batches where id = o.batch_id for update;   -- serialises competing orders
  if b.status <> 'LISTED' then raise exception 'Batch % is not listed', b.code; end if;
  if b.available_kg < o.quantity_kg then
    raise exception 'Insufficient stock for % (available %, requested %)', b.code, b.available_kg, o.quantity_kg;
  end if;

  v_total := round(o.quantity_kg * o.price_per_kg)::bigint;       -- whole yen

  update batches
     set available_kg = available_kg - o.quantity_kg,
         reserved_kg  = reserved_kg + o.quantity_kg
   where id = b.id;

  insert into orders(offer_id, importer_id, exporter_id, destination_country, destination_port, currency, total_price)
  values (o.id, o.importer_id, o.exporter_id, o.destination_country, o.destination_port, o.currency, v_total)
  returning id into v_order;

  insert into order_items(order_id, batch_id, quantity_kg, price_per_kg, line_total, reservation_expires_at)
  values (v_order, b.id, o.quantity_kg, o.price_per_kg, v_total, now() + make_interval(hours => p_reservation_hours));

  return v_order;
end $$;

-- reserved -> sold (call when payment is confirmed)
create function finalize_order_stock(p_order_id uuid) returns void
language plpgsql as $$
declare i order_items;
begin
  for i in select * from order_items where order_id = p_order_id and reservation_status = 'RESERVED' for update loop
    perform 1 from batches where id = i.batch_id for update;
    update batches set reserved_kg = reserved_kg - i.quantity_kg, sold_kg = sold_kg + i.quantity_kg
     where id = i.batch_id;
    update order_items set reservation_status = 'CONFIRMED', reservation_expires_at = null where id = i.id;
  end loop;
  update batches set status = 'SOLD_OUT'
   where status = 'LISTED' and available_kg = 0 and reserved_kg = 0
     and id in (select batch_id from order_items where order_id = p_order_id);
end $$;

-- reserved -> available (cancel or expiry)
create function release_order_stock(p_order_id uuid) returns void
language plpgsql as $$
declare i order_items;
begin
  for i in select * from order_items where order_id = p_order_id and reservation_status = 'RESERVED' for update loop
    perform 1 from batches where id = i.batch_id for update;
    update batches set reserved_kg = reserved_kg - i.quantity_kg, available_kg = available_kg + i.quantity_kg
     where id = i.batch_id;
    update order_items set reservation_status = 'RELEASED' where id = i.id;
  end loop;
end $$;

-- run from a scheduled job (pg_cron or Supabase cron) every few minutes
create function release_expired_reservations() returns int
language plpgsql as $$
declare r record; n int := 0;
begin
  for r in select distinct order_id from order_items
           where reservation_status = 'RESERVED' and reservation_expires_at < now() loop
    perform release_order_stock(r.order_id);
    update orders set order_status = 'CANCELLED' where id = r.order_id and order_status = 'CREATED';
    n := n + 1;
  end loop;
  return n;
end $$;

-- shipped quantity per order item must never exceed ordered quantity
create function check_shipment_item_qty() returns trigger language plpgsql as $$
declare ordered numeric; shipped numeric;
begin
  select quantity_kg into ordered from order_items where id = new.order_item_id for update;
  select coalesce(sum(quantity_kg),0) into shipped from shipment_items
   where order_item_id = new.order_item_id and id is distinct from new.id;
  if shipped + new.quantity_kg > ordered then
    raise exception 'Shipment quantity exceeds ordered quantity';
  end if;
  return new;
end $$;
create trigger trg_shipment_item_qty before insert or update on shipment_items
  for each row execute function check_shipment_item_qty();

-- ============ RLS ============
create function auth_role() returns user_role language sql stable security definer set search_path = public as $$
  select role from users where id = auth.uid()
$$;
create function my_exporter_id() returns uuid language sql stable security definer set search_path = public as $$
  select id from exporters where user_id = auth.uid()
$$;
create function my_importer_id() returns uuid language sql stable security definer set search_path = public as $$
  select id from importers where user_id = auth.uid()
$$;
create function is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'ADMIN' and account_status = 'ACTIVE' from users where id = auth.uid()), false)
$$;

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- Deny by default. The Next.js API uses the service role for writes and re-validates
-- role and ownership server-side; these policies are defense in depth for direct reads.

create policy users_self on users for select using (id = auth.uid() or is_admin());
create policy profiles_self on user_profiles for select using (user_id = auth.uid() or is_admin());
create policy wallets_self on wallet_connections for select using (user_id = auth.uid() or is_admin());

create policy exporters_read on exporters for select
  using (user_id = auth.uid() or is_admin());
create policy importers_read on importers for select
  using (user_id = auth.uid() or is_admin());

create policy vessels_read on vessels for select
  using (exporter_id = my_exporter_id() or is_admin());

create policy batches_read on batches for select using (
  exporter_id = my_exporter_id() or is_admin()
  or status = 'LISTED'
  or id in (select oi.batch_id from order_items oi join orders o on o.id = oi.order_id
            where o.importer_id = my_importer_id())
);
create policy catches_read on batch_catches for select using (
  exists (select 1 from batches b where b.id = batch_id
          and (b.exporter_id = my_exporter_id() or is_admin()))
);  -- importers get catch data via the API, which strips sensitive coordinates

create policy storage_read on batch_storage_records for select using (
  exists (select 1 from batches b where b.id = batch_id
          and (b.exporter_id = my_exporter_id() or is_admin() or b.status = 'LISTED'))
);
create policy templogs_read on temperature_logs for select using (
  exists (select 1 from batch_storage_records s join batches b on b.id = s.batch_id
          where s.id = storage_record_id
            and (b.exporter_id = my_exporter_id() or is_admin() or b.status = 'LISTED'))
);
create policy thresholds_read on temperature_thresholds for select using (auth.uid() is not null);

create policy listings_read on marketplace_listings for select
  using (status = 'ACTIVE' or is_admin()
         or batch_id in (select id from batches where exporter_id = my_exporter_id()));

create policy offers_read on offers for select
  using (importer_id = my_importer_id() or exporter_id = my_exporter_id() or is_admin());
create policy orders_read on orders for select
  using (importer_id = my_importer_id() or exporter_id = my_exporter_id() or is_admin());
create policy order_items_read on order_items for select using (
  exists (select 1 from orders o where o.id = order_id
          and (o.importer_id = my_importer_id() or o.exporter_id = my_exporter_id() or is_admin()))
);
create policy shipments_read on shipments for select
  using (importer_id = my_importer_id() or exporter_id = my_exporter_id() or is_admin());
create policy shipment_items_read on shipment_items for select using (
  exists (select 1 from shipments s where s.id = shipment_id
          and (s.importer_id = my_importer_id() or s.exporter_id = my_exporter_id() or is_admin()))
);
create policy shipment_events_read on shipment_events for select using (
  exists (select 1 from shipments s where s.id = shipment_id
          and (s.importer_id = my_importer_id() or s.exporter_id = my_exporter_id() or is_admin()))
);

-- Documents: owner, admin, or order parties when access = ORDER_PARTIES
create policy documents_read on documents for select using (
  owner_id = auth.uid() or is_admin()
  or (access = 'ORDER_PARTIES' and batch_id in (
        select oi.batch_id from order_items oi join orders o on o.id = oi.order_id
        where o.importer_id = my_importer_id()))
);
create policy docver_read on document_verifications for select using (
  is_admin() or exists (select 1 from documents d where d.id = document_id and d.owner_id = auth.uid())
);
create policy batchver_read on batch_verifications for select using (
  is_admin() or exists (select 1 from batches b where b.id = batch_id and b.exporter_id = my_exporter_id())
);

create policy payments_read on payments for select using (
  exists (select 1 from orders o where o.id = order_id
          and (o.importer_id = my_importer_id() or o.exporter_id = my_exporter_id() or is_admin()))
);
create policy delivery_read on delivery_confirmations for select using (
  exists (select 1 from shipments s where s.id = shipment_id
          and (s.importer_id = my_importer_id() or s.exporter_id = my_exporter_id() or is_admin()))
);
create policy disputes_read on disputes for select
  using (raised_by = auth.uid() or is_admin()
         or order_id in (select id from orders where importer_id = my_importer_id() or exporter_id = my_exporter_id()));

create policy notifications_own on notifications for select using (user_id = auth.uid());
create policy notifications_mark_read on notifications for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy audit_admin on audit_logs for select using (is_admin());
create policy chaintx_read on blockchain_transactions for select using (
  is_admin() or wallet_address in (select wallet_address from wallet_connections where user_id = auth.uid())
);
-- No INSERT/UPDATE/DELETE policies elsewhere: all writes go through the server (service role).
