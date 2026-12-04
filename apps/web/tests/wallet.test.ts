import { describe, expect, it } from "vitest";
import nacl from "tweetnacl";
import bs58 from "bs58";
import { buildLinkMessage, isValidSolanaAddress, verifyWalletSignature } from "@/modules/wallet/message";

describe("wallet signature", () => {
  const kp = nacl.sign.keyPair();
  const address = bs58.encode(kp.publicKey);
  const msg = buildLinkMessage("user-1", address, "abc123");
  const sign = (m: string) => Buffer.from(nacl.sign.detached(new TextEncoder().encode(m), kp.secretKey)).toString("base64");

  it("menerima tanda tangan sah", () => {
    expect(isValidSolanaAddress(address)).toBe(true);
    expect(verifyWalletSignature(address, msg, sign(msg))).toBe(true);
  });
  it("menolak pesan yang diubah atau wallet lain", () => {
    expect(verifyWalletSignature(address, msg + "x", sign(msg))).toBe(false);
    const other = bs58.encode(nacl.sign.keyPair().publicKey);
    expect(verifyWalletSignature(other, msg, sign(msg))).toBe(false);
  });
  it("menolak input sampah", () => {
    expect(isValidSolanaAddress("bukan-alamat")).toBe(false);
    expect(verifyWalletSignature(address, msg, "###")).toBe(false);
  });
});
