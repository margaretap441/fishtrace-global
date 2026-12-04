import "server-only";
import { OpenAI } from "openai";

const apiKey = process.env.GROQ_API_KEY;
if (!apiKey) {
  // Tidak melempar di impor agar build tetap lolos tanpa env, tetapi route akan gagal ramai saat dipakai.
}

export function groqClient() {
  return new OpenAI({
    baseURL: "https://api.groq.com/openai/v1",
    apiKey: process.env.GROQ_API_KEY ?? "",
    dangerouslyAllowBrowser: false,
  });
}

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export type ChatResult = {
  reply: string;
};

const MAX_TOKENS = 512;
const TEMPERATURE = 0.3;
const REQUEST_TIMEOUT_MS = 30000;

export async function chatCompletion(
  systemPrompt: string,
  messages: ChatMessage[],
): Promise<ChatResult> {
  const client = groqClient();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const completion = await client.chat.completions.create(
      {
        model: process.env.GROQ_MODEL ?? "llama-3.1-8b-instant",
        messages: [
          { role: "system", content: systemPrompt },
          ...messages.map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
        ],
        temperature: TEMPERATURE,
        max_tokens: MAX_TOKENS,
      },
      { signal: controller.signal },
    );

    const reply = completion.choices[0]?.message?.content ?? "Maaf, saya tidak dapat menjawab saat ini.";
    return { reply };
  } catch (err: unknown) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("Permintaan ke asisten terlambat, coba lagi nanti.");
    }
    const message = err instanceof Error ? err.message : String(err);
    if (/rate.?limit|429/i.test(message)) {
      throw new Error("Terlalu banyak permintaan ke asisten, coba lagi sebentar.");
    }
    // Jangan bocorkan detail atau kunci ke klien.
    throw new Error("Maaf, asisten sedang tidak tersedia. Coba lagi nanti.");
  } finally {
    clearTimeout(timeout);
  }
}
