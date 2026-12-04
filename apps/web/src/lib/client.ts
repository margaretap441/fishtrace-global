"use client";
import { useCallback, useEffect, useState } from "react";

export async function api<T = any>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init && { ...init, headers: { "Content-Type": "application/json" } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message ?? "Terjadi kesalahan");
  return j.data as T;
}
export const post = (url: string, body: unknown = {}) => api(url, { method: "POST", body: JSON.stringify(body) });

export function useData<T = any>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const reload = useCallback(() => api<T>(url).then((d) => { setData(d); setError(""); }).catch((e) => setError(e.message)), [url]);
  useEffect(() => { reload(); }, [reload]);
  return { data, error, reload };
}

export async function upload(fields: Record<string, string | undefined>, file: File) {
  const fd = new FormData();
  Object.entries(fields).forEach(([k, v]) => v && fd.append(k, v));
  fd.append("file", file);
  const r = await fetch("/api/documents", { method: "POST", body: fd });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message ?? "Upload gagal");
  return j.data;
}
