import { describe, expect, it } from "vitest";
import { safeFileName, sniffMime, validateUpload, MAX_UPLOAD_BYTES } from "@/lib/files";
import { sha256Hex } from "@/lib/hash";
import { uploadMetaSchema } from "@/modules/documents/schemas";
import { decisionSchema } from "@/modules/verification/schemas";
import { createBatchSchema } from "@/modules/batches/schemas";

const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]);
const exe = new Uint8Array([0x4d, 0x5a, 0x90, 0x00]);

describe("upload validation", () => {
  it("mengenali tipe dari isi file", () => {
    expect(sniffMime(pdf)).toBe("application/pdf");
    expect(sniffMime(exe)).toBeNull();
  });
  it("menolak file berbahaya, kosong, terlalu besar, dan tipe palsu", () => {
    expect(() => validateUpload(exe, "application/pdf")).toThrow();
    expect(() => validateUpload(new Uint8Array(), "application/pdf")).toThrow();
    expect(() => validateUpload(new Uint8Array(MAX_UPLOAD_BYTES + 1), "application/pdf")).toThrow();
    expect(() => validateUpload(pdf, "image/png")).toThrow();
    expect(validateUpload(pdf, "application/pdf")).toBe("application/pdf");
  });
  it("membersihkan nama file dari path traversal", () => {
    expect(safeFileName("../../etc/passwd")).toBe("passwd");
    expect(safeFileName("laporan tangkapan (1).pdf")).toBe("laporan_tangkapan_1_.pdf");
  });
});

describe("sha256", () => {
  it("cocok dengan nilai standar", () => {
    expect(sha256Hex(new TextEncoder().encode("abc"))).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});

describe("schemas", () => {
  it("dokumen batch wajib batchId", () => {
    expect(uploadMetaSchema.safeParse({ level: "BATCH", docType: "CATCH_EVIDENCE" }).success).toBe(false);
    expect(uploadMetaSchema.safeParse({ level: "EXPORTER", docType: "NIB" }).success).toBe(true);
  });
  it("penolakan wajib alasan", () => {
    const id = "6f1c2c1e-8a0a-4c43-9c1a-1b2d3e4f5a6b";
    expect(decisionSchema.safeParse({ entity: "batch", id, decision: "REJECTED" }).success).toBe(false);
    expect(decisionSchema.safeParse({ entity: "batch", id, decision: "VERIFIED" }).success).toBe(true);
  });
  it("batch menolak berat nol dan tanggal salah", () => {
    const base = { vesselId: "6f1c2c1e-8a0a-4c43-9c1a-1b2d3e4f5a6b", productForm: "FROZEN_WHOLE", totalWeightKg: 0,
      catch: { speciesName: "Tuna", catchDate: "2026-10-01", generalOrigin: "Laut Banda" } };
    expect(createBatchSchema.safeParse(base).success).toBe(false);
    expect(createBatchSchema.safeParse({ ...base, totalWeightKg: 500 }).success).toBe(true);
    expect(createBatchSchema.safeParse({ ...base, totalWeightKg: 500, catch: { ...base.catch, catchDate: "kemarin" } }).success).toBe(false);
  });
});
