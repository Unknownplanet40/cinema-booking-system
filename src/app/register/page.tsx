"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";

export default function RegisterPage() {
  const router = useRouter();
  const { user, loading, refreshUser } = useAuth();
  const [name, setName] = useState("");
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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Registration failed.");
        return;
      }
      await refreshUser();
      router.push("/my-tickets");
      router.refresh();
    } catch {
      setError("Network error while creating account.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-6 px-4 py-10">
      <div>
        <p className="font-mono-code text-xs uppercase tracking-wider text-[var(--accent)]">
          Customer Registration
        </p>
        <h1 className="font-display mt-1 text-3xl font-bold">Create Account</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Reserve seats, order snacks, and manage your digital tickets.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5"
      >
        <div>
          <label htmlFor="reg-name" className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
            Full Name
          </label>
          <input
            id="reg-name"
            type="text"
            autoComplete="name"
            suppressHydrationWarning
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your Name"
            className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
          />
        </div>

        <div>
          <label htmlFor="reg-email" className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
            Email Address
          </label>
          <input
            id="reg-email"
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
          <label htmlFor="reg-password" className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
            Password (minimum 8 characters)
          </label>
          <input
            id="reg-password"
            type="password"
            autoComplete="new-password"
            suppressHydrationWarning
            minLength={8}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 8 characters"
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
          {submitting ? "Creating Account..." : "Create Account"}
        </button>

        <p className="text-center text-xs text-[var(--text-muted)]">
          Already registered?{" "}
          <Link href="/login" className="font-semibold text-[var(--primary)] hover:underline">
            Sign in
          </Link>
        </p>
      </form>
    </div>
  );
}
