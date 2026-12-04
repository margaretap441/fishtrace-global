-- FishTrace Global - Migration 0005: blockchain proof indexes and public traceability RPC

create index blockchain_tx_hash_idx on blockchain_transactions(payload_hash);
create index blockchain_tx_status_idx on blockchain_transactions(status, created_at desc);
create index blockchain_tx_instruction_idx on blockchain_transactions(instruction, created_at desc);

create or replace function public_traceability(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_batch uuid;
  v_result jsonb;
begin
  select id into v_batch from batches where code = upper(trim(p_code));
  if v_batch is null then
    return null;
  end if;

  select jsonb_build_object(
    'batchId', b.code,
    'species', c.species_name,
    'scientificName', c.scientific_name,
    'productForm', b.product_form,
    'catchDate', c.catch_date,
    'generalOrigin', c.general_origin,
    'fisheryManagementArea', c.fishery_management_area,
    'fishingMethod', c.fishing_method,
    'landingPort', c.landing_port,
    'vessel', jsonb_build_object('code', v.code, 'name', v.name),
    'batchVerification', (
      select jsonb_build_object('decision', bv.decision, 'verifiedAt', bv.created_at, 'metadataHash', bv.metadata_hash)
      from batch_verifications bv
      where bv.batch_id = b.id and bv.decision = 'VERIFIED'
      order by bv.created_at desc limit 1
    ),
    'storage', coalesce((
      select jsonb_agg(jsonb_build_object(
        'storageType', s.storage_type,
        'state', s.state,
        'method', s.storage_method,
        'targetCelsius', s.target_celsius,
        'startedAt', s.started_at,
        'endedAt', s.ended_at
      ) order by s.started_at)
      from batch_storage_records s
      where s.batch_id = b.id and s.verification_status = 'VERIFIED'
    ), '[]'::jsonb),
    'temperature', (
      select jsonb_build_object(
        'count', count(*),
        'minCelsius', min(t.actual_celsius),
        'maxCelsius', max(t.actual_celsius),
        'avgCelsius', round(avg(t.actual_celsius), 2)
      )
      from temperature_logs t
      join batch_storage_records s on s.id = t.storage_record_id
      where s.batch_id = b.id and s.verification_status = 'VERIFIED'
    ),
    'documentSummary', (
      select jsonb_build_object(
        'verifiedCount', count(*) filter (where d.verification_status = 'VERIFIED'),
        'levels', coalesce(jsonb_agg(distinct d.level) filter (where d.verification_status = 'VERIFIED' and d.access = 'PUBLIC_SUMMARY'), '[]'::jsonb)
      )
      from documents d where d.batch_id = b.id
    ),
    'blockchainProof', coalesce((
      select jsonb_agg(jsonb_build_object(
        'instruction', bt.instruction,
        'signature', bt.signature,
        'payloadHash', bt.payload_hash,
        'pdaAddress', bt.pda_address,
        'blockTime', bt.block_time,
        'cluster', bt.cluster
      ) order by bt.created_at)
      from blockchain_transactions bt
      where bt.entity_type = 'batch' and bt.entity_id = b.id and bt.status = 'CONFIRMED'
    ), '[]'::jsonb),
    'shipments', coalesce((
      select jsonb_agg(distinct jsonb_build_object('shipmentId', sh.code, 'status', sh.status))
      from shipment_items si join shipments sh on sh.id = si.shipment_id
      where si.batch_id = b.id
    ), '[]'::jsonb),
    'notice', 'Verifikasi FishTrace adalah verifikasi platform, bukan sertifikasi resmi pemerintah. Blockchain membuktikan integritas catatan, bukan kebenaran data awal.'
  ) into v_result
  from batches b
  join batch_catches c on c.batch_id = b.id
  join vessels v on v.id = b.vessel_id
  where b.id = v_batch;

  return v_result;
end $$;

revoke all on function public_traceability(text) from public;
grant execute on function public_traceability(text) to anon, authenticated;

create or replace function chain_document_proof(p_document_id uuid, p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_hash char(64);
  v_owner uuid;
  v_allowed boolean;
  v_result jsonb;
begin
  select sha256, owner_id into v_hash, v_owner
  from documents where id = p_document_id;

  if v_hash is null then
    return null;
  end if;

  select (
    d.owner_id = v_owner
    or exists (select 1 from users u where u.id = p_user and u.role = 'ADMIN')
    or (d.access = 'ORDER_PARTIES' and exists (
      select 1 from order_items oi
      join orders o on o.id = oi.order_id
      join importers i on i.id = o.importer_id
      where oi.batch_id = d.batch_id and i.user_id = p_user
    ))
    or d.access = 'PUBLIC_SUMMARY'
  ) into v_allowed from documents d where d.id = p_document_id;

  if not coalesce(v_allowed, false) then
    return jsonb_build_object('allowed', false);
  end if;

  select jsonb_build_object(
    'allowed', true,
    'documentHash', v_hash,
    'matches', coalesce((
      select jsonb_agg(jsonb_build_object(
        'signature', bt.signature,
        'programId', bt.program_id,
        'pdaAddress', bt.pda_address,
        'cluster', bt.cluster,
        'blockTime', bt.block_time
      ))
      from blockchain_transactions bt
      where bt.status = 'CONFIRMED' and bt.payload_hash = v_hash
    ), '[]'::jsonb)
  ) into v_result;
  return v_result;
end $$;

revoke all on function chain_document_proof(uuid, uuid) from public;
grant execute on function chain_document_proof(uuid, uuid) to authenticated;
