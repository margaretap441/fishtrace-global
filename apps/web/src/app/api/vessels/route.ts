import { NextResponse } from "next/server";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { getExporterByUser } from "@/modules/exporters";
import { vesselSchema } from "@/modules/vessels/schemas";
import { mapDbError } from "@/lib/db-errors";
import { audit } from "@/lib/audit";

export const GET = route(async () => {
  const user = await requireUser({ permission: "vessel:create" });
  const exp = await getExporterByUser(user.id);
  const { data, error } = await createSupabaseAdmin().from("vessels").select("*").eq("exporter_id", exp.id).order("created_at", { ascending: false });
  if (error) throw error;
  return NextResponse.json({ data });
});

export const POST = route(async (req: Request) => {
  const user = await requireUser({ permission: "vessel:create" });
  const exp = await getExporterByUser(user.id);
  const v = vesselSchema.parse(await req.json());
  const { data, error } = await createSupabaseAdmin().from("vessels").insert({
    exporter_id: exp.id, name: v.name, registration_number: v.registrationNumber, vessel_type: v.vesselType ?? null,
    capacity_gt: v.capacityGt ?? null, fishing_gear: v.fishingGear ?? null, owner_operator: v.ownerOperator ?? null,
  }).select().single();
  if (error) mapDbError(error);
  await audit({ actorId: user.id, action: "VESSEL_CREATED", entityType: "vessel", entityId: data.id });
  return NextResponse.json({ data }, { status: 201 });
});
