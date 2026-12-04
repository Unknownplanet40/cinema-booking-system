"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import { MoviePosterCard, type PosterTone } from "@/components/MoviePosterCard";
import { PlayIcon, RefreshIcon } from "@/components/icons";
import { formatShowtimeDate } from "@/lib/seats";

type MovieItem = {
  id: number;
  title: string;
  genre: string;
  language: string;
  durationMin: number;
  rating: "G" | "PG" | "PG-13" | "R";
  director: string;
  synopsis: string;
  posterTone: PosterTone;
  posterUrl?: string | null;
  backdropUrl?: string | null;
  trailerKey?: string | null;
  status: "now_showing" | "coming_soon" | "archived";
  releaseDate: string;
};

type ShowtimeItem = {
  id: number;
  movieId: number;
  startsAt: string;
  status: string;
  hallScreenType: string;
  cinemaId: number;
  cinemaName: string;
  cityId: number;
  cityName: string;
  availableSeats: number;
};

type CityItem = { id: number; name: string };
type CinemaItem = { id: number; cityId: number; name: string; address: string };
type CategoryTab = "all" | "showing" | "now_showing" | "tba";

function getTodayKey(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export default function StorefrontHomePage() {
  const [movies, setMovies] = useState<MovieItem[]>([]);
  const [showtimes, setShowtimes] = useState<ShowtimeItem[]>([]);
  const [cities, setCities] = useState<CityItem[]>([]);
  const [cinemas, setCinemas] = useState<CinemaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [heroIndex, setHeroIndex] = useState(0);
  const [trailerMovie, setTrailerMovie] = useState<MovieItem | null>(null);

  const [category, setCategory] = useState<CategoryTab>("all");
  const [selectedCityId, setSelectedCityId] = useState<string>("all");
  const [selectedCinemaId, setSelectedCinemaId] = useState<string>("all");
  const [selectedGenre, setSelectedGenre] = useState("all");
  const [search, setSearch] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [mRes, sRes, lRes] = await Promise.all([
        fetch("/api/movies", { cache: "no-store" }),
        fetch("/api/showtimes", { cache: "no-store" }),
        fetch("/api/locations", { cache: "no-store" }),
      ]);
      if (!mRes.ok || !sRes.ok || !lRes.ok) {
        throw new Error("Could not load cinema listings.");
      }
      const [mData, sData, lData] = await Promise.all([mRes.json(), sRes.json(), lRes.json()]);
      setMovies(mData.movies ?? []);
      setShowtimes(sData.showtimes ?? []);
      setCities(lData.cities ?? []);
      setCinemas(lData.cinemas ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load listings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const todayKey = useMemo(() => getTodayKey(), []);
  const activeMovies = useMemo(
    () => movies.filter((m) => m.status !== "archived"),
    [movies]
  );

  const heroMovies = useMemo(
    () => activeMovies.filter((m) => m.status === "now_showing").slice(0, 4),
    [activeMovies]
  );
  const activeHero = heroMovies[heroIndex % Math.max(1, heroMovies.length)] ?? activeMovies[0] ?? null;

  const visibleCinemas = useMemo(() => {
    if (selectedCityId === "all") return cinemas;
    return cinemas.filter((c) => String(c.cityId) === selectedCityId);
  }, [cinemas, selectedCityId]);

  const genres = useMemo(
    () => ["all", ...Array.from(new Set(activeMovies.map((m) => m.genre)))],
    [activeMovies]
  );

  const categoryCounts = useMemo(() => {
    const showingTodayIds = new Set(
      showtimes
        .filter((s) => s.status === "scheduled" && s.startsAt.slice(0, 10) === todayKey)
        .map((s) => s.movieId)
    );
    return {
      all: activeMovies.length,
      showing: activeMovies.filter((m) => m.status === "now_showing" && showingTodayIds.has(m.id)).length,
      now_showing: activeMovies.filter((m) => m.status === "now_showing").length,
      tba: activeMovies.filter((m) => m.status === "coming_soon").length,
    };
  }, [activeMovies, showtimes, todayKey]);

  const filteredMovies = useMemo(() => {
    const q = search.trim().toLowerCase();
    const showingTodayIds = new Set(
      showtimes
        .filter((s) => s.status === "scheduled" && s.startsAt.slice(0, 10) === todayKey)
        .map((s) => s.movieId)
    );

    return activeMovies.filter((m) => {
      if (category === "showing" && !(m.status === "now_showing" && showingTodayIds.has(m.id))) {
        return false;
      }
      if (category === "now_showing" && m.status !== "now_showing") return false;
      if (category === "tba" && m.status !== "coming_soon") return false;
      if (selectedGenre !== "all" && m.genre !== selectedGenre) return false;
      if (
        q &&
        !m.title.toLowerCase().includes(q) &&
        !m.director.toLowerCase().includes(q) &&
        !m.language.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (selectedCityId !== "all" || selectedCinemaId !== "all") {
        const hasMatchingShow = showtimes.some((s) => {
          if (s.movieId !== m.id || s.status !== "scheduled") return false;
          if (selectedCityId !== "all" && String(s.cityId) !== selectedCityId) return false;
          if (selectedCinemaId !== "all" && String(s.cinemaId) !== selectedCinemaId) return false;
          return true;
        });
        if (!hasMatchingShow) return false;
      }
      return true;
    });
  }, [activeMovies, showtimes, category, selectedGenre, search, selectedCityId, selectedCinemaId, todayKey]);

  const categoryTabs: { id: CategoryTab; label: string; count: number }[] = [
    { id: "all", label: "All Movies", count: categoryCounts.all },
    { id: "showing", label: "Showing Today", count: categoryCounts.showing },
    { id: "now_showing", label: "Now Showing", count: categoryCounts.now_showing },
    { id: "tba", label: "Coming Soon / TBA", count: categoryCounts.tba },
  ];

  return (
    <div className="view-enter pb-12">
      {/* Full-Bleed Hero Showcase */}
      {activeHero && (
        <section
          aria-label="Featured film"
          className="relative overflow-hidden border-b border-[var(--border)] bg-[#090b10] text-[#f4f6fa]"
        >
          {activeHero.backdropUrl && (
            <img
              src={activeHero.backdropUrl}
              alt=""
              width={1280}
              height={720}
              fetchPriority="high"
              className="absolute inset-0 h-full w-full object-cover opacity-45"
            />
          )}
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(90deg, rgba(9,11,16,0.95) 0%, rgba(9,11,16,0.75) 55%, rgba(9,11,16,0.35) 100%)",
            }}
            aria-hidden="true"
          />

          <div className="relative mx-auto flex max-w-7xl flex-col justify-end px-4 py-12 sm:px-6 md:min-h-[420px] md:py-16">
            <div className="max-w-2xl">
              <div className="flex flex-wrap items-center gap-2 font-mono-code text-xs uppercase tracking-wider text-[#f59e0b]">
                <span>{activeHero.status === "coming_soon" ? "Advance Notice" : "Now Booking"}</span>
                <span>|</span>
                <span>{activeHero.rating}</span>
                <span>|</span>
                <span>{activeHero.durationMin} min</span>
                <span>|</span>
                <span>{activeHero.genre}</span>
              </div>

              <h1 className="font-display mt-3 text-3xl font-bold tracking-tight sm:text-5xl">
                {activeHero.title}
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#d1d5db] sm:text-base">
                {activeHero.synopsis}
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  href={`/movies/${activeHero.id}`}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-[var(--primary)] px-6 text-sm font-semibold text-white hover:bg-[var(--primary-hover)]"
                >
                  Book Tickets
                </Link>
                {activeHero.trailerKey && (
                  <button
                    type="button"
                    onClick={() => setTrailerMovie(activeHero)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[#39445b] bg-[#11151e]/85 px-5 text-sm font-semibold text-white hover:border-[#f59e0b]"
                  >
                    <PlayIcon className="h-4 w-4 text-[#f59e0b]" />
                    Watch Trailer
                  </button>
                )}
              </div>
            </div>

            {heroMovies.length > 1 && (
              <div className="mt-8 flex flex-wrap gap-2">
                {heroMovies.map((hm, idx) => (
                  <button
                    key={hm.id}
                    type="button"
                    onClick={() => setHeroIndex(idx)}
                    aria-pressed={hm.id === activeHero.id}
                    className={`min-h-[44px] rounded-md border px-3 text-xs font-semibold transition-colors ${
                      hm.id === activeHero.id
                        ? "border-[#f59e0b] bg-[#f59e0b] text-[#090b10]"
                        : "border-[#39445b] bg-[#11151e]/80 text-[#d1d5db] hover:border-white"
                    }`}
                  >
                    0{idx + 1} {hm.title}
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Main Catalog & Filters */}
      <div className="mx-auto mt-8 max-w-7xl space-y-6 px-4 sm:px-6">
        {/* Category Pills Above */}
        <nav aria-label="Movie categories" className="flex flex-wrap gap-2">
          {categoryTabs.map((tab) => {
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(tab.id)}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors ${
                  active
                    ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-text)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--border-strong)]"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono-code rounded-full px-2 py-0.5 text-xs ${
                    active
                      ? "bg-white/20 text-white"
                      : "bg-[var(--surface-elevated)] text-[var(--text-muted)]"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </nav>

        {/* City, Branch, Search & Genre Row */}
        <section aria-label="Filter movies by location and genre" className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="city-select" className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]">
                City
              </label>
              <select
                id="city-select"
                autoComplete="off"
                suppressHydrationWarning
                value={selectedCityId}
                onChange={(e) => {
                  setSelectedCityId(e.target.value);
                  setSelectedCinemaId("all");
                }}
                className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm text-[var(--text)]"
              >
                <option value="all">All Cities</option>
                {cities.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="cinema-select" className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]">
                Cinema Branch
              </label>
              <select
                id="cinema-select"
                autoComplete="off"
                suppressHydrationWarning
                value={selectedCinemaId}
                onChange={(e) => setSelectedCinemaId(e.target.value)}
                className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm text-[var(--text)]"
              >
                <option value="all">All Cinema Branches</option>
                {visibleCinemas.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="home-search" className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]">
                Search Title, Director, Language
              </label>
              <input
                id="home-search"
                type="search"
                autoComplete="off"
                suppressHydrationWarning
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Avengers: Doomsday..."
                className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm text-[var(--text)]"
              />
            </div>
          </div>

          <div className="mt-4 border-t border-[var(--border)] pt-3.5">
            <span className="mb-2 block text-xs font-medium text-[var(--text-muted)]">
              Genre
            </span>
            <div className="flex flex-wrap gap-2">
              {genres.map((genre) => {
                const active = selectedGenre === genre;
                return (
                  <button
                    key={genre}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedGenre(genre)}
                    className={`min-h-[44px] rounded-md border px-3.5 text-xs font-semibold transition-colors ${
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
        </section>

        {/* Listings States */}
        {loading ? (
          <div role="status" className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <p className="text-sm font-medium text-[var(--text-muted)]">
              Loading current movies and cinema schedules...
            </p>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="space-y-3 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] p-4">
                  <div className="aspect-[2/3] w-full rounded-md bg-[var(--surface)]" />
                  <div className="h-5 w-3/4 rounded bg-[var(--surface)]" />
                  <div className="h-4 w-1/2 rounded bg-[var(--surface)]" />
                </div>
              ))}
            </div>
          </div>
        ) : error ? (
          <div role="alert" className="rounded-xl border border-[var(--danger)] bg-[var(--danger-tint)] p-6">
            <p className="font-semibold text-[var(--danger)]">{error}</p>
            <button
              type="button"
              onClick={() => void loadData()}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold"
            >
              <RefreshIcon className="h-4 w-4" />
              Retry
            </button>
          </div>
        ) : filteredMovies.length === 0 ? (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
            <h2 className="font-display text-lg font-semibold">No films match these filters</h2>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Try switching city, branch, or genre to see available screenings.
            </p>
            <button
              type="button"
              onClick={() => {
                setCategory("all");
                setSelectedCityId("all");
                setSelectedCinemaId("all");
                setSelectedGenre("all");
                setSearch("");
              }}
              className="mt-4 inline-flex min-h-[44px] items-center rounded-md bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-text)]"
            >
              Reset All Filters
            </button>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredMovies.map((movie) => {
              const movieShows = showtimes.filter(
                (s) => s.movieId === movie.id && s.status === "scheduled"
              );
              const formats = Array.from(new Set(movieShows.map((s) => s.hallScreenType)));
              const todayIso = new Date().toISOString().slice(0, 10);
              const isFutureRelease =
                /^\d{4}-\d{2}-\d{2}$/.test(movie.releaseDate) &&
                movie.releaseDate > todayIso;
              const isTba = movie.status === "coming_soon" || isFutureRelease;

              return (
                <Link
                  key={movie.id}
                  href={`/movies/${movie.id}`}
                  className="group flex flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] transition-colors hover:border-[var(--primary)]"
                >
                  <div className="p-4 pb-0">
                    <MoviePosterCard
                      title={movie.title}
                      rating={movie.rating}
                      durationMin={movie.durationMin}
                      tone={movie.posterTone}
                      posterUrl={movie.posterUrl}
                    />
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-2 py-0.5 font-semibold">
                          {movie.genre} | {movie.language}
                        </span>
                        <span
                          className={`rounded border px-2 py-0.5 font-mono-code text-[11px] font-semibold uppercase ${
                            isTba
                              ? "border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent)]"
                              : "border-[var(--success)] bg-[var(--success-tint)] text-[var(--success)]"
                          }`}
                        >
                          {isTba ? "TBA" : "Now Showing"}
                        </span>
                      </div>

                      <h2 className="font-display mt-2.5 text-lg font-bold group-hover:text-[var(--primary)]">
                        {movie.title}
                      </h2>
                      <p className="mt-1 font-mono-code text-xs text-[var(--text-muted)]">
                        {movie.rating} | {movie.durationMin} min | {movie.director}
                      </p>
                      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[var(--text-muted)]">
                        {movie.synopsis}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-[var(--border)] pt-3 text-xs">
                      <span className="truncate text-[var(--text-muted)]">
                        {formats.length > 0
                          ? formats.join(", ")
                          : `Opens ${formatShowtimeDate(`${movie.releaseDate}T12:00:00`)}`}
                      </span>
                      <span className="shrink-0 font-semibold text-[var(--primary)]">
                        {movieShows.length === 0 || movie.status === "archived"
                          ? "Details"
                          : isTba
                          ? "Book Advance"
                          : "Book Ticket"}
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      <ModalDialog
        open={trailerMovie !== null}
        onClose={() => setTrailerMovie(null)}
        title={trailerMovie ? `${trailerMovie.title} Trailer` : "Trailer"}
        titleId="home-trailer-title"
      >
        {trailerMovie?.trailerKey && (
          <div className="aspect-video w-full overflow-hidden rounded-lg bg-black">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${trailerMovie.trailerKey}?autoplay=1`}
              title={`${trailerMovie.title} trailer`}
              allow="autoplay; encrypted-media"
              allowFullScreen
              className="h-full w-full"
            />
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
