-- FishTrace Global - Migration 0001: schema
-- Target: PostgreSQL 15+ (Supabase). Prices are bigint in whole yen (JPY has no minor unit).

create extension if not exists "pgcrypto";

-- ============ ENUMS ============
create type user_role as enum ('EXPORTER','ADMIN','IMPORTER');
create type account_status as enum ('PENDING','ACTIVE','SUSPENDED');
create type verification_status as enum ('PENDING_VERIFICATION','VERIFIED','REJECTED','REVISION_REQUIRED','EXPIRED');
create type batch_status as enum ('DRAFT','PENDING_VERIFICATION','VERIFIED','REJECTED','REVISION_REQUIRED','READY_FOR_LISTING','LISTED','SOLD_OUT','EXPIRED');
create type product_form as enum ('FRESH_WHOLE','FROZEN_WHOLE');
create type storage_state as enum ('FRESH','FROZEN');
create type document_level as enum ('EXPORTER','BATCH','SHIPMENT');
create type document_access as enum ('PRIVATE','ORDER_PARTIES','PUBLIC_SUMMARY');
create type listing_status as enum ('ACTIVE','PAUSED','CLOSED');
create type offer_status as enum ('PENDING','COUNTERED','ACCEPTED','REJECTED','EXPIRED','WITHDRAWN');
create type order_status as enum ('CREATED','CONFIRMED','IN_SHIPMENT','COMPLETED','CANCELLED','DISPUTED');
create type reservation_status as enum ('RESERVED','CONFIRMED','RELEASED');
create type payment_method as enum ('BANK_TRANSFER','SIMULATED');
create type payment_status as enum ('UNPAID','PENDING_CONFIRMATION','PAID','FAILED','REFUNDED');
create type shipment_status as enum ('PENDING','AWAITING_DOCUMENTS','EXPORT_READY','CUSTOMS_PROCESSING','SHIPPED','IN_TRANSIT','ARRIVED','CUSTOMS_INSPECTION','DELIVERED','DISPUTED','CANCELLED');
create type delivery_outcome as enum ('ACCEPTED','DISPUTED');
create type dispute_status as enum ('OPEN','UNDER_REVIEW','RESOLVED','REJECTED');
create type chain_tx_status as enum ('PENDING','CONFIRMED','FAILED');

-- ============ HELPERS ============
create table id_counters (
  prefix text not null,
  yr int not null,
  last_value int not null default 0,
  primary key (prefix, yr)
);

-- Produces FT-2026-0001 / SH-2026-0001 / OR-2026-0001. Atomic via upsert row lock.
create function next_code(p_prefix text) returns text
language plpgsql as $$
declare v int; y int := extract(year from now())::int;
begin
  insert into id_counters(prefix, yr, last_value) values (p_prefix, y, 1)
  on conflict (prefix, yr) do update set last_value = id_counters.last_value + 1
  returning last_value into v;
  return p_prefix || '-' || y || '-' || lpad(v::text, 4, '0');
end $$;

create function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ============ USERS & PROFILES ============
create table users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  role user_role not null,
  account_status account_status not null default 'PENDING',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table user_profiles (
  user_id uuid primary key references users(id) on delete cascade,
  full_name text not null,
  phone text,
  country_code char(2),
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table exporters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references users(id) on delete restrict,
  company_name text not null,
  nib text,
  npwp text,                      -- off-chain only, never sent to blockchain
  business_address text,
  verification_status verification_status not null default 'PENDING_VERIFICATION',
  verified_by uuid references users(id),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table importers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references users(id) on delete restrict,
  company_name text not null,
  country_code char(2) not null,
  tax_id text,
  business_address text,
  verification_status verification_status not null default 'PENDING_VERIFICATION',
  verified_by uuid references users(id),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table wallet_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  wallet_address text not null unique,   -- base58 Solana public key
  nonce text,                            -- one-time message for signature verification
  nonce_expires_at timestamptz,
  verified_at timestamptz,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index wallet_one_primary_per_user on wallet_connections(user_id) where is_primary;

-- ============ VESSELS ============
create table vessels (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default next_code('VS'),
  exporter_id uuid not null references exporters(id) on delete restrict,
  name text not null,
  registration_number text not null,
  vessel_type text,
  capacity_gt numeric(10,2),
  fishing_gear text,
  owner_operator text,
  verification_status verification_status not null default 'PENDING_VERIFICATION',
  verified_by uuid references users(id),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (registration_number)
);
create index vessels_exporter_idx on vessels(exporter_id);

-- ============ BATCHES ============
create table batches (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default next_code('FT'),      -- Batch ID, e.g. FT-2026-0001
  exporter_id uuid not null references exporters(id) on delete restrict,
  vessel_id uuid not null references vessels(id) on delete restrict,
  product_form product_form not null,
  status batch_status not null default 'DRAFT',
  version int not null default 1,
  metadata_hash char(64),                                  -- SHA-256 of canonical metadata
  -- stock ledger (kg)
  total_weight_kg numeric(12,3) not null check (total_weight_kg > 0),
  available_kg numeric(12,3) not null default 0,
  reserved_kg numeric(12,3) not null default 0,
  sold_kg numeric(12,3) not null default 0,
  remaining_kg numeric(12,3) generated always as (total_weight_kg - sold_kg) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint stock_non_negative check (available_kg >= 0 and reserved_kg >= 0 and sold_kg >= 0),
  constraint stock_balanced check (available_kg + reserved_kg + sold_kg = total_weight_kg)
);
create index batches_exporter_idx on batches(exporter_id);
create index batches_status_idx on batches(status);

create table batch_catches (
  batch_id uuid primary key references batches(id) on delete cascade,
  species_name text not null,
  scientific_name text,
  catch_date date not null,
  catch_time time,
  catch_lat numeric(9,6),                 -- sensitive: never public, never on-chain
  catch_lng numeric(9,6),
  general_origin text not null,           -- public-safe origin (e.g. region)
  fishery_management_area text,           -- WPP
  fishing_method text,
  fish_count int check (fish_count > 0),
  avg_weight_kg numeric(10,3),
  product_condition text,
  landing_date date,
  landing_port text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============ STORAGE & COLD CHAIN ============
create table temperature_thresholds (          -- configurable, no universal standard
  id uuid primary key default gen_random_uuid(),
  product_form product_form not null,
  storage_method text not null,
  destination_country char(2),                 -- null = default
  min_celsius numeric(5,2),
  max_celsius numeric(5,2) not null,
  note text,
  created_by uuid references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table batch_storage_records (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references batches(id) on delete cascade,
  storage_type text not null,
  container_number text,
  storage_location text,
  storage_method text,
  state storage_state not null,
  target_celsius numeric(5,2),
  seal_number text,
  started_at timestamptz not null,
  ended_at timestamptz,
  verification_status verification_status not null default 'PENDING_VERIFICATION',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ended_at is null or ended_at >= started_at)
);
create index storage_batch_idx on batch_storage_records(batch_id);

create table temperature_logs (
  id uuid primary key default gen_random_uuid(),
  storage_record_id uuid not null references batch_storage_records(id) on delete cascade,
  recorded_at timestamptz not null,
  actual_celsius numeric(5,2) not null,
  source text not null default 'MANUAL',       -- 'MANUAL' now, 'IOT' later
  evidence_document_id uuid,                   -- FK added after documents
  created_at timestamptz not null default now()
);
create index templog_record_time_idx on temperature_logs(storage_record_id, recorded_at);

-- ============ SHIPMENTS (declared before documents for FK) ============
create table marketplace_listings (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references batches(id) on delete restrict,
  price_per_kg bigint not null check (price_per_kg > 0),
  currency char(3) not null default 'JPY',
  min_order_kg numeric(10,3) not null default 1 check (min_order_kg > 0),
  status listing_status not null default 'ACTIVE',
  listed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index one_active_listing_per_batch on marketplace_listings(batch_id) where status = 'ACTIVE';

create table offers (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references batches(id) on delete restrict,
  importer_id uuid not null references importers(id) on delete restrict,
  exporter_id uuid not null references exporters(id) on delete restrict,
  parent_offer_id uuid references offers(id),
  quantity_kg numeric(12,3) not null check (quantity_kg > 0),
  price_per_kg bigint not null check (price_per_kg > 0),
  currency char(3) not null default 'JPY',
  destination_country char(2) not null,
  destination_port text,
  status offer_status not null default 'PENDING',
  note text,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index offers_batch_idx on offers(batch_id);
create index offers_importer_idx on offers(importer_id);

create table orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default next_code('OR'),
  offer_id uuid unique references offers(id),
  importer_id uuid not null references importers(id) on delete restrict,
  exporter_id uuid not null references exporters(id) on delete restrict,
  destination_country char(2) not null,
  destination_port text,
  currency char(3) not null default 'JPY',
  total_price bigint not null check (total_price >= 0),
  order_status order_status not null default 'CREATED',
  payment_status payment_status not null default 'UNPAID',
  order_date timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_importer_idx on orders(importer_id);
create index orders_exporter_idx on orders(exporter_id);

create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  batch_id uuid not null references batches(id) on delete restrict,
  quantity_kg numeric(12,3) not null check (quantity_kg > 0),
  price_per_kg bigint not null check (price_per_kg > 0),
  line_total bigint not null check (line_total >= 0),
  reservation_status reservation_status not null default 'RESERVED',
  reservation_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index order_items_order_idx on order_items(order_id);
create index order_items_batch_idx on order_items(batch_id);
create index order_items_reservation_idx on order_items(reservation_expires_at) where reservation_status = 'RESERVED';

create table shipments (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default next_code('SH'),      -- Shipment ID, distinct from Batch ID
  order_id uuid not null references orders(id) on delete restrict,
  exporter_id uuid not null references exporters(id) on delete restrict,
  importer_id uuid not null references importers(id) on delete restrict,
  container_number text,
  seal_number text,
  departure_port text,
  destination_port text,
  shipping_company text,
  departure_date date,
  estimated_arrival date,
  bill_of_lading_number text,
  status shipment_status not null default 'PENDING',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index shipments_order_idx on shipments(order_id);

-- many-to-many: one batch -> many shipments, one shipment -> many batches
create table shipment_items (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references shipments(id) on delete cascade,
  order_item_id uuid not null references order_items(id) on delete restrict,
  batch_id uuid not null references batches(id) on delete restrict,
  quantity_kg numeric(12,3) not null check (quantity_kg > 0),
  created_at timestamptz not null default now(),
  unique (shipment_id, order_item_id)
);
create index shipment_items_batch_idx on shipment_items(batch_id);

create table shipment_events (                -- timeline for importer tracking
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references shipments(id) on delete cascade,
  status shipment_status not null,
  note text,
  actor_id uuid references users(id),
  occurred_at timestamptz not null default now()
);
create index shipment_events_idx on shipment_events(shipment_id, occurred_at);

-- ============ DOCUMENTS ============
create table documents (
  id uuid primary key default gen_random_uuid(),
  level document_level not null,
  doc_type text not null,
  owner_id uuid not null references users(id) on delete restrict,
  exporter_id uuid references exporters(id),
  batch_id uuid references batches(id),
  shipment_id uuid references shipments(id),
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0),
  sha256 char(64) not null,
  access document_access not null default 'PRIVATE',
  expiry_date date,
  verification_status verification_status not null default 'PENDING_VERIFICATION',
  verified_by uuid references users(id),
  verified_at timestamptz,
  rejection_reason text,
  uploaded_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint doc_level_target check (
    (level = 'EXPORTER' and exporter_id is not null and batch_id is null and shipment_id is null) or
    (level = 'BATCH' and batch_id is not null and shipment_id is null) or
    (level = 'SHIPMENT' and shipment_id is not null)
  )
);
create index documents_exporter_idx on documents(exporter_id);
create index documents_batch_idx on documents(batch_id);
create index documents_shipment_idx on documents(shipment_id);
create index documents_sha_idx on documents(sha256);

alter table temperature_logs
  add constraint templog_evidence_fk foreign key (evidence_document_id) references documents(id);

-- append-only verification history
create table document_verifications (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references documents(id) on delete restrict,
  admin_id uuid not null references users(id),
  decision verification_status not null,
  notes text,
  rejection_reason text,
  created_at timestamptz not null default now()
);
create index docver_doc_idx on document_verifications(document_id, created_at);

create table batch_verifications (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references batches(id) on delete restrict,
  batch_version int not null,
  admin_id uuid not null references users(id),
  decision verification_status not null,
  notes text,
  rejection_reason text,
  metadata_snapshot jsonb not null,            -- frozen copy of what was verified
  metadata_hash char(64) not null,
  created_at timestamptz not null default now(),
  check (decision <> 'REJECTED' or rejection_reason is not null)
);
create index batchver_batch_idx on batch_verifications(batch_id, created_at);

-- ============ PAYMENTS, DELIVERY, DISPUTES ============
create table payments (                         -- no sensitive bank details stored
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete restrict,
  amount bigint not null check (amount > 0),
  currency char(3) not null default 'JPY',
  method payment_method not null default 'BANK_TRANSFER',
  status payment_status not null default 'PENDING_CONFIRMATION',
  reference text,
  proof_document_id uuid references documents(id),
  paid_at timestamptz,
  confirmed_by uuid references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payments_order_idx on payments(order_id);

create table delivery_confirmations (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null unique references shipments(id) on delete restrict,
  confirmed_by uuid not null references users(id),
  received_weight_kg numeric(12,3) not null check (received_weight_kg >= 0),
  evidence_document_id uuid references documents(id),
  outcome delivery_outcome not null,
  notes text,
  confirmed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table disputes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references orders(id),
  shipment_id uuid references shipments(id),
  raised_by uuid not null references users(id),
  reason text not null,
  status dispute_status not null default 'OPEN',
  resolution_notes text,
  resolved_by uuid references users(id),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (order_id is not null or shipment_id is not null)
);

-- ============ NOTIFICATIONS, AUDIT, BLOCKCHAIN ============
create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  entity_type text,
  entity_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on notifications(user_id, read_at, created_at desc);

create table audit_logs (                       -- append-only
  id bigint generated always as identity primary key,
  actor_id uuid references users(id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  before_data jsonb,
  after_data jsonb,
  ip inet,
  created_at timestamptz not null default now()
);
create index audit_entity_idx on audit_logs(entity_type, entity_id, created_at);

create table blockchain_transactions (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,                    -- 'batch','order','shipment','document'
  entity_id uuid not null,
  instruction text not null,                    -- e.g. register_batch
  signature text unique,                        -- Solana tx signature
  program_id text not null,
  pda_address text,
  payload_hash char(64),
  wallet_address text,
  cluster text not null default 'devnet',
  status chain_tx_status not null default 'PENDING',
  slot bigint,
  block_time timestamptz,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index chaintx_entity_idx on blockchain_transactions(entity_type, entity_id);

-- ============ TRIGGERS ============
-- updated_at on every table that has the column
do $$
declare r record;
begin
  for r in select table_name from information_schema.columns
           where table_schema = 'public' and column_name = 'updated_at'
  loop
    execute format('create trigger trg_%I_updated before update on %I for each row execute function set_updated_at()', r.table_name, r.table_name);
  end loop;
end $$;

-- append-only enforcement
create function forbid_mutation() returns trigger language plpgsql as $$
begin raise exception '% is append-only', tg_table_name; end $$;

create trigger trg_batchver_append_only before update or delete on batch_verifications
  for each row execute function forbid_mutation();
create trigger trg_docver_append_only before update or delete on document_verifications
  for each row execute function forbid_mutation();
create trigger trg_audit_append_only before update or delete on audit_logs
  for each row execute function forbid_mutation();
