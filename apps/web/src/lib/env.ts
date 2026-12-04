import { z } from "zod";

const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
});

let cached: z.infer<typeof schema> | null = null;

/** Server-side only. Throws early with a clear message if a variable is missing. */
export function serverEnv() {
  if (!cached) cached = schema.parse(process.env);
  return cached;
}
