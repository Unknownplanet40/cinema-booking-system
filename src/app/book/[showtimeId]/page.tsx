"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRole } from "@/components/RoleProvider";
import { TicketStubModal, type TicketModalBooking } from "@/components/TicketStubModal";
import { CheckIcon, RefreshIcon, SeatIcon } from "@/components/icons";
import {
  formatCurrency,
  formatSeatCode,
  formatShowtimeDate,
  formatShowtimeTime,
  getRowLetters,
  parseVipRows,
} from "@/lib/seats";

type ShowtimeDetail = {
  id: number;
  startsAt: string;
  basePriceCents: number;
  vipPriceCents: number;
  status: "scheduled" | "cancelled" | "completed";
  movieTitle: string;
  movieGenre: string;
  movieDurationMin: number;
  movieRating: string;
  movieDirector: string;
  movieSynopsis: string;
  hallName: string;
  hallScreenType: string;
  hallRowsCount: number;
  hallColsCount: number;
  hallVipRows: string;
  totalSeats: number;
  bookedSeats: number;
  availableSeats: number;
};

export default function SeatBookingPage() {
  const params = useParams<{ showtimeId: string }>();
  const showtimeId = params.showtimeId;
  const { role, roleFetch } = useRole();

  const [showtime, setShowtime] = useState<ShowtimeDetail | null>(null);
  const [occupiedSet, setOccupiedSet] = useState<Set<string>>(new Set());
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [issuedBooking, setIssuedBooking] = useState<TicketModalBooking | null>(null);
  const [ticketModalOpen, setTicketModalOpen] = useState(false);

  const loadShowtime = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/showtimes/${showtimeId}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Showtime could not be loaded.");
      }
      setShowtime(data.showtime);
      const nextOccupied = new Set<string>(data.occupiedSeats ?? []);
      setOccupiedSet(nextOccupied);
      setSelectedSeats((prev) => prev.filter((code) => !nextOccupied.has(code)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load seat map.");
    } finally {
      setLoading(false);
    }
  }, [showtimeId]);

  useEffect(() => {
    void loadShowtime();
  }, [loadShowtime]);

  const rowLetters = useMemo(
    () => (showtime ? getRowLetters(showtime.hallRowsCount) : []),
    [showtime]
  );

  const vipRowSet = useMemo(
    () => (showtime ? parseVipRows(showtime.hallVipRows) : new Set<string>()),
    [showtime]
  );

  const seatSummary = useMemo(() => {
    if (!showtime) return { items: [], totalCents: 0 };
    const items = [...selectedSeats].sort().map((code) => {
      const row = code[0];
      const isVip = vipRowSet.has(row);
      const priceCents = isVip ? showtime.vipPriceCents : showtime.basePriceCents;
      return { code, tier: isVip ? "VIP" : "Standard", priceCents };
    });
    const totalCents = items.reduce((sum, item) => sum + item.priceCents, 0);
    return { items, totalCents };
  }, [selectedSeats, showtime, vipRowSet]);

  function toggleSeat(code: string) {
    if (occupiedSet.has(code)) return;
    setFormError(null);
    setSelectedSeats((prev) =>
      prev.includes(code) ? prev.filter((s) => s !== code) : [...prev, code]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!showtime) return;
    setFormError(null);

    if (selectedSeats.length === 0) {
      setFormError("Select at least one available seat from the auditorium map.");
      return;
    }
    if (customerName.trim().length < 2) {
      setFormError("Enter the customer name (at least 2 characters).");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail.trim())) {
      setFormError("Enter a valid email address for the ticket receipt.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await roleFetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          showtimeId: showtime.id,
          customerName: customerName.trim(),
          customerEmail: customerEmail.trim(),
          seatCodes: selectedSeats,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error ?? "Booking failed.");
        if (res.status === 409) {
          await loadShowtime();
        }
        return;
      }

      setIssuedBooking(data.booking);
      setTicketModalOpen(true);
      setSelectedSeats([]);
      setCustomerName("");
      setCustomerEmail("");
      await loadShowtime();
    } catch {
      setFormError("Network error while issuing tickets.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
        <p className="text-sm font-medium">Loading auditorium seat map...</p>
      </div>
    );
  }

  if (error || !showtime) {
    return (
      <div role="alert" className="rounded-lg border border-[var(--danger)] bg-[var(--danger-tint)] p-6">
        <p className="font-semibold text-[var(--danger)]">{error ?? "Showtime not found."}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void loadShowtime()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold"
          >
            <RefreshIcon className="h-4 w-4" />
            Retry
          </button>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-text)]"
          >
            Back to Box Office
          </Link>
        </div>
      </div>
    );
  }

  const midCol = Math.floor(showtime.hallColsCount / 2);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center text-sm font-medium text-[var(--accent)] hover:underline"
          >
            &larr; Back to Now Showing
          </Link>
          <h1 className="font-display mt-1 text-2xl font-bold sm:text-3xl">
            {showtime.movieTitle}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {showtime.hallName} ({showtime.hallScreenType}) | {formatShowtimeDate(showtime.startsAt)} at{" "}
            {formatShowtimeTime(showtime.startsAt)} | {showtime.availableSeats} of {showtime.totalSeats} seats open
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadShowtime()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--text)] hover:bg-[var(--surface-elevated)]"
        >
          <RefreshIcon className="h-4 w-4" />
          Refresh Seats
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        {/* Auditorium Seat Map */}
        <section
          aria-label="Auditorium seat map"
          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6"
        >
          {/* Legend with distinct shapes + color (never color alone) */}
          <div className="mb-6 flex flex-wrap items-center gap-4 border-b border-[var(--border)] pb-4 text-xs">
            <span className="inline-flex items-center gap-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded border border-[var(--border-strong)] bg-[var(--surface-elevated)] font-mono-code text-[10px]">
                A1
              </span>
              Standard ({formatCurrency(showtime.basePriceCents)})
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded border-2 border-[var(--accent)] bg-[var(--surface-elevated)] font-mono-code text-[10px] font-semibold">
                V
              </span>
              VIP Row ({formatCurrency(showtime.vipPriceCents)})
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded bg-[var(--accent)] font-mono-code text-[10px] font-bold text-[var(--accent-text)]">
                <CheckIcon className="h-3.5 w-3.5" />
              </span>
              Selected
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded border border-dashed border-[var(--border)] bg-[var(--bg)] font-mono-code text-[10px] text-[var(--text-muted)]">
                X
              </span>
              Occupied
            </span>
          </div>

          {/* Screen indicator */}
          <div className="mx-auto mb-6 max-w-md text-center">
            <div className="h-2 w-full rounded-t-full bg-[var(--accent)] opacity-85" />
            <p className="font-mono-code mt-1.5 text-xs uppercase tracking-widest text-[var(--text-muted)]">
              Screen ({showtime.hallScreenType})
            </p>
          </div>

          {/* Scrollable seat grid for narrow viewports */}
          <div className="overflow-x-auto pb-2">
            <div className="mx-auto inline-flex min-w-full flex-col items-center gap-2.5">
              {rowLetters.map((rowLetter, rowIndex) => {
                const isVip = vipRowSet.has(rowLetter);
                return (
                  <div
                    key={rowLetter}
                    style={{ "--row-index": rowIndex } as React.CSSProperties}
                    className="seat-row-reveal flex items-center gap-2"
                  >
                    <span className="font-mono-code w-6 text-center text-xs font-semibold text-[var(--text-muted)]">
                      {rowLetter}
                    </span>

                    <div className="flex items-center gap-1.5">
                      {Array.from({ length: showtime.hallColsCount }, (_, idx) => {
                        const col = idx + 1;
                        const seatCode = formatSeatCode(rowLetter, col);
                        const isOccupied = occupiedSet.has(seatCode);
                        const isSelected = selectedSeats.includes(seatCode);
                        const priceCents = isVip
                          ? showtime.vipPriceCents
                          : showtime.basePriceCents;
                        const statusText = isOccupied
                          ? "occupied"
                          : isSelected
                          ? "selected"
                          : "available";

                        return (
                          <div key={seatCode} className="flex items-center">
                            {idx === midCol && (
                              <span className="w-4 sm:w-6" aria-hidden="true" />
                            )}
                            <button
                              type="button"
                              disabled={isOccupied || showtime.status !== "scheduled"}
                              aria-pressed={isSelected}
                              aria-label={`Seat ${seatCode}, ${isVip ? "VIP" : "Standard"}, ${formatCurrency(priceCents)}, ${statusText}`}
                              onClick={() => toggleSeat(seatCode)}
                              className={`font-mono-code inline-flex h-11 w-11 items-center justify-center rounded text-xs font-semibold transition-colors ${
                                isOccupied
                                  ? "border border-dashed border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)] opacity-55"
                                  : isSelected
                                  ? "border-2 border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-text)]"
                                  : isVip
                                  ? "border-2 border-[var(--accent)] bg-[var(--surface-elevated)] text-[var(--text)] hover:bg-[var(--accent-tint)]"
                                  : "border border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[var(--text)] hover:border-[var(--accent)] hover:bg-[var(--accent-tint)]"
                              }`}
                            >
                              {isOccupied ? "X" : isSelected ? <CheckIcon className="h-4 w-4" /> : seatCode}
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    <span className="font-mono-code w-6 text-center text-xs font-semibold text-[var(--text-muted)]">
                      {rowLetter}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Booking Checkout Panel */}
        <aside className="h-fit rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex items-center gap-2 border-b border-[var(--border)] pb-3">
            <SeatIcon className="h-5 w-5 text-[var(--accent)]" />
            <h2 className="font-display text-lg font-bold">Ticket Summary</h2>
          </div>

          <div className="mt-4 space-y-3">
            {seatSummary.items.length === 0 ? (
              <p className="rounded border border-dashed border-[var(--border)] bg-[var(--surface-elevated)] p-3 text-sm text-[var(--text-muted)]">
                Select seats on the auditorium map to build an order.
              </p>
            ) : (
              <ul className="space-y-2 text-sm">
                {seatSummary.items.map((item) => (
                  <li
                    key={item.code}
                    className="flex items-center justify-between rounded bg-[var(--surface-elevated)] px-3 py-2"
                  >
                    <span className="font-mono-code font-semibold">
                      {item.code}{" "}
                      <span className="font-sans text-xs font-normal text-[var(--text-muted)]">
                        ({item.tier})
                      </span>
                    </span>
                    <span className="font-mono-code font-medium">
                      {formatCurrency(item.priceCents)}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex items-center justify-between border-t border-[var(--border)] pt-3">
              <span className="text-sm font-medium text-[var(--text-muted)]">
                Total ({seatSummary.items.length} ticket{seatSummary.items.length === 1 ? "" : "s"})
              </span>
              <span className="font-mono-code text-xl font-bold text-[var(--accent)]">
                {formatCurrency(seatSummary.totalCents)}
              </span>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
            <div>
              <label
                htmlFor="customer-name"
                className="mb-1 block text-xs font-medium text-[var(--text-muted)]"
              >
                Customer Name
              </label>
              <input
                id="customer-name"
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Customer Name"
                className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm text-[var(--text)]"
              />
            </div>

            <div>
              <label
                htmlFor="customer-email"
                className="mb-1 block text-xs font-medium text-[var(--text-muted)]"
              >
                Receipt Email
              </label>
              <input
                id="customer-email"
                type="email"
                required
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="customer@example.com"
                className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm text-[var(--text)]"
              />
            </div>

            {formError && (
              <div
                role="alert"
                className="rounded border border-[var(--danger)] bg-[var(--danger-tint)] p-3 text-xs font-medium text-[var(--danger)]"
              >
                {formError}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || showtime.status !== "scheduled"}
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-text)] transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              {submitting ? "Issuing Tickets..." : "Issue Tickets"}
            </button>

            <p className="text-xs text-[var(--text-muted)]">
              Issuing as <span className="font-mono-code uppercase">{role}</span>. Double-booked seats are blocked by SQLite unique constraints.
            </p>
          </form>
        </aside>
      </div>

      <TicketStubModal
        booking={issuedBooking}
        open={ticketModalOpen}
        onClose={() => setTicketModalOpen(false)}
      />
    </div>
  );
}
