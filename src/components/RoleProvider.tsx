"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { CinemaRole } from "@/lib/roles";

type RoleContextValue = {
  role: CinemaRole;
  setRole: (next: CinemaRole) => void;
  roleFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
};

const RoleContext = createContext<RoleContextValue | null>(null);

function readInitialRole(): CinemaRole {
  if (typeof window === "undefined") return "admin";
  try {
    const stored = window.localStorage.getItem("cinema_role");
    if (stored === "cashier" || stored === "manager" || stored === "admin") {
      return stored;
    }
  } catch {
    // Ignore storage access errors in restricted environments.
  }
  return "admin";
}

export function RoleProvider({ children }: { children: ReactNode }) {
  const [role, setRoleState] = useState<CinemaRole>("admin");

  useEffect(() => {
    const initial = readInitialRole();
    setRoleState(initial);
    document.cookie = `cinema_role=${initial}; path=/; max-age=2592000; SameSite=Lax`;
  }, []);

  const setRole = useCallback((next: CinemaRole) => {
    setRoleState(next);
    try {
      window.localStorage.setItem("cinema_role", next);
    } catch {
      // Ignore storage failures.
    }
    document.cookie = `cinema_role=${next}; path=/; max-age=2592000; SameSite=Lax`;
  }, []);

  const roleFetch = useCallback(
    (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      headers.set("x-cinema-role", role);
      return fetch(input, { ...init, headers });
    },
    [role]
  );

  return (
    <RoleContext.Provider value={{ role, setRole, roleFetch }}>
      {children}
    </RoleContext.Provider>
  );
}

export function useRole(): RoleContextValue {
  const ctx = useContext(RoleContext);
  if (!ctx) {
    throw new Error("useRole must be used inside RoleProvider");
  }
  return ctx;
}
