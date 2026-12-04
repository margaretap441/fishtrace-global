import { NextResponse } from "next/server";
import { HttpError, route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { uploadMetaSchema } from "@/modules/documents/schemas";
import { uploadDocument } from "@/modules/documents/service";

export const POST = route(async (req: Request) => {
  rateLimit(clientKey(req, "upload"), 30, 15 * 60 * 1000);
  const user = await requireUser({ permission: "document:upload" });
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Field 'file' wajib diisi", "NO_FILE");

  const val = (k: string) => (form.get(k) ? String(form.get(k)) : undefined);
  const meta = uploadMetaSchema.parse({
    level: val("level"), docType: val("docType"), batchId: val("batchId"),
    shipmentId: val("shipmentId"), expiryDate: val("expiryDate"), access: val("access"),
  });
  const doc = await uploadDocument(user, meta, file);
  return NextResponse.json({ data: doc }, { status: 201 });
});
