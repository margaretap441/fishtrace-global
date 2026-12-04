"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

type ExampleQuestion = { role: string; questions: string[] };

const EXAMPLES: Record<string, string[]> = {
  EXPORTER: [
    "Bagaimana cara membuat batch baru?",
    "Apa saja dokumen yang perlu diunggah?",
    "Bagaimana catat penyimpanan dan suhu rantai dingin?",
    "Bagaimana cara membuat listing batch di marketplace?",
  ],
  IMPORTER: [
    "Bagaimana cara melihat marketplace?",
    "Bagaimana membuat offer pada batch?",
    "Bagaimana melacak shipment saya?",
    "Bagaimana memeriksa bukti blockchain dokumen?",
  ],
  ADMIN: [
    "Bagaimana verifikasi batch yang menunggu antrean?",
    "Apa saja keputusan verifikasi yang tersedia?",
    "Bagaimana memberikan alasan REJECTED atau REVISION_REQUIRED?",
    "Bagaimana memantau riwayat on-chain?",
  ],
};

export function ChatWidget({ role }: { role: string }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const examples = EXAMPLES[role] ?? EXAMPLES.EXPORTER;

  const scrollBottom = () => {
    if (panelRef.current) {
      panelRef.current.scrollTop = panelRef.current.scrollHeight;
    }
  };

  useEffect(() => {
    scrollBottom();
  }, [messages, open]);

  const addExample = useCallback(
    (q: string) => {
      setInput(q);
      setOpen(true);
    },
    [],
  );

  const clearChat = useCallback(() => {
    setMessages([]);
    setError("");
  }, []);

  const send = async () => {
    const text = input.trim();
    if (!text || sending) return;

    const userMsg: ChatMessage = { role: "user", content: text };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setError("");
    setSending(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [{ role: "user", content: text }],
        }),
      });

      if (res.status === 401) {
        setError("Sesi Anda telah berakhir, silakan login kembali.");
        setSending(false);
        return;
      }
      if (res.status === 429) {
        setError("Terlalu banyak percakapan, coba lagi sebentar.");
        setSending(false);
        return;
      }
      if (!res.ok) {
        setError("Maaf, asisten sedang tidak tersedia. Coba lagi nanti.");
        setSending(false);
        return;
      }

      const json = await res.json();
      const reply = json.data?.reply ?? "Maaf, saya tidak dapat menjawab saat ini.";
      setMessages((prev) => [...prev, { role: "assistant", content: reply }]);
    } catch {
      setError("Terjadi kesalahan saat menghubungi asisten. Coba lagi nanti.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed bottom-6 right-6 z-50">
      {/* Tombol mengambang */}
      <button
        onClick={() => setOpen((prev) => !prev)}
        className="rounded-full bg-ocean-900 px-4 py-2 text-white shadow-lg hover:bg-ocean-800 transition"
        aria-label={open ? "Tutup asisten AI" : "Buka asisten AI"}
      >
        {open ? "✕" : "🤖 Asisten"}
      </button>

      {/* Panel chat */}
      {open && (
        <div
          ref={panelRef}
          className="fixed bottom-20 right-6 w-80 bg-white border border-ocean-200 rounded-xl shadow-2xl flex flex-col overflow-hidden"
          style={{ height: "480px" }}
        >
          <div className="bg-ocean-900 p-3 flex items-center justify-between">
            <span className="text-sm font-semibold text-white">Asisten FishTrace</span>
            <button
              onClick={clearChat}
              className="text-xs text-white/70 hover:text-white"
              aria-label="Bersihkan obrolan"
            >
              Bersihkan
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3 text-sm">
            {messages.length === 0 && (
              <div className="text-xs text-ocean-600 space-y-2">
                <p className="font-medium">Contoh pertanyaan:</p>
                <div className="space-y-1">
                  {examples.map((q, i) => (
                    <button
                      key={i}
                      onClick={() => addExample(q)}
                      className="text-left text-xs text-ocean-700 underline underline-offset-4 hover:text-ocean-900"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m, i) => (
              <div
                key={i}
                className={`max-w-[80%] rounded-lg p-2 ${
                  m.role === "user"
                    ? "ml-auto bg-ocean-100 text-ocean-900"
                    : "mr-auto bg-ocean-50 text-ocean-900"
                }`}
              >
                {m.content}
              </div>
            ))}
            {error && (
              <div className="rounded-lg p-2 bg-red-50 text-red-800 text-xs">
                {error}
              </div>
            )}
            {sending && (
              <div className="mr-auto bg-ocean-50 text-ocean-900 rounded-lg p-2 text-xs animate-pulse">
                Mengetik...
              </div>
            )}
          </div>

          <div className="border-t border-ocean-100 p-2 flex gap-2">
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && send()}
              placeholder="Ketik pertanyaan Anda…"
              className="flex-1 rounded-lg border border-ocean-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ocean-500 disabled:opacity-50"
              disabled={sending}
            />
            <button
              onClick={send}
              disabled={!input.trim() || sending}
              className="rounded-lg bg-ocean-900 px-3 py-2 text-white disabled:opacity-50 hover:bg-ocean-800"
            >
              Kirim
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
