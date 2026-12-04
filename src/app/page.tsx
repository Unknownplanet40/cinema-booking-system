"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatedCounter } from "@/components/AnimatedCounter";
import { MoviePosterCard, type PosterTone } from "@/components/MoviePosterCard";
import { RefreshIcon } from "@/components/icons";
import { formatCurrency, formatShowtimeDate, formatShowtimeTime } from "@/lib/seats";

type MovieItem = {
  id: number;
  title: string;
  genre: string;
  durationMin: number;
  rating: "G" | "PG" | "PG-13" | "R";
  director: string;
  synopsis: string;
  posterTone: PosterTone;
  status: "now_showing" | "coming_soon" | "archived";
  releaseDate: string;
};

type ShowtimeItem = {
  id: number;
  movieId: number;
  hallId: number;
  startsAt: string;
  basePriceCents: number;
  vipPriceCents: number;
  status: "scheduled" | "cancelled" | "completed";
  hallName: string;
  hallScreenType: string;
  totalSeats: number;
  bookedSeats: number;
  availableSeats: number;
};

type OverviewMetrics = {
  scheduledShowtimesCount: number;
  openSeatsCount: number;
  activeBookingsCount: number;
};

function getDateKey(iso: string): string {
  return iso.slice(0, 10);
}

export default function BoxOfficePage() {
  const [movies, setMovies] = useState<MovieItem[]>([]);
  const [showtimes, setShowtimes] = useState<ShowtimeItem[]>([]);
  const [metrics, setMetrics] = useState<OverviewMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [selectedGenre, setSelectedGenre] = useState("all");
  const [selectedDate, setSelectedDate] = useState("all");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [mRes, sRes, oRes] = await Promise.all([
        fetch("/api/movies", { cache: "no-store" }),
        fetch("/api/showtimes", { cache: "no-store" }),
        fetch("/api/overview", { cache: "no-store" }),
      ]);
      if (!mRes.ok || !sRes.ok || !oRes.ok) {
        throw new Error("Could not load box-office schedule.");
      }
      const mData = await mRes.json();
      const sData = await sRes.json();
      const oData = await oRes.json();
      setMovies(mData.movies ?? []);
      setShowtimes(sData.showtimes ?? []);
      setMetrics(oData.metrics ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load box office.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const genres = useMemo(() => {
    const active = movies.filter((m) => m.status !== "archived").map((m) => m.genre);
    return ["all", ...Array.from(new Set(active))];
  }, [movies]);

  const availableDates = useMemo(() => {
    const keys = showtimes
      .filter((s) => s.status === "scheduled")
      .map((s) => getDateKey(s.startsAt));
    return ["all", ...Array.from(new Set(keys)).sort()];
  }, [showtimes]);

  const filteredMovies = useMemo(() => {
    const query = search.trim().toLowerCase();
    return movies.filter((m) => {
      if (m.status === "archived") return false;
      if (selectedGenre !== "all" && m.genre !== selectedGenre) return false;
      if (
        query &&
        !m.title.toLowerCase().includes(query) &&
        !m.director.toLowerCase().includes(query) &&
        !m.genre.toLowerCase().includes(query)
      ) {
        return false;
      }
      if (selectedDate !== "all") {
        const hasMatchShowtime = showtimes.some(
          (s) =>
            s.movieId === m.id &&
            s.status === "scheduled" &&
            getDateKey(s.startsAt) === selectedDate
        );
        if (!hasMatchShowtime) return false;
      }
      return true;
    });
  }, [movies, showtimes, search, selectedGenre, selectedDate]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-5">
        <div>
          <p className="font-mono-code text-xs uppercase tracking-wider text-[var(--accent)]">
            Box Office Desk
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            Now Showing &amp; Showtimes
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Pick a screening time to inspect live seat availability and issue tickets.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <div className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5">
            <p className="text-xs text-[var(--text-muted)]">Scheduled Shows</p>
            <p className="font-mono-code text-lg font-semibold text-[var(--text)]">
              <AnimatedCounter value={metrics?.scheduledShowtimesCount ?? 0} />
            </p>
          </div>
          <div className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5">
            <p className="text-xs text-[var(--text-muted)]">Open Seats</p>
            <p className="font-mono-code text-lg font-semibold text-[var(--accent)]">
              <AnimatedCounter value={metrics?.openSeatsCount ?? 0} />
            </p>
          </div>
          <div className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5">
            <p className="text-xs text-[var(--text-muted)]">Active Bookings</p>
            <p className="font-mono-code text-lg font-semibold text-[var(--text)]">
              <AnimatedCounter value={metrics?.activeBookingsCount ?? 0} />
            </p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <section aria-label="Filter films and showtimes" className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <label htmlFor="film-search" className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]">
              Search Title or Director
            </label>
            <input
              id="film-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Midnight Signal..."
              className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm text-[var(--text)]"
            />
          </div>

          <div>
            <label htmlFor="date-filter" className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]">
              Screening Date
            </label>
            <select
              id="date-filter"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm text-[var(--text)]"
            >
              {availableDates.map((d) => (
                <option key={d} value={d}>
                  {d === "all" ? "All Upcoming Dates" : formatShowtimeDate(`${d}T12:00:00`)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]">
              Genre
            </span>
            <div className="flex flex-wrap gap-2">
              {genres.map((genre) => {
                const active = selectedGenre === genre;
                return (
                  <button
                    key={genre}
                    type="button"
                    onClick={() => setSelectedGenre(genre)}
                    aria-pressed={active}
                    className={`min-h-[44px] rounded-md border px-3 text-xs font-semibold transition-colors ${
                      active
                        ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-text)]"
                        : "border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    {genre === "all" ? "All Genres" : genre}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* States */}
      {loading ? (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <p className="text-sm font-medium text-[var(--text)]">Loading screenings from SQLite...</p>
        </div>
      ) : error ? (
        <div role="alert" className="rounded-lg border border-[var(--danger)] bg-[var(--danger-tint)] p-6">
          <p className="font-semibold text-[var(--danger)]">{error}</p>
          <p className="mt-1 text-sm text-[var(--text)]">
            Check the server database connection and retry.
          </p>
          <button
            type="button"
            onClick={() => void loadData()}
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--text)]"
          >
            <RefreshIcon className="h-4 w-4" />
            Retry
          </button>
        </div>
      ) : filteredMovies.length === 0 ? (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <h2 className="font-display text-lg font-semibold">No screenings match your filter</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            No scheduled titles match the current search, date, or genre selection.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setSelectedGenre("all");
              setSelectedDate("all");
            }}
            className="mt-4 inline-flex min-h-[44px] items-center rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-text)]"
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {filteredMovies.map((movie) => {
            const movieShowtimes = showtimes.filter((s) => {
              if (s.movieId !== movie.id || s.status !== "scheduled") return false;
              if (selectedDate !== "all" && getDateKey(s.startsAt) !== selectedDate) return false;
              return true;
            });

            return (
              <article
                key={movie.id}
                className="grid gap-5 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 sm:grid-cols-[150px_1fr] sm:p-5"
              >
                <div className="mx-auto w-[140px] sm:mx-0 sm:w-full">
                  <MoviePosterCard
                    title={movie.title}
                    rating={movie.rating}
                    durationMin={movie.durationMin}
                    tone={movie.posterTone}
                  />
                </div>

                <div className="flex min-w-0 flex-col justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                      <span className="rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-2 py-0.5 font-semibold text-[var(--text)]">
                        {movie.genre}
                      </span>
                      <span className="font-mono-code">{movie.rating}</span>
                      <span>{movie.durationMin} min</span>
                      <span>Directed by {movie.director}</span>
                      {movie.status === "coming_soon" && (
                        <span className="rounded border border-[var(--accent)] bg-[var(--accent-tint)] px-2 py-0.5 font-semibold text-[var(--accent)]">
                          Coming Soon
                        </span>
                      )}
                    </div>

                    <h2 className="font-display mt-2 text-xl font-bold text-[var(--text)]">
                      {movie.title}
                    </h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
                      {movie.synopsis}
                    </p>
                  </div>

                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Select Screening
                    </p>
                    {movieShowtimes.length === 0 ? (
                      <p className="text-sm text-[var(--text-muted)]">
                        No scheduled showtimes yet. Managers can add times in Showtimes.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-2.5">
                        {movieShowtimes.map((show) => {
                          const soldOut = show.availableSeats === 0;
                          return (
                            <Link
                              key={show.id}
                              href={`/book/${show.id}`}
                              aria-disabled={soldOut}
                              className={`group flex min-h-[44px] flex-col justify-center rounded-md border px-3.5 py-2 text-left transition-colors ${
                                soldOut
                                  ? "border-[var(--border)] bg-[var(--surface-elevated)] opacity-60"
                                  : "border-[var(--border-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent)] hover:bg-[var(--accent-tint)]"
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <span className="font-mono-code text-sm font-semibold text-[var(--text)]">
                                  {formatShowtimeTime(show.startsAt)}
                                </span>
                                <span className="text-xs text-[var(--text-muted)]">
                                  {formatShowtimeDate(show.startsAt)}
                                </span>
                              </div>
                              <div className="mt-0.5 flex items-center gap-2 text-xs text-[var(--text-muted)]">
                                <span>{show.hallScreenType}</span>
                                <span className="font-mono-code text-[var(--accent)]">
                                  {formatCurrency(show.basePriceCents)}
                                </span>
                                <span className="font-mono-code">
                                  {soldOut ? "Sold Out" : `${show.availableSeats} open`}
                                </span>
                              </div>
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
