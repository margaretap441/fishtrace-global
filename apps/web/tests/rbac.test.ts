import { describe, expect, it } from "vitest";
import { can, SELF_REGISTER_ROLES } from "@/lib/rbac";
import { registerSchema } from "@/modules/auth/schemas";

describe("rbac", () => {
  it("memisahkan izin per role", () => {
    expect(can("EXPORTER", "batch:create")).toBe(true);
    expect(can("IMPORTER", "batch:create")).toBe(false);
    expect(can("ADMIN", "batch:verify")).toBe(true);
    expect(can("EXPORTER", "batch:verify")).toBe(false);
    expect(can(null, "marketplace:browse")).toBe(false);
  });
  it("ADMIN tidak bisa dipilih saat registrasi", () => {
    expect(SELF_REGISTER_ROLES).not.toContain("ADMIN");
    const base = { email: "a@b.co", password: "passwordpanjang", fullName: "Budi", companyName: "PT Laut", countryCode: "id" };
    expect(registerSchema.safeParse({ ...base, role: "ADMIN" }).success).toBe(false);
    const ok = registerSchema.parse({ ...base, role: "EXPORTER" });
    expect(ok.countryCode).toBe("ID");
  });
});
