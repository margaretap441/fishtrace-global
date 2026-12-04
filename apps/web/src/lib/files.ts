import { HttpError } from "@/lib/http";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const starts = (b: Uint8Array, sig: number[], at = 0) => sig.every((v, i) => b[at + i] === v);

/** Detects the real type from magic bytes. The browser-declared type is never trusted. */
export function sniffMime(b: Uint8Array): string | null {
  if (starts(b, [0x25, 0x50, 0x44, 0x46])) return "application/pdf";
  if (starts(b, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (starts(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (starts(b, [0x52, 0x49, 0x46, 0x46]) && starts(b, [0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return null;
}

export function validateUpload(bytes: Uint8Array, declaredMime: string): string {
  if (bytes.length === 0) throw new HttpError(400, "File kosong", "EMPTY_FILE");
  if (bytes.length > MAX_UPLOAD_BYTES) throw new HttpError(413, "File melebihi 10 MB", "FILE_TOO_LARGE");
  const real = sniffMime(bytes);
  if (!real) throw new HttpError(415, "Tipe file tidak didukung (PDF, JPG, PNG, WebP)", "UNSUPPORTED_TYPE");
  if (declaredMime && declaredMime !== real) throw new HttpError(415, "Isi file tidak cocok dengan tipenya", "TYPE_MISMATCH");
  return real;
}

export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "file";
  const cleaned = base.normalize("NFKD").replace(/[^\w.\-]+/g, "_").replace(/^\.+/, "").slice(-80);
  return cleaned || "file";
}
