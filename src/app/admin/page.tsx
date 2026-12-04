"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatedCounter } from "@/components/AnimatedCounter";
import { ModalDialog } from "@/components/ModalDialog";
import { useRole } from "@/components/RoleProvider";
import { RefreshIcon } from "@/components/icons";
import { formatCurrency } from "@/lib/seats";

type OverviewResponse = {
  metrics: {
    activeMoviesCount: number;
    totalMoviesCount: number;
    hallsCount: number;
    scheduledShowtimesCount: number;
    activeBookingsCount: number;
    checkedInCount: number;
    totalSeatsSold: number;
    totalCapacity: number;
    occupancyPercent: number;
    grossRevenueCents: number;
  };
  hallBreakdown: {
    hallId: number;
    hallName: string;
    screenType: string;
    showtimeCount: number;
    seatsSold: number;
    totalCapacity: number;
    fillPercent: number;
  }[];
};

const ROLE_MATRIX = [
  { capability: "Browse Box Office & Seat Map", cashier: "Yes", manager: "Yes", admin: "Yes" },
  { capability: "Issue Tickets & Check In Guests", cashier: "Yes", manager: "Yes", admin: "Yes" },
  { capability: "Cancel Bookings & Release Seats", cashier: "No", manager: "Yes", admin: "Yes" },
  { capability: "Manage Movies, Halls & Showtimes", cashier: "No", manager: "Yes", admin: "Yes" },
  { capability: "Access Admin Reset & Operations", cashier: "No", manager: "No", admin: "Yes" },
];

export default function AdminOperationsPage() {
  const { role, setRole, roleFetch } = useRole();
  const isAdmin = role === "admin";

  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/overview", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to load admin overview.");
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  async function handleReset() {
    setResetting(true);
    setStatusBanner(null);
    try {
      const res = await roleFetch("/api/demo/reset", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setStatusBanner(json.error ?? "Reset failed.");
        return;
      }
      setResetDialogOpen(false);
      setStatusBanner("Database restored to initial seeded catalog, showtimes, and bookings.");
      await loadOverview();
    } catch {
      setStatusBanner("Network error while resetting database.");
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div>
          <p className="font-mono-code text-xs uppercase tracking-wider text-[var(--accent)]">
            System Control
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold sm:text-3xl">
            Admin Operations
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Live box-office totals computed from SQLite alongside role access rules.
          </p>
        </div>

        <button
          type="button"
          disabled={!isAdmin}
          onClick={() => setResetDialogOpen(true)}
          className="inline-flex min-h-[44px] items-center rounded-md border border-[var(--danger)] px-4 text-sm font-semibold text-[var(--danger)] hover:bg-[var(--danger-tint)] disabled:opacity-45"
        >
          Reset Demo Data
        </button>
      </div>

      {!isAdmin && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--accent)] bg-[var(--accent-tint)] p-4 text-sm">
          <p>
            Active role is <span className="font-mono-code font-semibold uppercase">{role}</span>. Database reset controls require Admin permissions.
          </p>
          <button
            type="button"
            onClick={() => setRole("admin")}
            className="min-h-[44px] rounded-md bg-[var(--accent)] px-3.5 text-xs font-semibold text-[var(--accent-text)]"
          >
            Switch to Admin
          </button>
        </div>
      )}

      {statusBanner && (
        <div role="status" className="rounded-md border border-[var(--success)] bg-[var(--success-tint)] p-3 text-sm font-medium text-[var(--success)]">
          {statusBanner}
        </div>
      )}

      {loading ? (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <p className="text-sm font-medium">Computing SQLite aggregates...</p>
        </div>
      ) : error || !data ? (
        <div role="alert" className="rounded-lg border border-[var(--danger)] bg-[var(--danger-tint)] p-6">
          <p className="font-semibold text-[var(--danger)]">{error ?? "Unable to load metrics."}</p>
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold"
          >
            <RefreshIcon className="h-4 w-4" />
            Retry
          </button>
        </div>
      ) : (
        <>
          <section aria-label="Box office summary metrics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
              <p className="text-xs text-[var(--text-muted)]">Gross Ticket Revenue</p>
              <p className="font-mono-code mt-1 text-2xl font-bold text-[var(--accent)]">
                <AnimatedCounter value={data.metrics.grossRevenueCents} format={formatCurrency} />
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">Confirmed &amp; checked-in orders</p>
            </div>

            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
              <p className="text-xs text-[var(--text-muted)]">Seats Sold</p>
              <p className="font-mono-code mt-1 text-2xl font-bold text-[var(--text)]">
                <AnimatedCounter value={data.metrics.totalSeatsSold} />
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Across {data.metrics.activeBookingsCount} active bookings
              </p>
            </div>

            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
              <p className="text-xs text-[var(--text-muted)]">Checked-In Guests</p>
              <p className="font-mono-code mt-1 text-2xl font-bold text-[var(--success)]">
                <AnimatedCounter value={data.metrics.checkedInCount} />
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">Scanned at gate</p>
            </div>

            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
              <p className="text-xs text-[var(--text-muted)]">Scheduled Capacity Fill</p>
              <p className="font-mono-code mt-1 text-2xl font-bold text-[var(--text)]">
                <AnimatedCounter value={data.metrics.occupancyPercent} format={(n) => `${n}%`} />
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {data.metrics.totalCapacity} total seats scheduled
              </p>
            </div>
          </section>

          <section aria-label="Hall capacity breakdown" className="space-y-3">
            <h2 className="font-display text-lg font-bold">Occupancy by Auditorium Hall</h2>
            <div tabIndex={0} role="region" aria-label="Hall occupancy breakdown table" className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Hall</th>
                    <th>Screen Format</th>
                    <th>Scheduled Shows</th>
                    <th>Seats Sold / Capacity</th>
                    <th>Fill Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {data.hallBreakdown.map((h) => (
                    <tr key={h.hallId}>
                      <th scope="row" data-label="Hall" className="font-semibold text-[var(--text)]">
                        {h.hallName}
                      </th>
                      <td data-label="Screen Format" className="font-mono-code">
                        {h.screenType}
                      </td>
                      <td data-label="Scheduled Shows" className="font-mono-code">
                        {h.showtimeCount}
                      </td>
                      <td data-label="Seats Sold" className="font-mono-code">
                        {h.seatsSold} / {h.totalCapacity}
                      </td>
                      <td data-label="Fill Rate" className="font-mono-code font-semibold text-[var(--accent)]">
                        {h.fillPercent}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section aria-label="Role permission matrix" className="space-y-3">
            <h2 className="font-display text-lg font-bold">Role Access Matrix</h2>
            <div tabIndex={0} role="region" aria-label="Role permission matrix table" className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Operation</th>
                    <th>Cashier</th>
                    <th>Manager</th>
                    <th>Admin</th>
                  </tr>
                </thead>
                <tbody>
                  {ROLE_MATRIX.map((row) => (
                    <tr key={row.capability}>
                      <th scope="row" data-label="Operation" className="font-medium text-[var(--text)]">
                        {row.capability}
                      </th>
                      <td data-label="Cashier" className="font-mono-code">{row.cashier}</td>
                      <td data-label="Manager" className="font-mono-code">{row.manager}</td>
                      <td data-label="Admin" className="font-mono-code">{row.admin}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      <ModalDialog
        open={resetDialogOpen}
        onClose={() => setResetDialogOpen(false)}
        title="Reset Demo Database?"
        titleId="admin-reset-title"
      >
        <div className="space-y-4 text-sm">
          <p className="text-[var(--text-muted)]">
            This clears current bookings, showtimes, movies, and halls, then restores the initial seeded cinema dataset.
          </p>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              autoFocus
              onClick={() => setResetDialogOpen(false)}
              className="min-h-[44px] rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-4 font-medium"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={resetting}
              onClick={() => void handleReset()}
              className="min-h-[44px] rounded-md bg-[var(--danger)] px-4 font-semibold text-[#0D0F12]"
            >
              {resetting ? "Resetting..." : "Confirm Reset"}
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
