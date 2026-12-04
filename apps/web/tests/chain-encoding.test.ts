import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { base64ToBytes, encodeInstruction, instructionDiscriminator } from "@/modules/chain/encoding";
import { canonicalJson, sha256Hex } from "@/modules/chain/crypto";
import { batchPda, configPda, orderPda, shipmentPda } from "@/modules/chain/pda";
import { buildAccounts } from "@/modules/chain/instruction";
import { BATCH_ONCHAIN_STATUS, DB_BATCH_TO_ONCHAIN, DB_SHIPMENT_TO_ONCHAIN } from "@/modules/chain/statuses";

const hash = (value: string) => createHash("sha256").update(value).digest("hex");

describe("chain encoding", () => {
  it("menghasilkan discriminator Anchor yang benar", async () => {
    const actual = Buffer.from(await instructionDiscriminator("register_batch")).toString("hex");
    expect(actual).toBe(hash("global:register_batch").slice(0, 16));
  });

  it("menyusun argumen register_batch sesuai borsh", async () => {
    const encoded = base64ToBytes(await encodeInstruction("register_batch", {
      id: "FT-2026-0001", metadataHash: "11".repeat(32), documentHash: "22".repeat(32),
    }));
    expect(encoded.length).toBe(8 + 4 + 12 + 32 + 32);
    expect(Buffer.from(encoded.slice(0, 8)).toString("hex")).toBe(hash("global:register_batch").slice(0, 16));
    expect(Buffer.from(encoded.slice(8, 12)).toString("hex")).toBe("0c000000");
    expect(Buffer.from(encoded.slice(56, 88)).toString("hex")).toBe("22".repeat(32));
  });

  it("menolak hash yang bukan 32 byte", async () => {
    await expect(encodeInstruction("verify_batch", { evidenceHash: "abcd" })).rejects.toThrow("Expected 32-byte hex string");
  });

  it("canonical json stabil untuk urutan kunci berbeda", () => {
    expect(canonicalJson({ b: 1, a: 2 })).toBe(canonicalJson({ a: 2, b: 1 }));
  });

  it("sha256 hex sesuai standar", async () => {
    expect(await sha256Hex("abc")).toBe(hash("abc"));
  });
});

describe("chain pda dan akun", () => {
  it("PDA deterministik dan berbeda antar entitas", () => {
    const [batch, bump] = batchPda("FT-2026-0001");
    expect(batch.toBase58()).toBe(batchPda("FT-2026-0001")[0].toBase58());
    expect(batch.toBase58()).not.toBe(orderPda("FT-2026-0001")[0].toBase58());
    expect(bump).toBeGreaterThanOrEqual(0);
    expect(bump).toBeLessThanOrEqual(255);
    expect(configPda()[0].toBase58()).toBe(configPda()[0].toBase58());
    expect(shipmentPda("SH-2026-0001")[0].toBase58()).not.toBe(batch.toBase58());
  });

  it("urutan akun register_batch sesuai struktur Anchor", () => {
    const built = buildAccounts({
      instruction: "register_batch",
      args: { id: "FT-2026-0001", metadataHash: "11".repeat(32), documentHash: "22".repeat(32) },
      signer: configPda()[0].toBase58(),
    });
    expect(built.keys).toHaveLength(3);
    expect(built.keys[0].isWritable).toBe(true);
    expect(built.keys[1].isSigner).toBe(true);
    expect(built.keys[2].pubkey).toBe("11111111111111111111111111111111");
  });

  it("shipment menyertakan PDA batch sebagai remaining accounts", () => {
    const built = buildAccounts({
      instruction: "create_shipment_reference",
      args: { id: "SH-2026-0001", orderId: "OR-2026-0001", referenceHash: "33".repeat(32), batchIds: ["FT-2026-0001", "FT-2026-0002"] },
      signer: configPda()[0].toBase58(),
    });
    expect(built.keys).toHaveLength(6);
    expect(built.keys[4].pubkey).toBe(batchPda("FT-2026-0001")[0].toBase58());
    expect(built.keys[5].pubkey).toBe(batchPda("FT-2026-0002")[0].toBase58());
  });
});

describe("status mapping", () => {
  it("memetakan status database ke status on-chain", () => {
    expect(DB_BATCH_TO_ONCHAIN.VERIFIED).toBe(BATCH_ONCHAIN_STATUS.Verified);
    expect(DB_BATCH_TO_ONCHAIN.LISTED).toBe(BATCH_ONCHAIN_STATUS.Listed);
    expect(DB_SHIPMENT_TO_ONCHAIN.DELIVERED).toBe(8);
  });
});
