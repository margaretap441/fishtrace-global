"use client";
import { useState } from "react";
import { Button, Card, Field, Select } from "@/components/ui";
import { Notice } from "@/components/Notice";
import { upload } from "@/lib/client";
import { ChainAction } from "@/components/ChainAction";
import { DocumentProofView } from "@/components/DocumentProofView";

export default function Documents() {
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const [docId, setDocId] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget; const d = new FormData(form); const f = d.get("file") as File;
    try {
      const r = await upload({ level: "EXPORTER", docType: String(d.get("docType")), expiryDate: String(d.get("expiry") || "") || undefined }, f);
      setDocId(r.id);
      setMsg(`Terunggah. SHA-256: ${r.sha256}. Status: ${r.verification_status}.`); setErr(""); form.reset();
    } catch (x) { setErr((x as Error).message); setMsg(""); }
  }
  return (
    <>
      <h1 className="mb-1 text-xl font-bold">Dokumen legalitas</h1>
      <p className="mb-4 text-xs text-ocean-600">Cukup diunggah sekali selama masih berlaku. Format PDF, JPG, PNG, atau WebP, maksimal 10 MB.</p>
      <Card>
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
          <Select label="Jenis dokumen" id="dt" name="docType"><option value="NIB">NIB</option><option value="NPWP">NPWP</option><option value="BUSINESS_IDENTITY">Identitas usaha</option><option value="VESSEL_REGISTRATION">Registrasi kapal</option><option value="OTHER">Lainnya</option></Select>
          <Field label="Berlaku sampai" id="ex" name="expiry" type="date" />
          <Field label="File" id="f" name="file" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" required />
          <Button type="submit" className="sm:col-span-3">Unggah</Button>
        </form>
        <Notice error={err} ok={msg} />
        {docId && <div className="mt-3"><ChainAction entityType="document" entityId={docId} documentId={docId} instruction="record_document_hash" label="Simpan hash dokumen di Solana" /></div>}
      </Card>
      <div className="mt-5"><DocumentProofView /></div>
    </>
  );
}
