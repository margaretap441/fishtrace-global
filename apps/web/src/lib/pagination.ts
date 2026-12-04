import { z } from "zod";

export const pageSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

export function pageRange(page: number, pageSize: number) {
  const from = (page - 1) * pageSize;
  return { from, to: from + pageSize - 1 };
}

/** Escapes % and _ so user input cannot act as a LIKE wildcard. */
export function likePattern(input: string) {
  return `%${input.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
}
