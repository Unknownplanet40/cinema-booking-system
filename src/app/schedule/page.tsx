"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import { useRole } from "@/components/RoleProvider";
import { RefreshIcon } from "@/components/icons";
import { formatCurrency, formatShowtimeDate, formatShowtimeTime } from "@/lib/seats";

type ShowtimeRow = {
  id: number;
  movieId: number;
  hallId: number;
  startsAt: string;
  basePriceCents: number;
  vipPriceCents: number;
  status: "scheduled" | "cancelled" | "completed";
  movieTitle: string;
  movieDurationMin: number;
  hallName: string;
  hallScreenType: string;
  totalSeats: number;
  bookedSeats: number;
};

type MovieOpt = { id: number; title: string; durationMin: number; status: string };
type HallOpt = { id: number; name: string; screenType: string };

function defaultLocalDatetime(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(18, 0, 0, 0);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}T18:00`;
}

export default function SchedulePage() {
  const { role, setRole, roleFetch } = useRole();
  const canManage = role === "manager" || role === "admin";

  const [showtimes, setShowtimes] = useState<ShowtimeRow[]>([]);
  const [movies, setMovies] = useState<MovieOpt[]>([]);
  const [halls, setHalls] = useState<HallOpt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [movieId, setMovieId] = useState("");
  const [hallId, setHallId] = useState("");
  const [startsAt, setStartsAt] = useState(defaultLocalDatetime);
  const [basePriceDollars, setBasePriceDollars] = useState("14.00");
  const [vipPriceDollars, setVipPriceDollars] = useState("20.00");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sRes, mRes, hRes] = await Promise.all([
        fetch("/api/showtimes", { cache: "no-store" }),
        fetch("/api/movies", { cache: "no-store" }),
        fetch("/api/halls", { cache: "no-store" }),
      ]);
      if (!sRes.ok || !mRes.ok || !hRes.ok) {
        throw new Error("Failed to load showtimes schedule.");
      }
      const sData = await sRes.json();
      const mData = await mRes.json();
      const hData = await hRes.json();
      setShowtimes(sData.showtimes ?? []);
      const mList = mData.movies ?? [];
      const hList = hData.halls ?? [];
      setMovies(mList);
      setHalls(hList);
      if (!movieId && mList[0]) setMovieId(String(mList[0].id));
      if (!hallId && hList[0]) setHallId(String(hList[0].id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load schedule.");
    } finally {
      setLoading(false);
    }
  }, [hallId, movieId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const baseCents = Math.round(Number(basePriceDollars) * 100);
    const vipCents = Math.round(Number(vipPriceDollars) * 100);
    if (!Number.isFinite(baseCents) || baseCents < 100 || !Number.isFinite(vipCents) || vipCents < 100) {
      setFormError("Enter valid ticket prices of at least $1.00.");
      return;
    }

    setSaving(true);
    try {
      const isoValue = startsAt.length === 16 ? `${startsAt}:00` : startsAt;
      const res = await roleFetch("/api/showtimes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          movieId: Number(movieId),
          hallId: Number(hallId),
          startsAt: isoValue,
          basePriceCents: baseCents,
          vipPriceCents: vipCents,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error ?? "Could not schedule showtime.");
        return;
      }
      setAddOpen(false);
      await loadAll();
    } catch {
      setFormError("Network error while saving showtime.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(row: ShowtimeRow, nextStatus: "scheduled" | "cancelled") {
    const res = await roleFetch(`/api/showtimes/${row.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      await loadAll();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div>
          <p className="font-mono-code text-xs uppercase tracking-wider text-[var(--accent)]">
            Scheduling Desk
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold sm:text-3xl">
            Showtimes Schedule
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Manage screening times across halls with automatic 15-minute overlap protection.
          </p>
        </div>

        <button
          type="button"
          disabled={!canManage}
          onClick={() => {
            setFormError(null);
            setAddOpen(true);
          }}
          className="inline-flex min-h-[44px] items-center rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-hover)] disabled:opacity-45"
        >
          Add Showtime
        </button>
      </div>

      {!canManage && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--accent)] bg-[var(--accent-tint)] p-4 text-sm">
          <p>
            Viewing as <span className="font-mono-code font-semibold uppercase">{role}</span>. Editing showtimes requires Manager or Admin permissions.
          </p>
          <button
            type="button"
            onClick={() => setRole("manager")}
            className="min-h-[44px] rounded-md bg-[var(--accent)] px-3.5 text-xs font-semibold text-[var(--accent-text)]"
          >
            Switch to Manager
          </button>
        </div>
      )}

      {loading ? (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <p className="text-sm font-medium">Loading showtimes...</p>
        </div>
      ) : error ? (
        <div role="alert" className="rounded-lg border border-[var(--danger)] bg-[var(--danger-tint)] p-6">
          <p className="font-semibold text-[var(--danger)]">{error}</p>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold"
          >
            <RefreshIcon className="h-4 w-4" />
            Retry
          </button>
        </div>
      ) : showtimes.length === 0 ? (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <h2 className="font-display text-lg font-semibold">No showtimes scheduled</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Add a screening slot to make tickets available at the box office.
          </p>
        </div>
      ) : (
        <div tabIndex={0} role="region" aria-label="Showtimes schedule table" className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Film</th>
                <th>Hall</th>
                <th>Starts At</th>
                <th>Pricing</th>
                <th>Occupancy</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {showtimes.map((s) => {
                const pct = s.totalSeats > 0 ? Math.round((s.bookedSeats / s.totalSeats) * 100) : 0;
                return (
                  <tr key={s.id}>
                    <th scope="row" data-label="Film">
                      <div className="font-medium text-[var(--text)]">{s.movieTitle}</div>
                      <div className="text-xs text-[var(--text-muted)]">{s.movieDurationMin} min</div>
                    </th>
                    <td data-label="Hall">
                      <div>{s.hallName}</div>
                      <div className="text-xs text-[var(--text-muted)]">{s.hallScreenType}</div>
                    </td>
                    <td data-label="Starts At" className="font-mono-code">
                      <div>{formatShowtimeDate(s.startsAt)}</div>
                      <div className="text-xs text-[var(--text-muted)]">{formatShowtimeTime(s.startsAt)}</div>
                    </td>
                    <td data-label="Pricing" className="font-mono-code">
                      <div>Std {formatCurrency(s.basePriceCents)}</div>
                      <div className="text-xs text-[var(--accent)]">VIP {formatCurrency(s.vipPriceCents)}</div>
                    </td>
                    <td data-label="Occupancy">
                      <div className="min-w-[110px]">
                        <div className="flex justify-between font-mono-code text-xs">
                          <span>{s.bookedSeats}/{s.totalSeats}</span>
                          <span>{pct}%</span>
                        </div>
                        <div className="mt-1 h-2 w-full overflow-hidden rounded-full border border-[var(--border)] bg-[var(--bg)]">
                          <div
                            className="h-full bg-[var(--accent)]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td data-label="Status">
                      <span
                        className={`inline-flex rounded border px-2 py-0.5 font-mono-code text-xs font-semibold uppercase ${
                          s.status === "cancelled"
                            ? "border-[var(--danger)] bg-[var(--danger-tint)] text-[var(--danger)]"
                            : "border-[var(--success)] bg-[var(--success-tint)] text-[var(--success)]"
                        }`}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td data-label="Actions">
                      <div className="flex flex-wrap justify-end gap-2 sm:justify-start">
                        <Link
                          href={`/book/${s.id}`}
                          className="inline-flex min-h-[44px] items-center rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-xs font-semibold text-[var(--text)]"
                        >
                          Seat Map
                        </Link>
                        {s.status === "scheduled" ? (
                          <button
                            type="button"
                            disabled={!canManage}
                            onClick={() => void toggleStatus(s, "cancelled")}
                            className="min-h-[44px] rounded border border-[var(--danger)] px-3 text-xs font-semibold text-[var(--danger)] disabled:opacity-45"
                          >
                            Cancel Show
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canManage}
                            onClick={() => void toggleStatus(s, "scheduled")}
                            className="min-h-[44px] rounded border border-[var(--border)] px-3 text-xs font-semibold text-[var(--text)] disabled:opacity-45"
                          >
                            Restore
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ModalDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Schedule New Showtime"
        titleId="add-showtime-title"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label htmlFor="st-movie" className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
              Movie
            </label>
            <select
              id="st-movie"
              value={movieId}
              onChange={(e) => setMovieId(e.target.value)}
              className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm text-[var(--text)]"
            >
              {movies.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title} ({m.durationMin}m)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="st-hall" className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
              Auditorium Hall
            </label>
            <select
              id="st-hall"
              value={hallId}
              onChange={(e) => setHallId(e.target.value)}
              className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm text-[var(--text)]"
            >
              {halls.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name} ({h.screenType})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="st-starts" className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
              Start Date &amp; Time
            </label>
            <input
              id="st-starts"
              type="datetime-local"
              required
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
              className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm text-[var(--text)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="st-base" className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                Standard Price ($)
              </label>
              <input
                id="st-base"
                type="number"
                step="0.50"
                min="1"
                required
                value={basePriceDollars}
                onChange={(e) => setBasePriceDollars(e.target.value)}
                className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm text-[var(--text)]"
              />
            </div>
            <div>
              <label htmlFor="st-vip" className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                VIP Price ($)
              </label>
              <input
                id="st-vip"
                type="number"
                step="0.50"
                min="1"
                required
                value={vipPriceDollars}
                onChange={(e) => setVipPriceDollars(e.target.value)}
                className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm text-[var(--text)]"
              />
            </div>
          </div>

          {formError && (
            <div role="alert" className="rounded border border-[var(--danger)] bg-[var(--danger-tint)] p-3 text-xs font-medium text-[var(--danger)]">
              {formError}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="min-h-[44px] rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-4 text-sm font-medium"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-text)]"
            >
              {saving ? "Scheduling..." : "Save Showtime"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
