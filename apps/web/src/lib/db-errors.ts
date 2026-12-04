import { HttpError } from "@/lib/http";

type PgLike = { code?: string; message?: string };

/** Turns errors raised by our SQL functions (P0001) into clean 4xx responses; anything else is rethrown. */
export function mapDbError(e: unknown): never {
  const err = e as PgLike;
  if (err?.code === "P0001" && err.message) throw new HttpError(409, err.message, "RULE_VIOLATION");
  if (err?.code === "23505") throw new HttpError(409, "Data duplikat", "DUPLICATE");
  if (err?.code === "23503") throw new HttpError(400, "Referensi data tidak ditemukan", "BAD_REFERENCE");
  throw e;
}
