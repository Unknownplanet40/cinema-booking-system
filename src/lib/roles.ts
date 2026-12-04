import { cookies, headers } from "next/headers";

export type CinemaRole = "cashier" | "manager" | "admin";

export type PermissionAction =
  | "bookings:create"
  | "bookings:checkin"
  | "bookings:cancel"
  | "movies:write"
  | "halls:write"
  | "showtimes:write"
  | "admin:view"
  | "demo:reset";

const ROLE_PERMISSIONS: Record<CinemaRole, ReadonlySet<PermissionAction>> = {
  cashier: new Set(["bookings:create", "bookings:checkin"]),
  manager: new Set([
    "bookings:create",
    "bookings:checkin",
    "bookings:cancel",
    "movies:write",
    "halls:write",
    "showtimes:write",
  ]),
  admin: new Set([
    "bookings:create",
    "bookings:checkin",
    "bookings:cancel",
    "movies:write",
    "halls:write",
    "showtimes:write",
    "admin:view",
    "demo:reset",
  ]),
};

export function parseCinemaRole(value: string | null | undefined): CinemaRole {
  if (value === "cashier" || value === "manager" || value === "admin") {
    return value;
  }
  return "admin";
}

export function hasPermission(role: CinemaRole, action: PermissionAction): boolean {
  return ROLE_PERMISSIONS[role].has(action);
}

export async function getRequestRole(): Promise<CinemaRole> {
  const headerStore = await headers();
  const headerRole = headerStore.get("x-cinema-role");
  if (headerRole === "cashier" || headerRole === "manager" || headerRole === "admin") {
    return headerRole;
  }

  const cookieStore = await cookies();
  const cookieRole = cookieStore.get("cinema_role")?.value;
  return parseCinemaRole(cookieRole);
}

export function getRoleLabel(role: CinemaRole): string {
  switch (role) {
    case "admin":
      return "Admin";
    case "manager":
      return "Manager";
    case "cashier":
      return "Cashier";
  }
}
