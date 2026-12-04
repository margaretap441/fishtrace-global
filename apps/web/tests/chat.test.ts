import { describe, expect, it, vi, beforeEach } from "vitest";
import { HttpError } from "@/lib/http";
import { rateLimit, __resetRateLimit } from "@/lib/rate-limit";

vi.mock("@/lib/auth/session", () => ({
  requireUser: vi.fn(),
}));
vi.mock("@/modules/chat/service", () => ({
  chatCompletion: vi.fn(),
}));

import { POST } from "@/app/api/chat/route";
import { requireUser } from "@/lib/auth/session";
import { chatCompletion } from "@/modules/chat/service";

const mockRequireUser = vi.mocked(requireUser);
const mockChatCompletion = vi.mocked(chatCompletion);

function mockReq(body: unknown, init?: RequestInit) {
  return new Request("http://localhost/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    ...init,
  });
}

beforeEach(() => {
  __resetRateLimit();
  vi.resetAllMocks();
});

describe("POST /api/chat", () => {
  const user = { id: "user-1", email: "a@contoh.com", role: "EXPORTER" as const, accountStatus: "ACTIVE" as const };

  it("tolak 401 jika belum login", async () => {
    mockRequireUser.mockRejectedValue(new HttpError(401, "Belum login", "UNAUTHORIZED"));
    const res = await POST(mockReq({ messages: [{ role: "user", content: "Halo" }] }));
    expect(res.status).toBe(401);
  });

  it("tolak 400 jika messages bukan array", async () => {
    mockRequireUser.mockResolvedValue(user);
    const res = await POST(mockReq({ messages: "bukan-array" }));
    expect(res.status).toBe(400);
  });

  it("tolak 400 jika lebih dari 20 pesan", async () => {
    mockRequireUser.mockResolvedValue(user);
    const many = Array.from({ length: 21 }, () => ({ role: "user" as const, content: "tes" }));
    const res = await POST(mockReq({ messages: many }));
    expect(res.status).toBe(400);
  });

  it("tolak 400 jika pesan melebihi 1000 karakter", async () => {
    mockRequireUser.mockResolvedValue(user);
    const res = await POST(mockReq({ messages: [{ role: "user", content: "x".repeat(1001) }] }));
    expect(res.status).toBe(400);
  });

  it("tolak 400 jika role pesan bukan user/assistant", async () => {
    mockRequireUser.mockResolvedValue(user);
    const res = await POST(mockReq({ messages: [{ role: "system", content: "Halo" }] }));
    expect(res.status).toBe(400);
  });

  it("tolak 400 jika konten kosong", async () => {
    mockRequireUser.mockResolvedValue(user);
    const res = await POST(mockReq({ messages: [{ role: "user", content: "   " }] }));
    expect(res.status).toBe(400);
  });

  it("balas 429 saat melewati rate limit per user", async () => {
    mockRequireUser.mockResolvedValue(user);
    for (let i = 0; i < 20; i++) {
      rateLimit(`chat:${user.id}`, 20, 10 * 60 * 1000);
    }
    const res = await POST(mockReq({ messages: [{ role: "user", content: "Halo" }] }));
    expect(res.status).toBe(429);
  });

  it("mengembalikan balasan asisten saat valid", async () => {
    mockRequireUser.mockResolvedValue(user);
    mockChatCompletion.mockResolvedValue({ reply: "Halo, saya asisten FishTrace." });
    const res = await POST(mockReq({ messages: [{ role: "user", content: "Halo" }] }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.reply).toBe("Halo, saya asisten FishTrace.");
    expect(mockChatCompletion).toHaveBeenCalledTimes(1);
  });
});
