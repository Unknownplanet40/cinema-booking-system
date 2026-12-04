import { getCurrentUser } from "@/lib/auth";

export type CinemaRole = "customer" | "cashier" | "manager" | "admin";

export type PermissionAction =
  | "bookings:create"
  | "bookings:view_all"
  | "bookings:checkin"
  | "bookings:cancel"
  | "movies:write"
  | "halls:write"
  | "showtimes:write"
  | "coupons:write"
  | "admin:view"
  | "demo:reset";

const ROLE_PERMISSIONS: Record<CinemaRole, ReadonlySet<PermissionAction>> = {
  customer: new Set(["bookings:create"]),
  cashier: new Set(["bookings:create", "bookings:view_all", "bookings:checkin"]),
  manager: new Set([
    "bookings:create",
    "bookings:view_all",
    "bookings:checkin",
    "bookings:cancel",
    "movies:write",
    "halls:write",
    "showtimes:write",
    "coupons:write",
  ]),
  admin: new Set([
    "bookings:create",
    "bookings:view_all",
    "bookings:checkin",
    "bookings:cancel",
    "movies:write",
    "halls:write",
    "showtimes:write",
    "coupons:write",
    "admin:view",
    "demo:reset",
  ]),
};

export function hasPermission(role: CinemaRole, action: PermissionAction): boolean {
  return ROLE_PERMISSIONS[role].has(action);
}

export async function getRequestRole(): Promise<CinemaRole | null> {
  const user = await getCurrentUser();
  return user?.role ?? null;
}
