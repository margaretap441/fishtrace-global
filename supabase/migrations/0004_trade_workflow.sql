-- FishTrace Global - Migration 0004: offers, orders, payments, shipments, delivery, disputes
-- Every function takes the acting user id, derives the party (exporter/importer) itself, and checks ownership.

alter table offers add column proposed_by user_role not null default 'IMPORTER';
alter table offers add constraint offers_proposed_by_chk check (proposed_by in ('IMPORTER','EXPORTER'));

create function exporter_of_user(u uuid) returns uuid language sql stable as $$ select id from exporters where user_id = u $$;
create function importer_of_user(u uuid) returns uuid language sql stable as $$ select id from importers where user_id = u $$;

-- shipments that were cancelled no longer count against the ordered quantity
create or replace function check_shipment_item_qty() returns trigger language plpgsql as $$
declare ordered numeric; shipped numeric;
begin
  select quantity_kg into ordered from order_items where id = new.order_item_id for update;
  select coalesce(sum(si.quantity_kg),0) into shipped
    from shipment_items si join shipments s on s.id = si.shipment_id
   where si.order_item_id = new.order_item_id and s.status <> 'CANCELLED' and si.id is distinct from new.id;
  if shipped + new.quantity_kg > ordered then
    raise exception 'Shipment quantity exceeds ordered quantity';
  end if;
  return new;
end $$;

-- ============ OFFERS ============
create function create_offer(
  p_user uuid, p_batch uuid, p_qty numeric, p_price bigint, p_country char(2), p_port text, p_note text
) returns uuid language plpgsql as $$
declare imp uuid := importer_of_user(p_user); b batches; l marketplace_listings; v uuid;
begin
  if imp is null then raise exception 'Only importers can make offers'; end if;
  select * into b from batches where id = p_batch;
  if not found or b.status <> 'LISTED' then raise exception 'Batch is not available on the marketplace'; end if;
  select * into l from marketplace_listings where batch_id = b.id and status = 'ACTIVE';
  if not found then raise exception 'Listing is not active'; end if;
  if p_qty < l.min_order_kg then raise exception 'Quantity is below the minimum order (% kg)', l.min_order_kg; end if;
  if p_qty > b.available_kg then raise exception 'Quantity exceeds available stock (% kg)', b.available_kg; end if;

  insert into offers(batch_id, importer_id, exporter_id, quantity_kg, price_per_kg, currency,
                     destination_country, destination_port, note, expires_at, proposed_by)
  values (b.id, imp, b.exporter_id, p_qty, p_price, l.currency, p_country, p_port, p_note, now() + interval '7 days', 'IMPORTER')
  returning id into v;
  return v;
end $$;

-- Only the party whose turn it is may respond. ACCEPT creates the order and reserves stock atomically.
create function respond_offer(
  p_user uuid, p_offer uuid, p_action text, p_price bigint, p_qty numeric, p_note text
) returns jsonb language plpgsql as $$
declare o offers; b batches; responder_ok boolean; v_new uuid; v_order uuid;
begin
  select * into o from offers where id = p_offer for update;
  if not found then raise exception 'Offer not found'; end if;
  if o.status <> 'PENDING' then raise exception 'Offer is no longer open (status %)', o.status; end if;
  if o.expires_at is not null and o.expires_at < now() then raise exception 'Offer has expired'; end if;

  responder_ok := case o.proposed_by
    when 'IMPORTER' then exporter_of_user(p_user) = o.exporter_id
    else importer_of_user(p_user) = o.importer_id end;
  if not coalesce(responder_ok, false) then raise exception 'It is not your turn to respond to this offer'; end if;

  if p_action = 'ACCEPT' then
    update offers set status = 'ACCEPTED' where id = o.id;
    v_order := create_order_from_offer(o.id);
    return jsonb_build_object('status','ACCEPTED','order_id', v_order);
  elsif p_action = 'REJECT' then
    update offers set status = 'REJECTED', note = coalesce(p_note, note) where id = o.id;
    return jsonb_build_object('status','REJECTED');
  elsif p_action = 'COUNTER' then
    if p_price is null and p_qty is null then raise exception 'A counter offer needs a new price or quantity'; end if;
    select * into b from batches where id = o.batch_id;
    if coalesce(p_qty, o.quantity_kg) > b.available_kg then raise exception 'Quantity exceeds available stock'; end if;
    update offers set status = 'COUNTERED' where id = o.id;
    insert into offers(batch_id, importer_id, exporter_id, parent_offer_id, quantity_kg, price_per_kg, currency,
                       destination_country, destination_port, note, expires_at, proposed_by)
    values (o.batch_id, o.importer_id, o.exporter_id, o.id, coalesce(p_qty, o.quantity_kg), coalesce(p_price, o.price_per_kg),
            o.currency, o.destination_country, o.destination_port, p_note, now() + interval '7 days',
            case o.proposed_by when 'IMPORTER' then 'EXPORTER'::user_role else 'IMPORTER'::user_role end)
    returning id into v_new;
    return jsonb_build_object('status','COUNTERED','offer_id', v_new);
  end if;
  raise exception 'Unknown action %', p_action;
end $$;

create function expire_offers() returns int language plpgsql as $$
declare n int;
begin
  update offers set status = 'EXPIRED' where status = 'PENDING' and expires_at < now();
  get diagnostics n = row_count;
  return n;
end $$;

-- ============ PAYMENTS (bank transfer record or simulation; no bank details stored) ============
create function record_payment(
  p_user uuid, p_order uuid, p_amount bigint, p_method payment_method, p_ref text, p_proof uuid
) returns uuid language plpgsql as $$
declare o orders; v uuid;
begin
  select * into o from orders where id = p_order for update;
  if not found or o.importer_id is distinct from importer_of_user(p_user) then raise exception 'Order not found'; end if;
  if o.order_status <> 'CREATED' then raise exception 'Order is not awaiting payment (status %)', o.order_status; end if;
  if o.payment_status not in ('UNPAID','FAILED') then raise exception 'A payment is already recorded for this order'; end if;
  if exists (select 1 from order_items where order_id = o.id and reservation_status <> 'RESERVED') then
    raise exception 'Reservation is no longer active';
  end if;
  if p_amount <> o.total_price then raise exception 'Amount must equal the order total (% %)', o.total_price, o.currency; end if;

  insert into payments(order_id, amount, currency, method, status, reference, proof_document_id, paid_at)
  values (o.id, p_amount, o.currency, p_method, 'PENDING_CONFIRMATION', p_ref, p_proof, now()) returning id into v;
  update orders set payment_status = 'PENDING_CONFIRMATION' where id = o.id;
  return v;
end $$;

create function confirm_payment(p_user uuid, p_payment uuid, p_confirm boolean) returns void
language plpgsql as $$
declare p payments; o orders;
begin
  select * into p from payments where id = p_payment for update;
  if not found then raise exception 'Payment not found'; end if;
  select * into o from orders where id = p.order_id for update;
  if o.exporter_id is distinct from exporter_of_user(p_user) then raise exception 'Payment not found'; end if;
  if p.status <> 'PENDING_CONFIRMATION' then raise exception 'Payment is not pending confirmation'; end if;

  if p_confirm then
    update payments set status = 'PAID', confirmed_by = p_user where id = p.id;
    update orders set payment_status = 'PAID', order_status = 'CONFIRMED' where id = o.id;
    perform finalize_order_stock(o.id);          -- reserved -> sold
  else
    update payments set status = 'FAILED', confirmed_by = p_user where id = p.id;
    update orders set payment_status = 'FAILED' where id = o.id;
  end if;
end $$;

create function cancel_order(p_user uuid, p_order uuid, p_reason text) returns void
language plpgsql as $$
declare o orders;
begin
  select * into o from orders where id = p_order for update;
  if not found or (o.importer_id is distinct from importer_of_user(p_user) and o.exporter_id is distinct from exporter_of_user(p_user)) then
    raise exception 'Order not found';
  end if;
  if o.order_status <> 'CREATED' or o.payment_status = 'PAID' then
    raise exception 'Only unpaid orders that have not started can be cancelled';
  end if;
  perform release_order_stock(o.id);              -- reserved -> available
  update orders set order_status = 'CANCELLED' where id = o.id;
end $$;

-- ============ SHIPMENTS ============
create function shipment_transition_ok(o shipment_status, n shipment_status) returns boolean
language sql immutable as $$
  select case o
    when 'PENDING' then n in ('AWAITING_DOCUMENTS','CANCELLED')
    when 'AWAITING_DOCUMENTS' then n in ('EXPORT_READY','CANCELLED')
    when 'EXPORT_READY' then n in ('CUSTOMS_PROCESSING','SHIPPED','CANCELLED')
    when 'CUSTOMS_PROCESSING' then n in ('SHIPPED','CANCELLED')
    when 'SHIPPED' then n = 'IN_TRANSIT'
    when 'IN_TRANSIT' then n = 'ARRIVED'
    when 'ARRIVED' then n in ('CUSTOMS_INSPECTION','DELIVERED')
    when 'CUSTOMS_INSPECTION' then n in ('DELIVERED','DISPUTED')
    else false end
$$;

create function refresh_order_status(p_order uuid) returns void language plpgsql as $$
declare o orders;
begin
  select * into o from orders where id = p_order for update;
  if o.order_status in ('CANCELLED','CREATED') then return; end if;
  if exists (select 1 from disputes d where d.order_id = o.id and d.status in ('OPEN','UNDER_REVIEW'))
     or exists (select 1 from shipments s where s.order_id = o.id and s.status = 'DISPUTED') then
    update orders set order_status = 'DISPUTED' where id = o.id;
  elsif not exists (select 1 from order_items oi where oi.order_id = o.id and oi.quantity_kg >
          coalesce((select sum(si.quantity_kg) from shipment_items si join shipments s on s.id = si.shipment_id
                    where si.order_item_id = oi.id and s.status <> 'CANCELLED'), 0))
        and not exists (select 1 from shipments s where s.order_id = o.id and s.status not in ('DELIVERED','CANCELLED')) then
    update orders set order_status = 'COMPLETED' where id = o.id;
  elsif exists (select 1 from shipments s where s.order_id = o.id and s.status <> 'CANCELLED') then
    update orders set order_status = 'IN_SHIPMENT' where id = o.id;
  else
    update orders set order_status = 'CONFIRMED' where id = o.id;
  end if;
end $$;

create function create_shipment(p_user uuid, p_order uuid, p_items jsonb, p_info jsonb) returns uuid
language plpgsql as $$
declare o orders; v uuid; it jsonb; oi order_items;
begin
  select * into o from orders where id = p_order for update;
  if not found or o.exporter_id is distinct from exporter_of_user(p_user) then raise exception 'Order not found'; end if;
  if o.order_status not in ('CONFIRMED','IN_SHIPMENT') then
    raise exception 'Order must be paid and confirmed before shipping (status %)', o.order_status;
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'A shipment needs at least one item'; end if;

  insert into shipments(order_id, exporter_id, importer_id, container_number, seal_number, departure_port, destination_port,
                        shipping_company, departure_date, estimated_arrival, bill_of_lading_number)
  values (o.id, o.exporter_id, o.importer_id, p_info->>'container_number', p_info->>'seal_number', p_info->>'departure_port',
          coalesce(p_info->>'destination_port', o.destination_port), p_info->>'shipping_company',
          nullif(p_info->>'departure_date','')::date, nullif(p_info->>'estimated_arrival','')::date, p_info->>'bill_of_lading_number')
  returning id into v;

  for it in select * from jsonb_array_elements(p_items) loop
    select * into oi from order_items where id = (it->>'order_item_id')::uuid and order_id = o.id;
    if not found then raise exception 'Order item does not belong to this order'; end if;
    if oi.reservation_status <> 'CONFIRMED' then raise exception 'Order item stock is not confirmed'; end if;
    insert into shipment_items(shipment_id, order_item_id, batch_id, quantity_kg)
    values (v, oi.id, oi.batch_id, (it->>'quantity_kg')::numeric);   -- trigger blocks over-shipping
  end loop;

  insert into shipment_events(shipment_id, status, actor_id, note) values (v, 'PENDING', p_user, 'Shipment created');
  perform refresh_order_status(o.id);
  return v;
end $$;

create function update_shipment_status(p_user uuid, p_shipment uuid, p_new shipment_status, p_note text) returns void
language plpgsql as $$
declare s shipments;
begin
  select * into s from shipments where id = p_shipment for update;
  if not found or s.exporter_id is distinct from exporter_of_user(p_user) then raise exception 'Shipment not found'; end if;
  if p_new in ('DELIVERED','DISPUTED') then
    raise exception 'DELIVERED and DISPUTED are set only by delivery confirmation or a dispute';
  end if;
  if not shipment_transition_ok(s.status, p_new) then
    raise exception 'Invalid shipment transition % -> %', s.status, p_new;
  end if;
  update shipments set status = p_new where id = s.id;
  insert into shipment_events(shipment_id, status, actor_id, note) values (s.id, p_new, p_user, p_note);
  perform refresh_order_status(s.order_id);
end $$;

create function confirm_delivery(
  p_user uuid, p_shipment uuid, p_received numeric, p_outcome delivery_outcome, p_notes text, p_evidence uuid
) returns shipment_status language plpgsql as $$
declare s shipments; v_status shipment_status;
begin
  select * into s from shipments where id = p_shipment for update;
  if not found or s.importer_id is distinct from importer_of_user(p_user) then raise exception 'Shipment not found'; end if;
  if s.status not in ('ARRIVED','CUSTOMS_INSPECTION') then
    raise exception 'Shipment has not arrived yet (status %)', s.status;
  end if;
  if p_outcome = 'DISPUTED' and coalesce(trim(p_notes),'') = '' then raise exception 'Explain the dispute in the notes'; end if;

  insert into delivery_confirmations(shipment_id, confirmed_by, received_weight_kg, evidence_document_id, outcome, notes)
  values (s.id, p_user, p_received, p_evidence, p_outcome, p_notes);

  v_status := case p_outcome when 'ACCEPTED' then 'DELIVERED' else 'DISPUTED' end;
  update shipments set status = v_status where id = s.id;
  insert into shipment_events(shipment_id, status, actor_id, note) values (s.id, v_status, p_user, p_notes);
  if p_outcome = 'DISPUTED' then
    insert into disputes(order_id, shipment_id, raised_by, reason) values (s.order_id, s.id, p_user, p_notes);
  end if;
  perform refresh_order_status(s.order_id);
  return v_status;
end $$;

-- ============ DISPUTES ============
create function open_dispute(p_user uuid, p_order uuid, p_shipment uuid, p_reason text) returns uuid
language plpgsql as $$
declare o orders; s shipments; v uuid; v_order uuid := p_order;
begin
  if coalesce(trim(p_reason),'') = '' then raise exception 'A reason is required'; end if;
  if p_shipment is not null then
    select * into s from shipments where id = p_shipment;
    if not found then raise exception 'Shipment not found'; end if;
    v_order := s.order_id;
  end if;
  select * into o from orders where id = v_order;
  if not found or (o.importer_id is distinct from importer_of_user(p_user) and o.exporter_id is distinct from exporter_of_user(p_user)) then
    raise exception 'Order not found';
  end if;
  insert into disputes(order_id, shipment_id, raised_by, reason) values (o.id, p_shipment, p_user, p_reason) returning id into v;
  if p_shipment is not null and s.status not in ('DELIVERED','CANCELLED','DISPUTED') then
    update shipments set status = 'DISPUTED' where id = p_shipment;
    insert into shipment_events(shipment_id, status, actor_id, note) values (p_shipment, 'DISPUTED', p_user, p_reason);
  end if;
  perform refresh_order_status(o.id);
  return v;
end $$;

-- Resolving a dispute closes the case; it does not settle payment or legal obligations outside the platform.
create function resolve_dispute(p_admin uuid, p_dispute uuid, p_status dispute_status, p_notes text) returns void
language plpgsql as $$
declare d disputes;
begin
  if p_status not in ('UNDER_REVIEW','RESOLVED','REJECTED') then raise exception 'Invalid dispute status'; end if;
  if p_status in ('RESOLVED','REJECTED') and coalesce(trim(p_notes),'') = '' then raise exception 'Resolution notes are required'; end if;
  select * into d from disputes where id = p_dispute for update;
  if not found then raise exception 'Dispute not found'; end if;
  if d.status in ('RESOLVED','REJECTED') then raise exception 'Dispute is already closed'; end if;

  update disputes set status = p_status, resolution_notes = p_notes,
         resolved_by = case when p_status = 'UNDER_REVIEW' then null else p_admin end,
         resolved_at = case when p_status = 'UNDER_REVIEW' then null else now() end
   where id = d.id;
  if p_status in ('RESOLVED','REJECTED') and d.shipment_id is not null then
    update shipments set status = 'DELIVERED' where id = d.shipment_id and status = 'DISPUTED';
    insert into shipment_events(shipment_id, status, actor_id, note) values (d.shipment_id, 'DELIVERED', p_admin, 'Dispute closed: ' || p_notes);
  end if;
  perform refresh_order_status(d.order_id);
end $$;
