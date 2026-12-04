import { sha256Bytes } from "./crypto";

export const CHAIN_INSTRUCTIONS = [
  "initialize",
  "add_verifier",
  "remove_verifier",
  "register_batch",
  "verify_batch",
  "update_batch_status",
  "list_batch",
  "create_order_reference",
  "create_shipment_reference",
  "record_shipment_status",
  "confirm_delivery",
  "record_document_hash",
] as const;

export type ChainInstruction = (typeof CHAIN_INSTRUCTIONS)[number];

const discriminatorCache = new Map<ChainInstruction, Uint8Array>();

export async function instructionDiscriminator(name: ChainInstruction): Promise<Uint8Array> {
  const cached = discriminatorCache.get(name);
  if (cached) return cached;
  const full = await sha256Bytes(new TextEncoder().encode(`global:${name}`));
  const discriminator = full.slice(0, 8);
  discriminatorCache.set(name, discriminator);
  return discriminator;
}

class Writer {
  private parts: Uint8Array[] = [];

  u8(value: number): this {
    if (!Number.isInteger(value) || value < 0 || value > 255) throw new Error("Invalid u8");
    this.parts.push(Uint8Array.of(value));
    return this;
  }

  u32(value: number): this {
    const bytes = new Uint8Array(4);
    new DataView(bytes.buffer).setUint32(0, value, true);
    this.parts.push(bytes);
    return this;
  }

  bytes(value: Uint8Array): this {
    this.parts.push(value);
    return this;
  }

  hash32(value: Uint8Array | string): this {
    const bytes = typeof value === "string" ? hexToBytesSafe(value) : value;
    if (bytes.length !== 32) throw new Error("Expected 32 bytes");
    this.parts.push(bytes);
    return this;
  }

  string(value: string): this {
    const bytes = new TextEncoder().encode(value);
    this.u32(bytes.length);
    this.parts.push(bytes);
    return this;
  }

  vecStrings(values: string[]): this {
    this.u32(values.length);
    for (const value of values) this.string(value);
    return this;
  }

  result(): Uint8Array {
    const total = this.parts.reduce((n, part) => n + part.length, 0);
    const out = new Uint8Array(total);
    let offset = 0;
    for (const part of this.parts) {
      out.set(part, offset);
      offset += part.length;
    }
    return out;
  }
}

function hexToBytesSafe(hex: string): Uint8Array {
  const clean = hex.replace(/^0x/, "");
  if (clean.length !== 64 || !/^[0-9a-fA-F]+$/.test(clean)) throw new Error("Expected 32-byte hex string");
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export type InstructionArgs = {
  id?: string;
  batchId?: string;
  orderId?: string;
  shipmentId?: string;
  batchIds?: string[];
  metadataHash?: string;
  documentHash?: string;
  evidenceHash?: string;
  noteHash?: string;
  listingHash?: string;
  referenceHash?: string;
  deliveryHash?: string;
  docType?: string;
  status?: number;
  verifier?: string;
};

export async function encodeInstruction(name: ChainInstruction, args: InstructionArgs = {}): Promise<string> {
  const writer = new Writer();
  writer.bytes(await instructionDiscriminator(name));

  switch (name) {
    case "initialize":
      break;
    case "add_verifier":
    case "remove_verifier":
      writer.hash32(requirePubkey(args.verifier));
      break;
    case "register_batch":
      writer.string(required(args.id, "id"));
      writer.hash32(required(args.metadataHash, "metadataHash"));
      writer.hash32(required(args.documentHash, "documentHash"));
      break;
    case "verify_batch":
      writer.hash32(required(args.evidenceHash, "evidenceHash"));
      break;
    case "update_batch_status":
      writer.u8(requiredNumber(args.status, "status"));
      writer.hash32(required(args.noteHash, "noteHash"));
      break;
    case "list_batch":
      writer.hash32(required(args.listingHash, "listingHash"));
      break;
    case "create_order_reference":
      writer.string(required(args.id, "id"));
      writer.string(required(args.batchId, "batchId"));
      writer.hash32(required(args.referenceHash, "referenceHash"));
      break;
    case "create_shipment_reference":
      writer.string(required(args.id, "id"));
      writer.string(required(args.orderId, "orderId"));
      writer.hash32(required(args.referenceHash, "referenceHash"));
      writer.vecStrings(args.batchIds ?? []);
      break;
    case "record_shipment_status":
      writer.u8(requiredNumber(args.status, "status"));
      writer.hash32(required(args.noteHash, "noteHash"));
      break;
    case "confirm_delivery":
      writer.hash32(required(args.deliveryHash, "deliveryHash"));
      break;
    case "record_document_hash":
      writer.hash32(required(args.documentHash, "documentHash"));
      writer.string(required(args.batchId, "batchId"));
      writer.string(required(args.docType, "docType"));
      break;
  }

  return bytesToBase64(writer.result());
}

function requirePubkey(value: string | undefined): Uint8Array {
  if (!value) throw new Error("Missing verifier");
  return hexToBytesSafe(value);
}

function required(value: string | undefined, name: string): string {
  if (!value) throw new Error(`Missing ${name}`);
  return value;
}

function requiredNumber(value: number | undefined, name: string): number {
  if (value === undefined) throw new Error(`Missing ${name}`);
  return value;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}
