import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class HttpError extends Error {
  constructor(public status: number, message: string, public code = "ERROR") {
    super(message);
  }
}

export const unauthorized = () => new HttpError(401, "Belum login", "UNAUTHORIZED");
export const forbidden = () => new HttpError(403, "Tidak punya izin", "FORBIDDEN");

export function handleError(err: unknown) {
  if (err instanceof HttpError) {
    return NextResponse.json({ error: { code: err.code, message: err.message } }, { status: err.status });
  }
  if (err instanceof ZodError) {
    return NextResponse.json(
      { error: { code: "VALIDATION", message: "Input tidak valid", issues: err.issues.map((i) => ({ path: i.path, message: i.message })) } },
      { status: 422 },
    );
  }
  console.error(err);
  return NextResponse.json({ error: { code: "INTERNAL", message: "Terjadi kesalahan server" } }, { status: 500 });
}

/** Wrap a route handler so every thrown error becomes a consistent JSON response. */
export function route<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      return await fn(...args);
    } catch (e) {
      return handleError(e);
    }
  };
}
