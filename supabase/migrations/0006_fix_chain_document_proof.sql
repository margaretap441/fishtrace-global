-- Migration 0006: perbaiki otorisasi chain_document_proof
drop function if exists chain_document_proof(uuid, uuid);

create or replace function chain_document_proof(p_document_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_hash char(64);
  v_allowed boolean;
  v_result jsonb;
begin
  if v_user is null then
    return jsonb_build_object('allowed', false);
  end if;

  select
    d.sha256,
    (
      d.owner_id = v_user
      or is_admin()
      or d.access = 'PUBLIC_SUMMARY'
      or (d.access = 'ORDER_PARTIES' and exists (
        select 1 from order_items oi
        join orders o on o.id = oi.order_id
        join importers i on i.id = o.importer_id
        where oi.batch_id = d.batch_id and i.user_id = v_user
      ))
    )
  into v_hash, v_allowed
  from documents d
  where d.id = p_document_id;

  if v_hash is null then
    return null;
  end if;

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

revoke all on function chain_document_proof(uuid) from public;
revoke execute on function chain_document_proof(uuid) from anon;
grant execute on function chain_document_proof(uuid) to authenticated;
