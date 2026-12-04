import { NextResponse } from "next/server";
import { HttpError, route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { rateLimit } from "@/lib/rate-limit";
import { chatCompletion } from "@/modules/chat/service";
import { systemPrompt } from "@/modules/chat/prompts";

const MAX_MESSAGES = 20;
const MAX_MESSAGE_CHARS = 1000;
const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 10 * 60 * 1000;

function validateMessages(messages: unknown): { role: "user" | "assistant"; content: string }[] {
  if (!Array.isArray(messages)) {
    throw new HttpError(400, "Field 'messages' harus berupa array", "VALIDATION");
  }
  if (messages.length === 0) {
    throw new HttpError(400, "Minimal satu pesan diperlukan", "VALIDATION");
  }
  if (messages.length > MAX_MESSAGES) {
    throw new HttpError(400, `Maksimal ${MAX_MESSAGES} pesan riwayat`, "VALIDATION");
  }

  return messages.map((m, i) => {
    if (typeof m !== "object" || m === null) {
      throw new HttpError(400, `Pesan ke-${i + 1} tidak valid`, "VALIDATION");
    }
    const mm = m as Record<string, unknown>;
    if (mm.role !== "user" && mm.role !== "assistant") {
      throw new HttpError(400, `Role pesan ke-${i + 1} harus 'user' atau 'assistant'`, "VALIDATION");
    }
    if (typeof mm.content !== "string" || mm.content.trim().length === 0) {
      throw new HttpError(400, `Konten pesan ke-${i + 1} wajib diisi`, "VALIDATION");
    }
    if (mm.content.length > MAX_MESSAGE_CHARS) {
      throw new HttpError(400, `Pesan ke-${i + 1} melebihi ${MAX_MESSAGE_CHARS} karakter`, "VALIDATION");
    }
    return { role: mm.role, content: mm.content.trim() };
  });
}

export const POST = route(async (req: Request) => {
  const user = await requireUser();
  rateLimit(`chat:${user.id}`, RATE_LIMIT, RATE_WINDOW_MS);

  const body = await req.json();
  const messages = validateMessages(body.messages);

  const result = await chatCompletion(systemPrompt(user.role as "EXPORTER" | "IMPORTER" | "ADMIN"), messages);
  return NextResponse.json({ data: result });
});
