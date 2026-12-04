import { Badge } from "./ui";

const good = ["VERIFIED", "PAID", "COMPLETED", "DELIVERED", "ACCEPTED", "CONFIRMED", "LISTED"];
const bad = ["REJECTED", "CANCELLED", "FAILED", "DISPUTED", "EXPIRED"];
const warn = ["PENDING", "PENDING_VERIFICATION", "PENDING_CONFIRMATION", "UNPAID", "REVISION_REQUIRED", "COUNTERED", "AWAITING_DOCUMENTS"];

export const Status = ({ s }: { s: string }) => (
  <Badge t={good.includes(s) ? "ok" : bad.includes(s) ? "bad" : warn.includes(s) ? "warn" : "info"}>{s.replaceAll("_", " ")}</Badge>
);
