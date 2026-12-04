import nacl from "tweetnacl";
import bs58 from "bs58";

export const NONCE_TTL_MS = 5 * 60 * 1000;

export function buildLinkMessage(userId: string, address: string, nonce: string) {
  return [
    "FishTrace Global: tautkan wallet",
    `User: ${userId}`,
    `Wallet: ${address}`,
    `Nonce: ${nonce}`,
  ].join("\n");
}

export function isValidSolanaAddress(address: string) {
  try {
    return bs58.decode(address).length === 32;
  } catch {
    return false;
  }
}

/** Verifies an ed25519 signature (as produced by Solana wallets' signMessage). */
export function verifyWalletSignature(address: string, message: string, signatureBase64: string) {
  try {
    const pub = bs58.decode(address);
    const sig = Uint8Array.from(Buffer.from(signatureBase64, "base64"));
    if (pub.length !== 32 || sig.length !== 64) return false;
    return nacl.sign.detached.verify(new TextEncoder().encode(message), sig, pub);
  } catch {
    return false;
  }
}
