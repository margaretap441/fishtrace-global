import { NextResponse } from "next/server";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { getExporterByUser } from "@/modules/exporters";
import { createBatchSchema } from "@/modules/batches/schemas";
import { createBatch } from "@/modules/batches/service";

export const GET = route(async () => {
  const user = await requireUser({ permission: "batch:create" });
  const exp = await getExporterByUser(user.id);
  const { data, error } = await createSupabaseAdmin().from("batches").select("*, batch_catches(*), batch_storage_records(id,storage_type,state,verification_status), documents(id,doc_type,verification_status)").eq("exporter_id", exp.id).order("created_at", { ascending: false });
  if (error) throw error;
  return NextResponse.json({ data });
});

export const POST = route(async (req: Request) => {
  const user = await requireUser({ permission: "batch:create" });
  const exp = await getExporterByUser(user.id);
  const input = createBatchSchema.parse(await req.json());
  const id = await createBatch(user.id, exp.id, input);
  return NextResponse.json({ data: { id } }, { status: 201 });
});
