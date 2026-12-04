"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { RefreshIcon } from "@/components/icons";

type OverviewMetrics = {
  citiesCount: number;
  cinemasCount: number;
  activeMoviesCount: number;
  scheduledShowtimesCount: number;
  activeBookingsCount: number;
};

export default function DemoPage() {
  const { user } = useAuth();
  const [metrics, setMetrics] = useState<OverviewMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [resetting, setResetting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadMetrics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/overview", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setMetrics(data.metrics ?? null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMetrics();
  }, [loadMetrics]);

  async function handleReset() {
    setResetting(true);
    setNotice(null);
    try {
      const res = await fetch("/api/demo/reset", {
        method: "POST",
        headers: { "x-demo-action": "1" },
      });
      const data = await res.json();
      if (res.ok) {
        setNotice(
          `Seeded ${data.counts.movies} movies, ${data.counts.cinemas} cinema branches, ${data.counts.showtimes} showtimes, and ${data.counts.bookings} bookings.`
        );
        await loadMetrics();
      }
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div>
          <p className="font-mono-code text-xs uppercase tracking-wider text-[var(--accent)]">
            Vercel &amp; Local Evaluator Route
          </p>
          <h1 className="font-display mt-1 text-3xl font-bold">Interactive Demo</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            SQLite + Drizzle migrations auto-initialize on cold start with multi-branch cinema schedules, 3D seat views, snacks, coupons, and scrypt session auth.
          </p>
        </div>

        <button
          type="button"
          disabled={resetting}
          onClick={() => void handleReset()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[var(--primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--primary-hover)] disabled:opacity-50"
        >
          <RefreshIcon className="h-4 w-4" />
          {resetting ? "Resetting..." : "Reset Demo Database"}
        </button>
      </div>

      {notice && (
        <div role="status" className="rounded-md border border-[var(--success)] bg-[var(--success-tint)] p-3 text-sm text-[var(--success)]">
          {notice}
        </div>
      )}

      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="font-display text-lg font-bold">Live Database State</h2>
        {loading || !metrics ? (
          <p className="mt-2 text-sm text-[var(--text-muted)]">Loading live database counts...</p>
        ) : (
          <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded border border-[var(--border)] bg-[var(--surface-elevated)] p-3">
              <dt className="text-xs text-[var(--text-muted)]">Cities &amp; Branches</dt>
              <dd className="font-mono-code mt-1 text-xl font-bold">
                {metrics.citiesCount} / {metrics.cinemasCount}
              </dd>
            </div>
            <div className="rounded border border-[var(--border)] bg-[var(--surface-elevated)] p-3">
              <dt className="text-xs text-[var(--text-muted)]">Active Films</dt>
              <dd className="font-mono-code mt-1 text-xl font-bold">{metrics.activeMoviesCount}</dd>
            </div>
            <div className="rounded border border-[var(--border)] bg-[var(--surface-elevated)] p-3">
              <dt className="text-xs text-[var(--text-muted)]">Scheduled Shows</dt>
              <dd className="font-mono-code mt-1 text-xl font-bold">{metrics.scheduledShowtimesCount}</dd>
            </div>
            <div className="rounded border border-[var(--border)] bg-[var(--surface-elevated)] p-3">
              <dt className="text-xs text-[var(--text-muted)]">Active Bookings</dt>
              <dd className="font-mono-code mt-1 text-xl font-bold text-[var(--accent)]">
                {metrics.activeBookingsCount}
              </dd>
            </div>
          </dl>
        )}
      </section>

      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="font-display text-lg font-bold">Test Checklist</h2>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Current session: {user ? `${user.name} (${user.role})` : "Guest (browse & 3D seat preview enabled; sign in to checkout)"}.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link href="/" className="inline-flex min-h-[44px] items-center rounded-md bg-[var(--primary)] px-4 text-xs font-semibold text-white">
            Browse Movies &amp; 3D Seat View
          </Link>
          <Link href="/login" className="inline-flex min-h-[44px] items-center rounded-md border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-4 text-xs font-semibold">
            Sign In (Customer / Staff / Admin)
          </Link>
        </div>
      </section>
    </div>
  );
}
