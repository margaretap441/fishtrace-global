import { PublicKey } from "@solana/web3.js";
import { chainProgramId } from "./constants";

export function findPda(seeds: Array<Buffer | Uint8Array>, programId = chainProgramId()) {
  return PublicKey.findProgramAddressSync(seeds, new PublicKey(programId));
}

export function configPda() {
  return findPda([Buffer.from("config")]);
}

export function batchPda(batchId: string) {
  return findPda([Buffer.from("batch"), Buffer.from(batchId, "utf8")]);
}

export function orderPda(orderId: string) {
  return findPda([Buffer.from("order"), Buffer.from(orderId, "utf8")]);
}

export function shipmentPda(shipmentId: string) {
  return findPda([Buffer.from("shipment"), Buffer.from(shipmentId, "utf8")]);
}

export function documentPda(hashHex: string) {
  const clean = hashHex.replace(/^0x/, "");
  return findPda([Buffer.from("document"), Buffer.from(clean, "hex")]);
}
