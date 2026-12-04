"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { RoleGuard } from "@/components/RoleGuard";
import { TicketStubModal, type TicketModalBooking } from "@/components/TicketStubModal";
import { RefreshIcon } from "@/components/icons";
import { formatCurrency, formatShowtimeDate, formatShowtimeTime } from "@/lib/seats";

export default function StaffFrontDeskPage() {
  return (
    <RoleGuard minRole="cashier">
      <StaffDeskContent />
    </RoleGuard>
  );
}

function StaffDeskContent() {
  const { user } = useAuth();
  const canCancel = user?.role === "manager" || user?.role === "admin";
  const [bookings, setBookings] = useState<TicketModalBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [selectedTicket, setSelectedTicket] = useState<TicketModalBooking | null>(null);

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
    if (!q) return bookings;
    return bookings.filter(
      (b) =>
        b.bookingCode.toLowerCase().includes(q) ||
        b.customerName.toLowerCase().includes(q) ||
        b.movieTitle.toLowerCase().includes(q)
    );
  }, [bookings, search]);

  async function updateStatus(id: number, status: "checked_in" | "cancelled") {
    const res = await fetch(`/api/bookings/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) await loadBookings();
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div>
          <p className="font-mono-code text-xs uppercase tracking-wider text-[var(--accent)]">
            Front Desk Portal
          </p>
          <h1 className="font-display mt-1 text-3xl font-bold">Bookings &amp; Check-In</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Verify booking codes, admit guests at the auditorium door, and manage counter reservations.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadBookings()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold"
        >
          <RefreshIcon className="h-4 w-4" />
          Refresh
        </button>
      </div>

      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <label htmlFor="staff-search" className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]">
          Search Booking Code, Customer Name, or Film
        </label>
        <input
          id="staff-search"
          type="search"
          autoComplete="off"
          suppressHydrationWarning
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="CV-48219A or Elena Navarro..."
          className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
        />
      </div>

      {loading ? (
        <div role="status" className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <p className="text-sm text-[var(--text-muted)]">Loading bookings ledger...</p>
        </div>
      ) : error ? (
        <div role="alert" className="rounded-xl border border-[var(--danger)] bg-[var(--danger-tint)] p-6">
          <p className="font-semibold text-[var(--danger)]">{error}</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <p className="text-sm text-[var(--text-muted)]">No bookings match your search.</p>
        </div>
      ) : (
        <div tabIndex={0} role="region" aria-label="Front desk bookings table" className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Customer</th>
                <th>Film &amp; Branch</th>
                <th>Seats</th>
                <th>Total</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((b) => (
                <tr key={b.id}>
                  <th scope="row" data-label="Code" className="font-mono-code font-bold text-[var(--accent)]">
                    {b.bookingCode}
                  </th>
                  <td data-label="Customer">
                    <div className="font-medium">{b.customerName}</div>
                    <div className="text-xs text-[var(--text-muted)]">{b.customerEmail}</div>
                  </td>
                  <td data-label="Film & Branch">
                    <div className="font-medium">{b.movieTitle}</div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {b.cinemaName} | {formatShowtimeDate(b.startsAt)} {formatShowtimeTime(b.startsAt)}
                    </div>
                  </td>
                  <td data-label="Seats" className="font-mono-code">{b.seatsSummary}</td>
                  <td data-label="Total" className="font-mono-code font-semibold">
                    {formatCurrency(b.totalCents)}
                  </td>
                  <td data-label="Status">
                    <span
                      className={`inline-flex rounded border px-2 py-0.5 font-mono-code text-xs font-semibold uppercase ${
                        b.status === "checked_in"
                          ? "border-[var(--success)] bg-[var(--success-tint)] text-[var(--success)]"
                          : b.status === "cancelled"
                          ? "border-[var(--danger)] bg-[var(--danger-tint)] text-[var(--danger)]"
                          : "border-[var(--primary)] bg-[var(--primary-tint)] text-[var(--text)]"
                      }`}
                    >
                      {b.status.replace("_", " ")}
                    </span>
                  </td>
                  <td data-label="Actions">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedTicket(b)}
                        className="min-h-[44px] rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-xs font-semibold"
                      >
                        Stub
                      </button>
                      {b.status === "confirmed" && (
                        <button
                          type="button"
                          onClick={() => void updateStatus(b.id, "checked_in")}
                          className="min-h-[44px] rounded bg-[var(--primary)] px-3 text-xs font-semibold text-white"
                        >
                          Check In
                        </button>
                      )}
                      {canCancel && b.status === "confirmed" && (
                        <button
                          type="button"
                          onClick={() => void updateStatus(b.id, "cancelled")}
                          className="min-h-[44px] rounded border border-[var(--danger)] px-3 text-xs font-semibold text-[var(--danger)]"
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
    </div>
  );
}
