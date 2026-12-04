"use client";

import { useState } from "react";
import { formatCurrency, formatShowtimeDate, formatShowtimeTime, generateBarcodeBars } from "@/lib/seats";
import { ModalDialog } from "./ModalDialog";
import { CheckIcon, PrinterIcon } from "./icons";

export type TicketModalBooking = {
  id: number;
  bookingCode: string;
  customerName: string;
  customerEmail: string;
  seatsSummary: string;
  seatCount: number;
  totalCents: number;
  status: "confirmed" | "checked_in" | "cancelled";
  startsAt: string;
  movieTitle: string;
  movieRating: string;
  movieDurationMin: number;
  hallName: string;
  hallScreenType: string;
};

export function TicketStubModal({
  booking,
  open,
  onClose,
}: {
  booking: TicketModalBooking | null;
  open: boolean;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  if (!booking) return null;

  const bars = generateBarcodeBars(booking.bookingCode);

  async function copyCode() {
    if (!booking) return;
    try {
      await navigator.clipboard.writeText(booking.bookingCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Digital Cinema Ticket"
      titleId="ticket-stub-modal-title"
    >
      <div className="ticket-stub-issue rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
              {booking.hallName} ({booking.hallScreenType})
            </p>
            <h2 className="font-display mt-1 text-xl font-bold text-[var(--text)]">
              {booking.movieTitle}
            </h2>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              {formatShowtimeDate(booking.startsAt)} at {formatShowtimeTime(booking.startsAt)} ({booking.movieRating}, {booking.movieDurationMin} min)
            </p>
          </div>
          <span
            className={`ticket-stamp inline-flex items-center gap-1 rounded border px-2.5 py-1 font-mono-code text-xs font-semibold uppercase ${
              booking.status === "cancelled"
                ? "border-[var(--danger)] bg-[var(--danger-tint)] text-[var(--danger)]"
                : "border-[var(--success)] bg-[var(--success-tint)] text-[var(--success)]"
            }`}
          >
            <CheckIcon className="h-3.5 w-3.5" />
            {booking.status.replace("_", " ")}
          </span>
        </div>

        <div className="ticket-divider" />

        <dl className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <dt className="text-xs text-[var(--text-muted)]">Guest</dt>
            <dd className="mt-0.5 font-medium text-[var(--text)]">{booking.customerName}</dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--text-muted)]">Seats ({booking.seatCount})</dt>
            <dd className="font-mono-code mt-0.5 font-semibold text-[var(--accent)]">
              {booking.seatsSummary}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--text-muted)]">Booking Code</dt>
            <dd className="font-mono-code mt-0.5 font-semibold text-[var(--text)]">
              {booking.bookingCode}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--text-muted)]">Total Paid</dt>
            <dd className="font-mono-code mt-0.5 font-semibold text-[var(--text)]">
              {formatCurrency(booking.totalCents)}
            </dd>
          </div>
        </dl>

        <div className="mt-5 flex flex-col items-center rounded border border-[var(--border)] bg-[var(--surface)] p-3">
          <div className="flex h-12 items-end gap-[2px]" aria-hidden="true">
            {bars.map((width, idx) => (
              <span
                key={idx}
                className="block bg-[var(--text)]"
                style={{
                  width: `${width}px`,
                  height: idx % 3 === 0 ? "44px" : "36px",
                }}
              />
            ))}
          </div>
          <span className="font-mono-code mt-2 text-xs tracking-widest text-[var(--text-muted)]">
            {booking.bookingCode}
          </span>
        </div>

        <div className="no-print mt-5 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={copyCode}
            className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-medium text-[var(--text)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)]"
          >
            {copied ? "Copied Code" : "Copy Booking Code"}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)]"
          >
            <PrinterIcon className="h-4 w-4" />
            Print Stub
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
