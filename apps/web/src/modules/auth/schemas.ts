import { z } from "zod";
import { SELF_REGISTER_ROLES } from "@/lib/rbac";

export const registerSchema = z.object({
  email: z.email().max(254).transform((v) => v.toLowerCase()),
  password: z.string().min(10, "Minimal 10 karakter").max(128),
  fullName: z.string().trim().min(2).max(120),
  companyName: z.string().trim().min(2).max(200),
  role: z.enum(SELF_REGISTER_ROLES),
  countryCode: z.string().length(2).toUpperCase(),
});

export const loginSchema = z.object({
  email: z.email().transform((v) => v.toLowerCase()),
  password: z.string().min(1).max(128),
});

export type RegisterInput = z.infer<typeof registerSchema>;
