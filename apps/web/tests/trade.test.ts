import { describe, expect, it } from "vitest";
import { createOfferSchema, deliverySchema, respondOfferSchema, shipmentStatusSchema, openDisputeSchema } from "@/modules/trade/schemas";
import { likePattern } from "@/lib/pagination";
import { marketplaceQuerySchema } from "@/modules/marketplace/schemas";
import { can } from "@/lib/rbac";

const uuid = "6f1c2c1e-8a0a-4c43-9c1a-1b2d3e4f5a6b";

describe("trade schemas", () => {
  it("offer: harga harus bilangan bulat yen, negara jadi huruf besar", () => {
    const base = { batchId: uuid, quantityKg: 100, pricePerKg: 1500, destinationCountry: "jp" };
    expect(createOfferSchema.parse(base).destinationCountry).toBe("JP");
    expect(createOfferSchema.safeParse({ ...base, pricePerKg: 1500.5 }).success).toBe(false);
    expect(createOfferSchema.safeParse({ ...base, quantityKg: 0 }).success).toBe(false);
  });
  it("counter offer wajib mengubah harga atau jumlah", () => {
    expect(respondOfferSchema.safeParse({ action: "COUNTER" }).success).toBe(false);
    expect(respondOfferSchema.safeParse({ action: "COUNTER", pricePerKg: 1400 }).success).toBe(true);
    expect(respondOfferSchema.safeParse({ action: "ACCEPT" }).success).toBe(true);
    expect(respondOfferSchema.safeParse({ action: "HACK" }).success).toBe(false);
  });
  it("status shipment dari klien tidak boleh DELIVERED atau DISPUTED", () => {
    expect(shipmentStatusSchema.safeParse({ status: "DELIVERED" }).success).toBe(false);
    expect(shipmentStatusSchema.safeParse({ status: "DISPUTED" }).success).toBe(false);
    expect(shipmentStatusSchema.safeParse({ status: "SHIPPED" }).success).toBe(true);
  });
  it("dispute wajib alasan dan target", () => {
    expect(openDisputeSchema.safeParse({ reason: "ikan mencair" }).success).toBe(false);
    expect(openDisputeSchema.safeParse({ orderId: uuid, reason: "ikan mencair" }).success).toBe(true);
  });
  it("delivery menolak berat negatif", () => {
    expect(deliverySchema.safeParse({ receivedWeightKg: -1, outcome: "ACCEPTED" }).success).toBe(false);
  });
});

describe("marketplace query", () => {
  it("memberi default dan membatasi pageSize", () => {
    const q = marketplaceQuerySchema.parse({});
    expect(q).toMatchObject({ page: 1, pageSize: 20, sort: "newest" });
    expect(marketplaceQuerySchema.safeParse({ pageSize: 500 }).success).toBe(false);
  });
  it("wildcard LIKE dari input pengguna di-escape", () => {
    expect(likePattern("tuna%_")).toBe("%tuna\\%\\_%");
  });
});

describe("izin trade", () => {
  it("memisahkan peran", () => {
    expect(can("IMPORTER", "offer:create")).toBe(true);
    expect(can("EXPORTER", "offer:create")).toBe(false);
    expect(can("IMPORTER", "payment:confirm")).toBe(false);
    expect(can("EXPORTER", "payment:confirm")).toBe(true);
    expect(can("EXPORTER", "dispute:resolve")).toBe(false);
    expect(can("ADMIN", "dispute:resolve")).toBe(true);
    expect(can("ADMIN", "order:pay")).toBe(false);
  });
});
