import { SYSTEM_PROGRAM_ID } from "./constants";
import { batchPda, configPda, documentPda, orderPda, shipmentPda } from "./pda";
import type { ChainInstruction, InstructionArgs } from "./encoding";

export type ChainAccountMeta = { pubkey: string; isSigner: boolean; isWritable: boolean };

export type ChainBuildContext = {
  instruction: ChainInstruction;
  args: InstructionArgs;
  signer: string;
};

const read = (pubkey: string): ChainAccountMeta => ({ pubkey, isSigner: false, isWritable: false });
const write = (pubkey: string): ChainAccountMeta => ({ pubkey, isSigner: false, isWritable: true });
const signer = (pubkey: string, writable = false): ChainAccountMeta => ({ pubkey, isSigner: true, isWritable: writable });

export type BuiltAccounts = { keys: ChainAccountMeta[]; pda: string | null };

export function buildAccounts(ctx: ChainBuildContext): BuiltAccounts {
  const { instruction: name, args, signer: wallet } = ctx;
  const system = read(SYSTEM_PROGRAM_ID);

  switch (name) {
    case "initialize":
      return { keys: [write(configPda()[0].toBase58()), signer(wallet, true), system], pda: configPda()[0].toBase58() };
    case "add_verifier":
    case "remove_verifier":
      return { keys: [write(configPda()[0].toBase58()), signer(wallet)], pda: configPda()[0].toBase58() };
    case "register_batch": {
      const pda = batchPda(required(args.id))[0].toBase58();
      return { keys: [write(pda), signer(wallet, true), system], pda };
    }
    case "verify_batch":
    case "update_batch_status": {
      const pda = batchPda(required(args.id))[0].toBase58();
      return { keys: [write(pda), read(configPda()[0].toBase58()), signer(wallet)], pda };
    }
    case "list_batch": {
      const pda = batchPda(required(args.id))[0].toBase58();
      return { keys: [write(pda), signer(wallet)], pda };
    }
    case "create_order_reference": {
      const pda = orderPda(required(args.id))[0].toBase58();
      return { keys: [write(pda), read(batchPda(required(args.batchId))[0].toBase58()), signer(wallet, true), system], pda };
    }
    case "create_shipment_reference": {
      const pda = shipmentPda(required(args.id))[0].toBase58();
      const batches = (args.batchIds ?? []).map((id) => read(batchPda(id)[0].toBase58()));
      return {
        keys: [write(pda), read(orderPda(required(args.orderId))[0].toBase58()), signer(wallet, true), system, ...batches],
        pda,
      };
    }
    case "record_shipment_status": {
      const pda = shipmentPda(required(args.id))[0].toBase58();
      return { keys: [write(pda), read(configPda()[0].toBase58()), signer(wallet)], pda };
    }
    case "confirm_delivery": {
      const pda = shipmentPda(required(args.id))[0].toBase58();
      return { keys: [write(pda), read(orderPda(required(args.orderId))[0].toBase58()), signer(wallet)], pda };
    }
    case "record_document_hash": {
      const pda = documentPda(required(args.documentHash))[0].toBase58();
      return { keys: [write(pda), signer(wallet, true), system], pda };
    }
  }
}

function required(value: string | undefined): string {
  if (!value) throw new Error("Missing id");
  return value;
}
