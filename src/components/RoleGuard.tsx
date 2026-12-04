"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import type { CinemaRole } from "@/lib/roles";
import { useAuth } from "./AuthProvider";

function roleRank(role: CinemaRole): number {
  switch (role) {
    case "admin":
      return 4;
    case "manager":
      return 3;
    case "cashier":
      return 2;
    case "customer":
      return 1;
  }
}

export function RoleGuard({
  minRole,
  children,
}: {
  minRole: CinemaRole;
  children: ReactNode;
}) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div role="status" className="mx-auto max-w-4xl p-8 text-center">
        <p className="text-sm text-[var(--text-muted)]">Verifying account access...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div role="alert" className="mx-auto my-8 max-w-md rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6 text-center">
        <h1 className="font-display text-xl font-bold">Sign In Required</h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          Sign in with an authorized account to open this page.
        </p>
        <Link
          href="/login"
          className="mt-4 inline-flex min-h-[44px] items-center rounded-md bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-text)]"
        >
          Sign In
        </Link>
      </div>
    );
  }

  if (roleRank(user.role) < roleRank(minRole)) {
    return (
      <div role="alert" className="mx-auto my-8 max-w-md rounded-lg border border-[var(--danger)] bg-[var(--surface)] p-6 text-center">
        <h1 className="font-display text-xl font-bold text-[var(--danger)]">Access Restricted</h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          This area requires {minRole} permissions. Your account role is {user.role}.
        </p>
        <Link
          href="/"
          className="mt-4 inline-flex min-h-[44px] items-center rounded-md bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-text)]"
        >
          Back to Movies
        </Link>
      </div>
    );
  }

  return <>{children}</>;
}
