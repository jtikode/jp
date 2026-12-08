import type { Role } from "@/generated/prisma/client";

// Kept apart from permissions.ts so middleware can import it without pulling in
// the database client.
export const ROLE_HOME: Record<Role, string> = {
  SALESMAN: "/team/salesman/dashboard",
  TELECALLER: "/team/telecaller/dashboard",
  WAREHOUSE: "/team/warehouse",
  ADMIN: "/team/admin/dashboard",
};
