export const ROLES = ["EXPORTER", "ADMIN", "IMPORTER"] as const;
export type Role = (typeof ROLES)[number];

/** Roles a visitor may pick at self-registration. ADMIN is never self-assignable. */
export const SELF_REGISTER_ROLES = ["EXPORTER", "IMPORTER"] as const;

export const PERMISSIONS = {
  "vessel:create": ["EXPORTER"],
  "vessel:verify": ["ADMIN"],
  "batch:create": ["EXPORTER"],
  "batch:verify": ["ADMIN"],
  "listing:manage": ["EXPORTER"],
  "marketplace:browse": ["IMPORTER", "ADMIN", "EXPORTER"],
  "offer:create": ["IMPORTER"],
  "offer:respond": ["EXPORTER", "IMPORTER"],   // SQL enforces whose turn it is
  "order:view": ["EXPORTER", "IMPORTER", "ADMIN"],
  "order:pay": ["IMPORTER"],
  "payment:confirm": ["EXPORTER"],
  "dispute:resolve": ["ADMIN"],
  "order:monitor": ["ADMIN"],
  "shipment:manage": ["EXPORTER"],
  "delivery:confirm": ["IMPORTER"],
  "dispute:create": ["IMPORTER", "EXPORTER"],
  "verification:decide": ["ADMIN"],
  "storage:manage": ["EXPORTER"],
  "document:upload": ["EXPORTER", "IMPORTER"],
  "user:manage": ["ADMIN"],
  "audit:read": ["ADMIN"],
  "chain:read": ["EXPORTER", "ADMIN", "IMPORTER"],
  "chain:write": ["EXPORTER", "ADMIN", "IMPORTER"],
  "chain:anchor": ["ADMIN"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role | null | undefined, permission: Permission): boolean {
  if (!role) return false;
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

export const HOME_BY_ROLE: Record<Role, string> = {
  EXPORTER: "/exporter",
  ADMIN: "/admin",
  IMPORTER: "/importer",
};
