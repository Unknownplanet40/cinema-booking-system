"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";

const SEEDED_ACCOUNTS = [
  { role: "Customer", email: "customer@cineview.local", note: "Browse, 3D seat preview, checkout, My Tickets" },
  { role: "Cashier", email: "cashier@cineview.local", note: "Front Desk lookup & guest check-in" },
  { role: "Manager", email: "manager@cineview.local", note: "Showtimes, TMDB catalog, halls, coupons" },
  { role: "Admin", email: "admin@cineview.local", note: "Full operations + revenue & DB reset" },
];

export default function LoginPage() {
  const router = useRouter();
  const { user, loading, refreshUser } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (loading || !user) return;
    if (user.role === "customer") router.replace("/my-tickets");
    else if (user.role === "cashier") router.replace("/staff");
    else router.replace("/admin");
  }, [loading, user, router]);

  if (loading || user) {
    return null;
  }

  async function submitCredentials(loginEmail: string, loginPassword: string) {
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Invalid email or password.");
        return;
      }
      await refreshUser();
      const params = new URLSearchParams(window.location.search);
      const next = params.get("next");
      if (next && next.startsWith("/")) {
        router.push(next);
      } else if (data.user?.role === "customer") {
        router.push("/my-tickets");
      } else if (data.user?.role === "cashier") {
        router.push("/staff");
      } else {
        router.push("/admin");
      }
      router.refresh();
    } catch {
      setError("Network error while signing in.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-6 px-4 py-10">
      <div>
        <p className="font-mono-code text-xs uppercase tracking-wider text-[var(--accent)]">
          CineView Account
        </p>
        <h1 className="font-display mt-1 text-3xl font-bold">Sign In</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Sign in to complete bookings, view digital stubs, or open staff operations.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitCredentials(email, password);
        }}
        className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5"
      >
        <div>
          <label htmlFor="login-email" className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
            Email Address
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            suppressHydrationWarning
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="customer@example.com"
            className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
          />
        </div>

        <div>
          <label htmlFor="login-password" className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
            Password
          </label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            suppressHydrationWarning
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter password"
            className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
          />
        </div>

        {error && (
          <div role="alert" className="rounded border border-[var(--danger)] bg-[var(--danger-tint)] p-3 text-xs text-[var(--danger)]">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-[44px] w-full items-center justify-center rounded-md bg-[var(--primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--primary-hover)] disabled:opacity-50"
        >
          {submitting ? "Signing In..." : "Sign In"}
        </button>

        <p className="text-center text-xs text-[var(--text-muted)]">
          New to CineView?{" "}
          <Link href="/register" className="font-semibold text-[var(--primary)] hover:underline">
            Create customer account
          </Link>
        </p>
      </form>

      <section aria-label="Seeded accounts" className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-bold">Seeded Demo Accounts</h2>
          <span className="font-mono-code text-xs text-[var(--text-muted)]">Pass: Marquee123!</span>
        </div>
        <div className="mt-3 space-y-2">
          {SEEDED_ACCOUNTS.map((acc) => (
            <div
              key={acc.email}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] p-2.5 text-xs"
            >
              <div className="min-w-0">
                <p className="font-semibold">
                  {acc.role}{" "}
                  <span className="font-mono-code font-normal text-[var(--text-muted)]">
                    ({acc.email})
                  </span>
                </p>
                <p className="text-[var(--text-muted)]">{acc.note}</p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void submitCredentials(acc.email, "Marquee123!")}
                className="min-h-[44px] rounded border border-[var(--border-strong)] bg-[var(--surface)] px-3 font-semibold hover:border-[var(--primary)]"
              >
                Use {acc.role}
              </button>
            </div>
          ))}
        </div>
        <div className="mt-3 border-t border-[var(--border)] pt-3 text-center">
          <Link href="/demo" className="text-xs font-semibold text-[var(--primary)] hover:underline">
            Open Evaluator &amp; Demo Guide
          </Link>
        </div>
      </section>
    </div>
  );
}
