"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import { useRole } from "@/components/RoleProvider";
import { TicketStubModal, type TicketModalBooking } from "@/components/TicketStubModal";
import { RefreshIcon } from "@/components/icons";
import { formatCurrency, formatShowtimeDate, formatShowtimeTime } from "@/lib/seats";

type BookingRow = TicketModalBooking & {
  showtimeId: number;
  issuedByRole: string;
  createdAt: string;
};

export default function BookingsDeskPage() {
  const { role, roleFetch } = useRole();
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [selectedTicket, setSelectedTicket] = useState<TicketModalBooking | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<BookingRow | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/bookings", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to load bookings.");
      setBookings(data.bookings ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load bookings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter !== "all" && b.status !== statusFilter) return false;
      if (
        q &&
        !b.bookingCode.toLowerCase().includes(q) &&
        !b.customerName.toLowerCase().includes(q) &&
        !b.movieTitle.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [bookings, search, statusFilter]);

  async function updateBookingStatus(id: number, status: "checked_in" | "cancelled") {
    setBusyId(id);
    setActionMsg(null);
    try {
      const res = await roleFetch(`/api/bookings/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionMsg(data.error ?? "Action failed.");
        return;
      }
      setConfirmCancel(null);
      await loadBookings();
    } catch {
      setActionMsg("Network error while updating booking.");
    } finally {
      setBusyId(null);
    }
  }

  const canCancel = role === "manager" || role === "admin";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div>
          <p className="font-mono-code text-xs uppercase tracking-wider text-[var(--accent)]">
            Ticket Counter
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold sm:text-3xl">
            Bookings &amp; Check-In Desk
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Look up reservations by booking code, inspect stubs, check guests in, or release cancelled seats.
          </p>
        </div>

        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)]"
        >
          Issue New Ticket
        </Link>
      </div>

      {/* Filters */}
      <div className="grid gap-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 sm:grid-cols-2">
        <div>
          <label htmlFor="booking-search" className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]">
            Search Booking Code, Guest, or Film
          </label>
          <input
            id="booking-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="MD-48219A or guest name..."
            className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm text-[var(--text)]"
          />
        </div>

        <div>
          <label htmlFor="booking-status" className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]">
            Ticket Status
          </label>
          <select
            id="booking-status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm text-[var(--text)]"
          >
            <option value="all">All Statuses</option>
            <option value="confirmed">Confirmed</option>
            <option value="checked_in">Checked In</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      {actionMsg && (
        <div role="alert" className="rounded-md border border-[var(--danger)] bg-[var(--danger-tint)] p-3 text-sm text-[var(--danger)]">
          {actionMsg}
        </div>
      )}

      {loading ? (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <p className="text-sm font-medium">Loading bookings ledger...</p>
        </div>
      ) : error ? (
        <div role="alert" className="rounded-lg border border-[var(--danger)] bg-[var(--danger-tint)] p-6">
          <p className="font-semibold text-[var(--danger)]">{error}</p>
          <button
            type="button"
            onClick={() => void loadBookings()}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold"
          >
            <RefreshIcon className="h-4 w-4" />
            Retry
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <h2 className="font-display text-lg font-semibold">No bookings match your search</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Reset the filters or issue a booking from Now Showing.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setStatusFilter("all");
            }}
            className="mt-4 inline-flex min-h-[44px] items-center rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-text)]"
          >
            Reset Search
          </button>
        </div>
      ) : (
        <div tabIndex={0} role="region" aria-label="Bookings ledger" className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Customer</th>
                <th>Film &amp; Screening</th>
                <th>Seats</th>
                <th>Total</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((b) => (
                <tr key={b.id}>
                  <th scope="row" data-label="Code" className="font-mono-code font-semibold text-[var(--accent)]">
                    {b.bookingCode}
                  </th>
                  <td data-label="Customer">
                    <div className="font-medium text-[var(--text)]">{b.customerName}</div>
                    <div className="text-xs text-[var(--text-muted)]">{b.customerEmail}</div>
                  </td>
                  <td data-label="Film & Screening">
                    <div className="font-medium text-[var(--text)]">{b.movieTitle}</div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {b.hallName} | {formatShowtimeDate(b.startsAt)} {formatShowtimeTime(b.startsAt)}
                    </div>
                  </td>
                  <td data-label="Seats" className="font-mono-code">
                    {b.seatsSummary}
                  </td>
                  <td data-label="Total" className="font-mono-code font-medium">
                    {formatCurrency(b.totalCents)}
                  </td>
                  <td data-label="Status">
                    <span
                      className={`inline-flex rounded border px-2 py-0.5 font-mono-code text-xs font-semibold uppercase ${
                        b.status === "checked_in"
                          ? "border-[var(--success)] bg-[var(--success-tint)] text-[var(--success)]"
                          : b.status === "cancelled"
                          ? "border-[var(--danger)] bg-[var(--danger-tint)] text-[var(--danger)]"
                          : "border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent)]"
                      }`}
                    >
                      {b.status.replace("_", " ")}
                    </span>
                  </td>
                  <td data-label="Actions">
                    <div className="flex flex-wrap justify-end gap-2 sm:justify-start">
                      <button
                        type="button"
                        onClick={() => setSelectedTicket(b)}
                        className="min-h-[44px] rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-xs font-semibold text-[var(--text)] hover:border-[var(--border-strong)]"
                      >
                        View Stub
                      </button>
                      {b.status === "confirmed" && (
                        <button
                          type="button"
                          disabled={busyId === b.id}
                          onClick={() => void updateBookingStatus(b.id, "checked_in")}
                          className="min-h-[44px] rounded bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)]"
                        >
                          Check In
                        </button>
                      )}
                      {b.status !== "cancelled" && (
                        <button
                          type="button"
                          disabled={!canCancel || busyId === b.id}
                          title={canCancel ? "Cancel booking and release seats" : "Manager or Admin required"}
                          onClick={() => setConfirmCancel(b)}
                          className="min-h-[44px] rounded border border-[var(--danger)] px-3 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-tint)] disabled:opacity-45"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <TicketStubModal
        booking={selectedTicket}
        open={selectedTicket !== null}
        onClose={() => setSelectedTicket(null)}
      />

      <ModalDialog
        open={confirmCancel !== null}
        onClose={() => setConfirmCancel(null)}
        title="Cancel Booking & Release Seats?"
        titleId="cancel-booking-title"
      >
        {confirmCancel && (
          <div className="space-y-4 text-sm">
            <p className="text-[var(--text-muted)]">
              Cancelling <span className="font-mono-code font-semibold text-[var(--text)]">{confirmCancel.bookingCode}</span> for{" "}
              <span className="font-semibold text-[var(--text)]">{confirmCancel.customerName}</span> will immediately release seats{" "}
              <span className="font-mono-code font-semibold text-[var(--accent)]">{confirmCancel.seatsSummary}</span> back to the auditorium map.
            </p>
            <div className="flex flex-wrap justify-end gap-3">
              <button
                type="button"
                autoFocus
                onClick={() => setConfirmCancel(null)}
                className="min-h-[44px] rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-4 font-medium text-[var(--text)]"
              >
                Keep Booking
              </button>
              <button
                type="button"
                disabled={busyId === confirmCancel.id}
                onClick={() => void updateBookingStatus(confirmCancel.id, "cancelled")}
                className="min-h-[44px] rounded-md bg-[var(--danger)] px-4 font-semibold text-[#0D0F12]"
              >
                {busyId === confirmCancel.id ? "Cancelling..." : "Confirm Cancel"}
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
