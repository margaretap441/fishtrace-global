import { beforeEach, describe, expect, it } from "vitest";
import { __resetRateLimit, rateLimit } from "@/lib/rate-limit";

beforeEach(() => __resetRateLimit());

describe("rateLimit", () => {
  it("memblokir setelah melewati batas dan pulih setelah jendela habis", () => {
    for (let i = 0; i < 3; i++) rateLimit("k", 3, 1000, 0);
    expect(() => rateLimit("k", 3, 1000, 10)).toThrow();
    expect(() => rateLimit("k", 3, 1000, 1500)).not.toThrow();
  });
});
