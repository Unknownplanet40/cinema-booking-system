"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { ModalDialog } from "@/components/ModalDialog";
import { TicketStubModal, type TicketModalBooking } from "@/components/TicketStubModal";
import { RefreshIcon } from "@/components/icons";
import { formatCurrency, formatShowtimeDate, formatShowtimeTime } from "@/lib/seats";

export default function MyTicketsPage() {
  const { user, loading: authLoading } = useAuth();
  const [tickets, setTickets] = useState<TicketModalBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTicket, setSelectedTicket] = useState<TicketModalBooking | null>(null);
  const [cancelTarget, setCancelTarget] = useState<TicketModalBooking | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/bookings", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to load tickets.");
      setTickets(data.bookings ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load tickets.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && user) void loadTickets();
    else if (!authLoading && !user) setLoading(false);
  }, [authLoading, user, loadTickets]);

  async function confirmCancelBooking(booking: TicketModalBooking) {
    setCancelling(true);
    try {
      const res = await fetch(`/api/bookings/${booking.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "cancelled" }),
      });
      if (res.ok) {
        setCancelTarget(null);
        await loadTickets();
      }
    } finally {
      setCancelling(false);
    }
  }

  if (authLoading || loading) {
    return (
      <div role="status" className="mx-auto max-w-5xl p-8 text-center">
        <p className="text-sm text-[var(--text-muted)]">Loading your tickets...</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div>
          <p className="font-mono-code text-xs uppercase tracking-wider text-[var(--accent)]">
            {user?.email}
          </p>
          <h1 className="font-display mt-1 text-3xl font-bold">My Tickets</h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Open printable digital stubs or cancel confirmed bookings (100% refund &gt;2h before show, 50% within 2h).
          </p>
        </div>

        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center rounded-md bg-[var(--primary)] px-4 text-sm font-semibold text-white"
        >
          Browse Movies
        </Link>
      </div>

      {error ? (
        <div role="alert" className="rounded-xl border border-[var(--danger)] bg-[var(--danger-tint)] p-6">
          <p className="font-semibold text-[var(--danger)]">{error}</p>
          <button
            type="button"
            onClick={() => void loadTickets()}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold"
          >
            <RefreshIcon className="h-4 w-4" />
            Retry
          </button>
        </div>
      ) : tickets.length === 0 ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <h2 className="font-display text-lg font-semibold">No tickets booked yet</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Pick a film, preview seats in 3D, and confirm your booking to see your tickets here.
          </p>
          <Link
            href="/"
            className="mt-4 inline-flex min-h-[44px] items-center rounded-md bg-[var(--primary)] px-4 text-sm font-semibold text-white"
          >
            Explore Movies
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {tickets.map((t) => (
            <article
              key={t.id}
              className="flex flex-col justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-code text-sm font-bold text-[var(--accent)]">
                    {t.bookingCode}
                  </span>
                  <span
                    className={`rounded border px-2 py-0.5 font-mono-code text-xs font-semibold uppercase ${
                      t.status === "checked_in"
                        ? "border-[var(--success)] bg-[var(--success-tint)] text-[var(--success)]"
                        : t.status === "cancelled"
                        ? "border-[var(--danger)] bg-[var(--danger-tint)] text-[var(--danger)]"
                        : "border-[var(--primary)] bg-[var(--primary-tint)] text-[var(--text)]"
                    }`}
                  >
                    {t.status.replace("_", " ")}
                  </span>
                </div>

                <h2 className="font-display mt-2 text-lg font-bold">{t.movieTitle}</h2>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  {t.cinemaName} | {t.hallName} ({t.hallScreenType})
                </p>
                <p className="font-mono-code mt-1 text-xs text-[var(--text-muted)]">
                  {formatShowtimeDate(t.startsAt)} at {formatShowtimeTime(t.startsAt)}
                </p>
                <p className="font-mono-code mt-3 text-sm">
                  Seats: <span className="font-bold text-[var(--accent)]">{t.seatsSummary}</span> |{" "}
                  {formatCurrency(t.totalCents)}
                </p>
                {t.status === "cancelled" && (t.refundedCents ?? 0) > 0 && (
                  <p className="mt-1 text-xs font-medium text-[var(--success)]">
                    Refunded: {formatCurrency(t.refundedCents ?? 0)}
                  </p>
                )}
              </div>

              <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-[var(--border)] pt-3">
                <button
                  type="button"
                  onClick={() => setSelectedTicket(t)}
                  className="min-h-[44px] rounded-md border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-3.5 text-xs font-semibold"
                >
                  Open Digital Stub
                </button>
                {t.status === "confirmed" && (
                  <button
                    type="button"
                    onClick={() => setCancelTarget(t)}
                    className="min-h-[44px] rounded-md border border-[var(--danger)] px-3.5 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-tint)]"
                  >
                    Cancel &amp; Refund
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <TicketStubModal
        booking={selectedTicket}
        open={selectedTicket !== null}
        onClose={() => setSelectedTicket(null)}
      />

      <ModalDialog
        open={cancelTarget !== null}
        onClose={() => setCancelTarget(null)}
        title="Cancel Booking & Request Refund?"
        titleId="my-cancel-title"
      >
        {cancelTarget && (
          <div className="space-y-4 text-sm">
            <p className="text-[var(--text-muted)]">
              Cancelling <span className="font-mono-code font-semibold text-[var(--text)]">{cancelTarget.bookingCode}</span> releases seats{" "}
              <span className="font-mono-code font-semibold text-[var(--accent)]">{cancelTarget.seatsSummary}</span> immediately and processes a refund per the 2-hour policy.
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                autoFocus
                onClick={() => setCancelTarget(null)}
                className="min-h-[44px] rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-4 font-medium"
              >
                Keep Ticket
              </button>
              <button
                type="button"
                disabled={cancelling}
                onClick={() => void confirmCancelBooking(cancelTarget)}
                className="min-h-[44px] rounded-md bg-[var(--danger)] px-4 font-semibold text-[#090B10]"
              >
                {cancelling ? "Cancelling..." : "Confirm Cancel"}
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
