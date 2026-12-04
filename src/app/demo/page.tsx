"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRole } from "@/components/RoleProvider";
import { RefreshIcon } from "@/components/icons";
import type { CinemaRole } from "@/lib/roles";

type DemoSummary = {
  metrics: {
    activeMoviesCount: number;
    hallsCount: number;
    scheduledShowtimesCount: number;
    activeBookingsCount: number;
  };
};

type ShowtimePreview = {
  id: number;
  movieTitle: string;
  hallName: string;
  availableSeats: number;
};

export default function InteractiveDemoPage() {
  const { role, setRole } = useRole();
  const [summary, setSummary] = useState<DemoSummary | null>(null);
  const [firstShowtime, setFirstShowtime] = useState<ShowtimePreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [oRes, sRes] = await Promise.all([
        fetch("/api/overview", { cache: "no-store" }),
        fetch("/api/showtimes", { cache: "no-store" }),
      ]);
      if (!oRes.ok || !sRes.ok) {
        throw new Error("Failed to read live SQLite demo state.");
      }
      const oData = await oRes.json();
      const sData = await sRes.json();
      setSummary(oData);
      const scheduled = (sData.showtimes ?? []).find(
        (s: { status: string; availableSeats: number }) =>
          s.status === "scheduled" && s.availableSeats > 0
      );
      setFirstShowtime(scheduled ?? sData.showtimes?.[0] ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load demo status.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  async function handleDemoReset() {
    setResetting(true);
    setResetNotice(null);
    try {
      const res = await fetch("/api/demo/reset", {
        method: "POST",
        headers: { "x-demo-action": "1" },
      });
      const json = await res.json();
      if (!res.ok) {
        setResetNotice(json.error ?? "Demo reset failed.");
        return;
      }
      setResetNotice(
        `Seeded ${json.counts.movies} movies, ${json.counts.halls} halls, ${json.counts.showtimes} showtimes, and ${json.counts.bookings} bookings.`
      );
      await loadStatus();
    } catch {
      setResetNotice("Network error while resetting SQLite.");
    } finally {
      setResetting(false);
    }
  }

  const roles: { id: CinemaRole; title: string; scope: string }[] = [
    {
      id: "cashier",
      title: "Cashier",
      scope: "Sell tickets, inspect seat maps, and check guests in at the door.",
    },
    {
      id: "manager",
      title: "Manager",
      scope: "Schedule showtimes, manage film catalog and halls, cancel bookings.",
    },
    {
      id: "admin",
      title: "Admin",
      scope: "Full operations access including revenue overview and database resets.",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div>
          <p className="font-mono-code text-xs uppercase tracking-wider text-[var(--accent)]">
            Vercel &amp; Local Evaluator Route
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold sm:text-3xl">
            Interactive Demo Environment
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Live SQLite backend with Drizzle migrations. Cold starts automatically migrate and seed when no database exists.
          </p>
        </div>

        <button
          type="button"
          disabled={resetting}
          onClick={() => void handleDemoReset()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
        >
          <RefreshIcon className="h-4 w-4" />
          {resetting ? "Resetting SQLite..." : "Reset Demo Database"}
        </button>
      </div>

      {resetNotice && (
        <div role="status" className="rounded-md border border-[var(--success)] bg-[var(--success-tint)] p-3 text-sm font-medium text-[var(--success)]">
          {resetNotice}
        </div>
      )}

      {/* Live SQLite Row Counts */}
      <section aria-label="Live database status" className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="font-display text-lg font-bold">Live SQLite Database State</h2>
        {loading ? (
          <p className="mt-2 text-sm text-[var(--text-muted)]">Checking SQLite tables...</p>
        ) : error || !summary ? (
          <div role="alert" className="mt-3 rounded border border-[var(--danger)] bg-[var(--danger-tint)] p-3 text-sm text-[var(--danger)]">
            {error ?? "Database unreachable."}
          </div>
        ) : (
          <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded border border-[var(--border)] bg-[var(--surface-elevated)] p-3">
              <dt className="text-xs text-[var(--text-muted)]">Active Films</dt>
              <dd className="font-mono-code mt-1 text-xl font-bold">{summary.metrics.activeMoviesCount}</dd>
            </div>
            <div className="rounded border border-[var(--border)] bg-[var(--surface-elevated)] p-3">
              <dt className="text-xs text-[var(--text-muted)]">Auditorium Halls</dt>
              <dd className="font-mono-code mt-1 text-xl font-bold">{summary.metrics.hallsCount}</dd>
            </div>
            <div className="rounded border border-[var(--border)] bg-[var(--surface-elevated)] p-3">
              <dt className="text-xs text-[var(--text-muted)]">Scheduled Shows</dt>
              <dd className="font-mono-code mt-1 text-xl font-bold">{summary.metrics.scheduledShowtimesCount}</dd>
            </div>
            <div className="rounded border border-[var(--border)] bg-[var(--surface-elevated)] p-3">
              <dt className="text-xs text-[var(--text-muted)]">Active Bookings</dt>
              <dd className="font-mono-code mt-1 text-xl font-bold text-[var(--accent)]">
                {summary.metrics.activeBookingsCount}
              </dd>
            </div>
          </dl>
        )}
      </section>

      {/* Quick Role Switcher */}
      <section aria-label="Switch demo operator role" className="space-y-3">
        <h2 className="font-display text-lg font-bold">1. Pick an Operator Role</h2>
        <div className="grid gap-3 md:grid-cols-3">
          {roles.map((r) => {
            const active = role === r.id;
            return (
              <button
                key={r.id}
                type="button"
                aria-pressed={active}
                onClick={() => setRole(r.id)}
                className={`min-h-[44px] rounded-lg border p-4 text-left transition-colors ${
                  active
                    ? "border-[var(--accent)] bg-[var(--accent-tint)]"
                    : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-base font-bold">{r.title}</span>
                  {active && (
                    <span className="rounded bg-[var(--accent)] px-2 py-0.5 font-mono-code text-[11px] font-semibold text-[var(--accent-text)]">
                      ACTIVE
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-xs text-[var(--text-muted)]">{r.scope}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Guided Launchers */}
      <section aria-label="Demo workflows" className="space-y-3">
        <h2 className="font-display text-lg font-bold">2. Jump Into Workflows</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Link
            href={firstShowtime ? `/book/${firstShowtime.id}` : "/"}
            className="flex min-h-[44px] flex-col justify-between rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 hover:border-[var(--accent)]"
          >
            <div>
              <p className="font-display font-bold text-[var(--text)]">
                Interactive Seat Map &amp; Ticket Stub
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {firstShowtime
                  ? `Open "${firstShowtime.movieTitle}" in ${firstShowtime.hallName} (${firstShowtime.availableSeats} seats open).`
                  : "Browse Now Showing and pick a screening."}
              </p>
            </div>
            <span className="mt-3 text-xs font-semibold text-[var(--accent)]">
              Open Seat Map
            </span>
          </Link>

          <Link
            href="/bookings"
            className="flex min-h-[44px] flex-col justify-between rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 hover:border-[var(--accent)]"
          >
            <div>
              <p className="font-display font-bold text-[var(--text)]">
                Bookings Lookup &amp; Guest Check-In
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Search seeded reservations (try MD-48219A), print stubs, or test seat release on cancel.
              </p>
            </div>
            <span className="mt-3 text-xs font-semibold text-[var(--accent)]">
              Open Bookings Desk
            </span>
          </Link>

          <Link
            href="/schedule"
            className="flex min-h-[44px] flex-col justify-between rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 hover:border-[var(--accent)]"
          >
            <div>
              <p className="font-display font-bold text-[var(--text)]">
                Showtimes &amp; Overlap Validation
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Schedule screenings across halls and test the 15-minute hall conflict guard.
              </p>
            </div>
            <span className="mt-3 text-xs font-semibold text-[var(--accent)]">
              Open Showtimes
            </span>
          </Link>

          <Link
            href="/admin"
            className="flex min-h-[44px] flex-col justify-between rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 hover:border-[var(--accent)]"
          >
            <div>
              <p className="font-display font-bold text-[var(--text)]">
                Admin Revenue &amp; Hall Breakdown
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                View real-time SQLite ticket revenue, occupancy percentages, and role permissions.
              </p>
            </div>
            <span className="mt-3 text-xs font-semibold text-[var(--accent)]">
              Open Admin Overview
            </span>
          </Link>
        </div>
      </section>
    </div>
  );
}
