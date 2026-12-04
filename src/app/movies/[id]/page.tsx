"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Auditorium3DView } from "@/components/Auditorium3DView";
import { useAuth } from "@/components/AuthProvider";
import { ModalDialog } from "@/components/ModalDialog";
import { MoviePosterCard, type PosterTone } from "@/components/MoviePosterCard";
import { TicketStubModal, type TicketModalBooking } from "@/components/TicketStubModal";
import { CheckIcon, Cube3DIcon, PlayIcon, RefreshIcon } from "@/components/icons";
import {
  formatCurrency,
  formatSeatCode,
  formatShowtimeDate,
  formatShowtimeTime,
  getRowLetters,
  parseVipRows,
} from "@/lib/seats";

type MovieDetail = {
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

type MovieShowtime = {
  id: number;
  movieId: number;
  hallId: number;
  startsAt: string;
  basePriceCents: number;
  vipPriceCents: number;
  hallName: string;
  hallScreenType: string;
  hallRowsCount: number;
  hallColsCount: number;
  hallVipRows: string;
  cinemaId: number;
  cinemaName: string;
  cinemaAddress: string;
  cityId: number;
  cityName: string;
  totalSeats: number;
  bookedSeats: number;
  availableSeats: number;
};

type SnackItem = {
  id: number;
  name: string;
  category: string;
  description: string;
  priceCents: number;
};

export default function MovieDetailBookingPage() {
  const params = useParams<{ id: string }>();
  const movieId = params.id;
  const { user } = useAuth();
  const wizardRef = useRef<HTMLElement | null>(null);

  const [movie, setMovie] = useState<MovieDetail | null>(null);
  const [showtimes, setShowtimes] = useState<MovieShowtime[]>([]);
  const [snacks, setSnacks] = useState<SnackItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [trailerOpen, setTrailerOpen] = useState(false);
  const [bookingActive, setBookingActive] = useState(false);

  // Step 1-3: Cinema -> Experience -> Time
  const [selectedCinemaId, setSelectedCinemaId] = useState<number | null>(null);
  const [selectedFormat, setSelectedFormat] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [selectedShowtimeId, setSelectedShowtimeId] = useState<number | null>(null);

  // Step 4: Seats + 3D View
  const [occupiedSet, setOccupiedSet] = useState<Set<string>>(new Set());
  const [seatsLoading, setSeatsLoading] = useState(false);
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [view3DOpen, setView3DOpen] = useState(false);
  const [preview3DSeat, setPreview3DSeat] = useState<string>("D5");

  // Step 5: Snacks, Coupon, Payment
  const [snackQty, setSnackQty] = useState<Record<number, number>>({});
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountCents: number } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<"card" | "ewallet" | "cash">("card");
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [issuedBooking, setIssuedBooking] = useState<TicketModalBooking | null>(null);
  const [stubOpen, setStubOpen] = useState(false);

  const loadMovie = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [mRes, snRes] = await Promise.all([
        fetch(`/api/movies/${movieId}`, { cache: "no-store" }),
        fetch("/api/snacks", { cache: "no-store" }),
      ]);
      const mData = await mRes.json();
      if (!mRes.ok) throw new Error(mData.error ?? "Movie could not be loaded.");
      const snData = snRes.ok ? await snRes.json() : { snacks: [] };
      setMovie(mData.movie);
      setShowtimes(mData.showtimes ?? []);
      setSnacks(snData.snacks ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load movie.");
    } finally {
      setLoading(false);
    }
  }, [movieId]);

  useEffect(() => {
    void loadMovie();
  }, [loadMovie]);

  const availableCinemas = useMemo(() => {
    const map = new Map<number, { id: number; name: string; cityName: string; address: string }>();
    for (const s of showtimes) {
      if (!map.has(s.cinemaId)) {
        map.set(s.cinemaId, {
          id: s.cinemaId,
          name: s.cinemaName,
          cityName: s.cityName,
          address: s.cinemaAddress,
        });
      }
    }
    return Array.from(map.values());
  }, [showtimes]);

  const cinemaShowtimes = useMemo(() => {
    if (!selectedCinemaId) return [];
    return showtimes.filter((s) => s.cinemaId === selectedCinemaId);
  }, [showtimes, selectedCinemaId]);

  const availableFormats = useMemo(() => {
    const map = new Map<string, { type: string; minPriceCents: number; count: number }>();
    for (const s of cinemaShowtimes) {
      const cur = map.get(s.hallScreenType);
      if (!cur) {
        map.set(s.hallScreenType, {
          type: s.hallScreenType,
          minPriceCents: s.basePriceCents,
          count: 1,
        });
      } else {
        cur.minPriceCents = Math.min(cur.minPriceCents, s.basePriceCents);
        cur.count += 1;
      }
    }
    return Array.from(map.values());
  }, [cinemaShowtimes]);

  const formatShowtimes = useMemo(() => {
    if (!selectedFormat) return [];
    return cinemaShowtimes.filter((s) => s.hallScreenType === selectedFormat);
  }, [cinemaShowtimes, selectedFormat]);

  const availableDays = useMemo(
    () => Array.from(new Set(formatShowtimes.map((s) => s.startsAt.slice(0, 10)))).sort(),
    [formatShowtimes]
  );

  const availableDaySet = useMemo(() => new Set(availableDays), [availableDays]);

  const [calendarMonth, setCalendarMonth] = useState<{ year: number; month: number }>(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  const calendarCells = useMemo(() => {
    const { year, month } = calendarMonth;
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: ({ day: number; iso: string } | null)[] = [];
    for (let i = 0; i < firstWeekday; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      const mm = String(month + 1).padStart(2, "0");
      const dd = String(day).padStart(2, "0");
      cells.push({ day, iso: `${year}-${mm}-${dd}` });
    }
    return cells;
  }, [calendarMonth]);

  const calendarMonthLabel = useMemo(
    () =>
      new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(
        new Date(calendarMonth.year, calendarMonth.month, 1)
      ),
    [calendarMonth]
  );

  const dayShowtimes = useMemo(() => {
    if (!selectedDay) return formatShowtimes;
    return formatShowtimes.filter((s) => s.startsAt.slice(0, 10) === selectedDay);
  }, [formatShowtimes, selectedDay]);

  const activeShowtime = useMemo(
    () => showtimes.find((s) => s.id === selectedShowtimeId) ?? null,
    [showtimes, selectedShowtimeId]
  );

  const loadShowtimeSeats = useCallback(async (stId: number) => {
    setSeatsLoading(true);
    setCheckoutError(null);
    try {
      const res = await fetch(`/api/showtimes/${stId}`, { cache: "no-store" });
      const data = await res.json();
      if (res.ok) {
        const nextOccupied = new Set<string>(data.occupiedSeats ?? []);
        setOccupiedSet(nextOccupied);
        setSelectedSeats((prev) => prev.filter((c) => !nextOccupied.has(c)));
      }
    } finally {
      setSeatsLoading(false);
    }
  }, []);

  function startBooking() {
    setBookingActive(true);
    if (!selectedCinemaId && availableCinemas[0]) {
      setSelectedCinemaId(availableCinemas[0].id);
    }
    setTimeout(() => {
      wizardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  }

  function handleSelectCinema(id: number) {
    setSelectedCinemaId(id);
    setSelectedFormat(null);
    setSelectedDay(null);
    setSelectedShowtimeId(null);
    setSelectedSeats([]);
  }

  function handleSelectFormat(fmt: string) {
    setSelectedFormat(fmt);
    const matchingDays = cinemaShowtimes
      .filter((s) => s.hallScreenType === fmt)
      .map((s) => s.startsAt.slice(0, 10))
      .sort();
    const firstDay = matchingDays[0] ?? null;
    setSelectedDay(firstDay);
    if (firstDay) {
      const [y, m] = firstDay.split("-").map(Number);
      if (Number.isFinite(y) && Number.isFinite(m)) {
        setCalendarMonth({ year: y, month: m - 1 });
      }
    }
    setSelectedShowtimeId(null);
    setSelectedSeats([]);
  }

  function shiftCalendarMonth(delta: number) {
    setCalendarMonth((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  }

  function handleSelectShowtime(st: MovieShowtime) {
    setSelectedShowtimeId(st.id);
    setSelectedSeats([]);
    setPreview3DSeat(
      formatSeatCode(
        String.fromCharCode(65 + Math.floor(st.hallRowsCount / 2)),
        Math.ceil(st.hallColsCount / 2)
      )
    );
    void loadShowtimeSeats(st.id);
  }

  function toggleSeat(code: string) {
    if (occupiedSet.has(code)) return;
    setCheckoutError(null);
    setPreview3DSeat(code);
    setSelectedSeats((prev) =>
      prev.includes(code) ? prev.filter((s) => s !== code) : [...prev, code]
    );
  }

  const rowLetters = useMemo(
    () => (activeShowtime ? getRowLetters(activeShowtime.hallRowsCount) : []),
    [activeShowtime]
  );
  const vipRowSet = useMemo(
    () => (activeShowtime ? parseVipRows(activeShowtime.hallVipRows) : new Set<string>()),
    [activeShowtime]
  );

  const ticketsSubtotalCents = useMemo(() => {
    if (!activeShowtime) return 0;
    return selectedSeats.reduce((sum, code) => {
      const isVip = vipRowSet.has(code[0]);
      return sum + (isVip ? activeShowtime.vipPriceCents : activeShowtime.basePriceCents);
    }, 0);
  }, [selectedSeats, activeShowtime, vipRowSet]);

  const snacksSubtotalCents = useMemo(() => {
    return snacks.reduce((sum, sn) => sum + sn.priceCents * (snackQty[sn.id] ?? 0), 0);
  }, [snacks, snackQty]);

  const subtotalCents = ticketsSubtotalCents + snacksSubtotalCents;
  const discountCents = appliedCoupon
    ? Math.min(subtotalCents, appliedCoupon.discountCents)
    : 0;
  const grandTotalCents = Math.max(0, subtotalCents - discountCents);

  async function handleApplyCoupon() {
    setCouponError(null);
    if (!couponInput.trim()) return;
    try {
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: couponInput.trim(), subtotalCents }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAppliedCoupon(null);
        setCouponError(data.error ?? "Invalid promo code.");
        return;
      }
      setAppliedCoupon({ code: data.code, discountCents: data.discountCents });
    } catch {
      setCouponError("Could not validate promo code.");
    }
  }

  async function handleCheckout() {
    if (!activeShowtime) return;
    setCheckoutError(null);
    if (selectedSeats.length === 0) {
      setCheckoutError("Select at least one seat before confirming.");
      return;
    }

    setSubmitting(true);
    try {
      const snackPayload = Object.entries(snackQty)
        .filter(([, qty]) => qty > 0)
        .map(([id, quantity]) => ({ snackId: Number(id), quantity }));

      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          showtimeId: activeShowtime.id,
          seatCodes: selectedSeats,
          snacks: snackPayload,
          couponCode: appliedCoupon?.code ?? "",
          paymentMethod,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCheckoutError(data.error ?? "Checkout failed.");
        if (res.status === 409) await loadShowtimeSeats(activeShowtime.id);
        return;
      }

      setIssuedBooking(data.booking);
      setStubOpen(true);
      setSelectedSeats([]);
      setSnackQty({});
      setAppliedCoupon(null);
      setCouponInput("");
      await loadShowtimeSeats(activeShowtime.id);
      await loadMovie();
    } catch {
      setCheckoutError("Network error while completing checkout.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div role="status" className="mx-auto max-w-6xl p-8 text-center">
        <p className="text-sm text-[var(--text-muted)]">Loading film details and showtimes...</p>
      </div>
    );
  }

  if (error || !movie) {
    return (
      <div role="alert" className="mx-auto my-8 max-w-xl rounded-xl border border-[var(--danger)] bg-[var(--danger-tint)] p-6">
        <p className="font-semibold text-[var(--danger)]">{error ?? "Movie not found."}</p>
        <div className="mt-4 flex gap-3">
          <button
            type="button"
            onClick={() => void loadMovie()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold"
          >
            <RefreshIcon className="h-4 w-4" />
            Retry
          </button>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center rounded-md bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-text)]"
          >
            Back to Movies
          </Link>
        </div>
      </div>
    );
  }

  const midCol = activeShowtime ? Math.floor(activeShowtime.hallColsCount / 2) : 0;
  const todayIso = new Date().toISOString().slice(0, 10);
  const isFutureRelease =
    /^\d{4}-\d{2}-\d{2}$/.test(movie.releaseDate) && movie.releaseDate > todayIso;
  const isAdvanceNotice = isFutureRelease || movie.status === "coming_soon";
  const isBookable = movie.status !== "archived" && showtimes.length > 0;

  return (
    <div className="view-enter pb-16">
      {/* Movie Detail Hero */}
      <section className="relative overflow-hidden border-b border-[var(--border)] bg-[#090b10] text-[#f4f6fa]">
        {movie.backdropUrl && (
          <img
            src={movie.backdropUrl}
            alt=""
            width={1280}
            height={720}
            fetchPriority="high"
            className="absolute inset-0 h-full w-full object-cover opacity-35"
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(9,11,16,0.7) 0%, rgba(9,11,16,0.96) 100%)",
          }}
          aria-hidden="true"
        />

        <div className="relative mx-auto max-w-7xl px-4 py-8 sm:px-6">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center text-xs font-semibold text-[#93c5fd] hover:underline"
          >
            &larr; All Movies
          </Link>

          <div className="mt-4 grid gap-6 md:grid-cols-[220px_1fr]">
            <div className="mx-auto w-[190px] md:mx-0 md:w-full">
              <MoviePosterCard
                title={movie.title}
                rating={movie.rating}
                durationMin={movie.durationMin}
                tone={movie.posterTone}
                posterUrl={movie.posterUrl}
              />
            </div>

            <div className="flex flex-col justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 font-mono-code text-xs uppercase text-[#f59e0b]">
                  <span>{movie.status === "coming_soon" ? "Coming Soon / TBA" : "Now Showing"}</span>
                  <span>|</span>
                  <span>{movie.genre}</span>
                  <span>|</span>
                  <span>{movie.language}</span>
                  <span>|</span>
                  <span>{movie.rating}</span>
                  <span>|</span>
                  <span>{movie.durationMin} min</span>
                </div>

                <h1 className="font-display mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
                  {movie.title}
                </h1>
                <p className="mt-2 text-sm text-[#a6b0c2]">
                  Directed by <span className="font-semibold text-white">{movie.director}</span> | Release:{" "}
                  <span className="font-mono-code">{movie.releaseDate}</span>
                </p>
                <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[#d1d5db]">
                  {movie.synopsis}
                </p>
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                {isBookable ? (
                  <button
                    type="button"
                    onClick={startBooking}
                    className="inline-flex min-h-[44px] items-center rounded-md bg-[var(--primary)] px-6 text-sm font-semibold text-white hover:bg-[var(--primary-hover)]"
                  >
                    {isAdvanceNotice ? "Book Advance Tickets" : "Book Tickets"}
                  </button>
                ) : (
                  <span className="inline-flex min-h-[44px] items-center rounded-md border border-[#f59e0b] bg-[#f59e0b]/15 px-4 text-sm font-semibold text-[#f59e0b]">
                    {movie.status === "archived"
                      ? "Archived"
                      : "Showtimes To Be Announced (TBA)"}
                  </span>
                )}
                {movie.trailerKey && (
                  <button
                    type="button"
                    onClick={() => setTrailerOpen(true)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[#39445b] bg-[#11151e]/85 px-5 text-sm font-semibold text-white hover:border-[#f59e0b]"
                  >
                    <PlayIcon className="h-4 w-4 text-[#f59e0b]" />
                    Watch Trailer
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Step-by-Step Booking Wizard */}
      {bookingActive && isBookable && (
        <section
          ref={wizardRef}
          aria-label="Booking wizard"
          className="mx-auto mt-8 max-w-7xl space-y-6 px-4 sm:px-6"
        >
          {/* Step 1: Cinema Branch */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <p className="font-mono-code text-xs font-semibold uppercase text-[var(--accent)]">
              Step 1: Choose Cinema Branch
            </p>
            <div className="mt-3 flex flex-wrap gap-3">
              {availableCinemas.map((cin) => {
                const active = selectedCinemaId === cin.id;
                return (
                  <button
                    key={cin.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectCinema(cin.id)}
                    className={`min-h-[44px] rounded-lg border px-4 py-2.5 text-left transition-colors ${
                      active
                        ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-text)]"
                        : "border-[var(--border-strong)] bg-[var(--surface-elevated)] hover:border-[var(--primary)]"
                    }`}
                  >
                    <div className="text-sm font-bold">{cin.name}</div>
                    <div className={`text-xs ${active ? "opacity-90" : "text-[var(--text-muted)]"}`}>
                      {cin.cityName} | {cin.address}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Experience Format */}
          {selectedCinemaId && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
              <p className="font-mono-code text-xs font-semibold uppercase text-[var(--accent)]">
                Step 2: Choose Auditorium Experience
              </p>
              <div className="mt-3 flex flex-wrap gap-3">
                {availableFormats.map((fmt) => {
                  const active = selectedFormat === fmt.type;
                  return (
                    <button
                      key={fmt.type}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleSelectFormat(fmt.type)}
                      className={`min-h-[44px] rounded-lg border px-4 py-2.5 text-left transition-colors ${
                        active
                          ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-text)]"
                          : "border-[var(--border-strong)] bg-[var(--surface-elevated)] hover:border-[var(--primary)]"
                      }`}
                    >
                      <div className="font-display text-sm font-bold">{fmt.type}</div>
                      <div className={`font-mono-code text-xs ${active ? "opacity-90" : "text-[var(--text-muted)]"}`}>
                        From {formatCurrency(fmt.minPriceCents)}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Step 3: Day & Session Time */}
          {selectedFormat && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
              <p className="font-mono-code text-xs font-semibold uppercase text-[var(--accent)]">
                Step 3: Choose Day &amp; Showtime ({selectedFormat})
              </p>

              {/* Monthly Calendar Date Picker (only scheduled dates selectable) */}
              <div className="mt-4 max-w-md rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] p-3.5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => shiftCalendarMonth(-1)}
                    aria-label="Previous month"
                    className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold hover:border-[var(--primary)]"
                  >
                    &larr;
                  </button>
                  <span className="font-display text-sm font-bold">
                    {calendarMonthLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => shiftCalendarMonth(1)}
                    aria-label="Next month"
                    className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold hover:border-[var(--primary)]"
                  >
                    &rarr;
                  </button>
                </div>

                <div className="mb-1.5 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-[var(--text-muted)]">
                  {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                    <span key={d}>{d}</span>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1">
                  {calendarCells.map((cell, idx) => {
                    if (!cell) {
                      return <span key={`empty-${idx}`} aria-hidden="true" />;
                    }
                    const isAvailable = availableDaySet.has(cell.iso);
                    const isActive = selectedDay === cell.iso;
                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        disabled={!isAvailable}
                        aria-label={`${cell.iso}${isAvailable ? " available" : " unavailable"}`}
                        aria-pressed={isActive}
                        onClick={() => setSelectedDay(cell.iso)}
                        className={`font-mono-code flex min-h-[38px] items-center justify-center rounded-md border text-xs font-semibold transition-colors ${
                          isActive
                            ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-text)]"
                            : isAvailable
                            ? "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--primary)]"
                            : "cursor-not-allowed border-transparent bg-transparent text-[var(--text-muted)] opacity-25"
                        }`}
                      >
                        {cell.day}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2.5 text-[11px] text-[var(--text-muted)]">
                  Highlighted dates have scheduled showtimes. Grayed-out dates have no screenings.
                </p>
              </div>

              <div className="mt-4 flex flex-wrap gap-3">
                {dayShowtimes.map((st) => {
                  const active = selectedShowtimeId === st.id;
                  const soldOut = st.availableSeats === 0;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      disabled={soldOut}
                      aria-pressed={active}
                      onClick={() => handleSelectShowtime(st)}
                      className={`min-h-[44px] rounded-lg border px-4 py-2.5 text-left transition-colors disabled:opacity-45 ${
                        active
                          ? "border-[var(--primary)] bg-[var(--primary-tint)]"
                          : "border-[var(--border-strong)] bg-[var(--surface-elevated)] hover:border-[var(--primary)]"
                      }`}
                    >
                      <div className="font-mono-code text-sm font-bold">
                        {formatShowtimeTime(st.startsAt)}
                      </div>
                      <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {st.hallName} |{" "}
                        <span className="font-mono-code text-[var(--accent)]">
                          {formatCurrency(st.basePriceCents)}
                        </span>{" "}
                        | {soldOut ? "Sold Out" : `${st.availableSeats} open`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Step 4 & 5: Seat Map + 3D View + Snacks + Checkout */}
          {activeShowtime && (
            <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
              {/* Left Column: Seat Map + Snack Bar */}
              <div className="min-w-0 space-y-6">
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
                    <div>
                      <p className="font-mono-code text-xs font-semibold uppercase text-[var(--accent)]">
                        Step 4: Select Seats
                      </p>
                      <h2 className="font-display text-lg font-bold">
                        {activeShowtime.hallName} ({activeShowtime.hallScreenType})
                      </h2>
                    </div>

                    <button
                      type="button"
                      onClick={() => setView3DOpen(true)}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[var(--primary)] bg-[var(--primary-tint)] px-4 text-xs font-semibold text-[var(--text)] hover:bg-[var(--primary)] hover:text-white"
                    >
                      <Cube3DIcon className="h-4 w-4" />
                      View {preview3DSeat} in 3D
                    </button>
                  </div>

                  <div className="my-4 flex flex-wrap items-center gap-4 text-xs">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded border border-[var(--border-strong)] bg-[var(--surface-elevated)] font-mono-code text-[10px]">
                        A1
                      </span>
                      Standard ({formatCurrency(activeShowtime.basePriceCents)})
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded border-2 border-[var(--accent)] bg-[var(--surface-elevated)] font-mono-code text-[10px] font-bold">
                        V
                      </span>
                      VIP ({formatCurrency(activeShowtime.vipPriceCents)})
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded bg-[var(--primary)] text-white">
                        <CheckIcon className="h-3.5 w-3.5" />
                      </span>
                      Selected
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded border border-dashed border-[var(--border)] bg-[var(--bg)] font-mono-code text-[10px] text-[var(--text-muted)]">
                        X
                      </span>
                      Taken
                    </span>
                  </div>

                  <div className="mx-auto mb-5 max-w-md text-center">
                    <div className="h-2 w-full rounded-t-full bg-[var(--primary)] opacity-85" />
                    <p className="font-mono-code mt-1.5 text-xs uppercase tracking-widest text-[var(--text-muted)]">
                      Screen
                    </p>
                  </div>

                  {seatsLoading ? (
                    <p className="py-6 text-center text-sm text-[var(--text-muted)]">
                      Loading auditorium seat availability...
                    </p>
                  ) : (
                    <div className="overflow-x-auto pb-2">
                      <div className="mx-auto inline-flex min-w-full flex-col items-center gap-2">
                        {rowLetters.map((rowLetter, rowIndex) => {
                          const isVip = vipRowSet.has(rowLetter);
                          return (
                            <div
                              key={rowLetter}
                              style={{ "--row-index": rowIndex } as React.CSSProperties}
                              className="seat-row-reveal flex items-center gap-2"
                            >
                              <span className="font-mono-code w-5 text-center text-xs font-semibold text-[var(--text-muted)]">
                                {rowLetter}
                              </span>
                              <div className="flex items-center gap-1.5">
                                {Array.from({ length: activeShowtime.hallColsCount }, (_, idx) => {
                                  const col = idx + 1;
                                  const seatCode = formatSeatCode(rowLetter, col);
                                  const isOccupied = occupiedSet.has(seatCode);
                                  const isSelected = selectedSeats.includes(seatCode);
                                  return (
                                    <div key={seatCode} className="flex items-center">
                                      {idx === midCol && <span className="w-4 sm:w-5" aria-hidden="true" />}
                                      <button
                                        type="button"
                                        disabled={isOccupied}
                                        aria-pressed={isSelected}
                                        aria-label={`Seat ${seatCode}, ${isVip ? "VIP" : "Standard"}`}
                                        onClick={() => toggleSeat(seatCode)}
                                        className={`font-mono-code inline-flex h-11 w-11 items-center justify-center rounded text-xs font-semibold transition-colors ${
                                          isOccupied
                                            ? "border border-dashed border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)] opacity-50"
                                            : isSelected
                                            ? "border-2 border-[var(--primary)] bg-[var(--primary)] text-white"
                                            : isVip
                                            ? "border-2 border-[var(--accent)] bg-[var(--surface-elevated)] hover:bg-[var(--accent-tint)]"
                                            : "border border-[var(--border-strong)] bg-[var(--surface-elevated)] hover:border-[var(--primary)]"
                                        }`}
                                      >
                                        {isOccupied ? "X" : isSelected ? <CheckIcon className="h-4 w-4" /> : seatCode}
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                              <span className="font-mono-code w-5 text-center text-xs font-semibold text-[var(--text-muted)]">
                                {rowLetter}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Step 5: Snack Bar Add-Ons */}
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
                  <p className="font-mono-code text-xs font-semibold uppercase text-[var(--accent)]">
                    Step 5: Add Snacks &amp; Drinks (Optional)
                  </p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {snacks.map((sn) => {
                      const qty = snackQty[sn.id] ?? 0;
                      return (
                        <div
                          key={sn.id}
                          className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] p-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold">{sn.name}</p>
                            <p className="text-xs text-[var(--text-muted)]">{sn.description}</p>
                            <p className="font-mono-code mt-1 text-xs font-semibold text-[var(--accent)]">
                              {formatCurrency(sn.priceCents)}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-label={`Remove ${sn.name}`}
                              disabled={qty === 0}
                              onClick={() =>
                                setSnackQty((prev) => ({
                                  ...prev,
                                  [sn.id]: Math.max(0, (prev[sn.id] ?? 0) - 1),
                                }))
                              }
                              className="inline-flex h-11 w-11 items-center justify-center rounded border border-[var(--border)] bg-[var(--surface)] font-bold disabled:opacity-40"
                            >
                              -
                            </button>
                            <span className="font-mono-code w-6 text-center text-sm font-semibold">
                              {qty}
                            </span>
                            <button
                              type="button"
                              aria-label={`Add ${sn.name}`}
                              onClick={() =>
                                setSnackQty((prev) => ({
                                  ...prev,
                                  [sn.id]: (prev[sn.id] ?? 0) + 1,
                                }))
                              }
                              className="inline-flex h-11 w-11 items-center justify-center rounded border border-[var(--border)] bg-[var(--surface)] font-bold hover:border-[var(--primary)]"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right Column: Order Summary, Coupon, Payment */}
              <aside
                id="order-summary-panel"
                className="h-fit rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5"
              >
                <h3 className="font-display text-lg font-bold border-b border-[var(--border)] pb-3">
                  Order Summary
                </h3>

                <div className="mt-4 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">
                      Seats ({selectedSeats.length > 0 ? selectedSeats.sort().join(", ") : "None"})
                    </span>
                    <span className="font-mono-code font-semibold">
                      {formatCurrency(ticketsSubtotalCents)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">Snack Bar</span>
                    <span className="font-mono-code font-semibold">
                      {formatCurrency(snacksSubtotalCents)}
                    </span>
                  </div>
                  {appliedCoupon && (
                    <div className="flex justify-between text-[var(--success)]">
                      <span>Promo ({appliedCoupon.code})</span>
                      <span className="font-mono-code">-{formatCurrency(discountCents)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-[var(--border)] pt-3 text-base font-bold">
                    <span>Total</span>
                    <span className="font-mono-code text-[var(--accent)]">
                      {formatCurrency(grandTotalCents)}
                    </span>
                  </div>
                </div>

                {/* Coupon */}
                <div className="mt-4 border-t border-[var(--border)] pt-4">
                  <label htmlFor="promo-code" className="mb-1 block text-xs font-medium text-[var(--text-muted)]">
                    Promo Coupon (try CINE20 or WELCOME100)
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="promo-code"
                      type="text"
                      autoComplete="off"
                      suppressHydrationWarning
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value)}
                      placeholder="CINE20"
                      className="min-h-[44px] flex-1 rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 font-mono-code text-sm uppercase"
                    />
                    <button
                      type="button"
                      onClick={() => void handleApplyCoupon()}
                      className="min-h-[44px] rounded-md border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-3 text-xs font-semibold"
                    >
                      Apply
                    </button>
                  </div>
                  {couponError && (
                    <p role="alert" className="mt-1.5 text-xs text-[var(--danger)]">
                      {couponError}
                    </p>
                  )}
                </div>

                {/* Payment Method */}
                <div className="mt-4 border-t border-[var(--border)] pt-4">
                  <span className="mb-2 block text-xs font-medium text-[var(--text-muted)]">
                    Payment Method
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: "card", label: "Card" },
                        { id: "ewallet", label: "E-Wallet" },
                        { id: "cash", label: "Counter Cash" },
                      ] as const
                    ).map((pm) => (
                      <button
                        key={pm.id}
                        type="button"
                        aria-pressed={paymentMethod === pm.id}
                        onClick={() => setPaymentMethod(pm.id)}
                        className={`min-h-[44px] rounded-md border px-2 text-xs font-semibold ${
                          paymentMethod === pm.id
                            ? "border-[var(--primary)] bg-[var(--primary-tint)] text-[var(--text)]"
                            : "border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text-muted)]"
                        }`}
                      >
                        {pm.label}
                      </button>
                    ))}
                  </div>
                </div>

                {checkoutError && (
                  <div role="alert" className="mt-4 rounded border border-[var(--danger)] bg-[var(--danger-tint)] p-3 text-xs text-[var(--danger)]">
                    {checkoutError}
                  </div>
                )}

                <div className="mt-5">
                  {user ? (
                    <button
                      type="button"
                      disabled={submitting || selectedSeats.length === 0}
                      onClick={() => void handleCheckout()}
                      className="inline-flex min-h-[44px] w-full items-center justify-center rounded-md bg-[var(--primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--primary-hover)] disabled:opacity-45"
                    >
                      {submitting
                        ? "Confirming Booking..."
                        : `Confirm & Pay ${formatCurrency(grandTotalCents)}`}
                    </button>
                  ) : (
                    <div className="space-y-2 rounded-lg border border-[var(--accent)] bg-[var(--accent-tint)] p-3 text-center">
                      <p className="text-xs font-medium">
                        Sign in or register to lock your seats and issue your digital ticket.
                      </p>
                      <Link
                        href={`/login?next=/movies/${movie.id}`}
                        className="inline-flex min-h-[44px] w-full items-center justify-center rounded-md bg-[var(--primary)] px-4 text-sm font-semibold text-white"
                      >
                        Sign In to Checkout
                      </Link>
                    </div>
                  )}
                </div>
              </aside>
            </div>
          )}
        </section>
      )}

      {/* 3D Auditorium View */}
      {activeShowtime && (
        <Auditorium3DView
          open={view3DOpen}
          onClose={() => setView3DOpen(false)}
          onConfirmSeats={() => {
            setView3DOpen(false);
            requestAnimationFrame(() => {
              document
                .getElementById("order-summary-panel")
                ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
            });
          }}
          orderTotalCents={grandTotalCents}
          movieTitle={movie.title}
          backdropUrl={movie.backdropUrl}
          trailerKey={movie.trailerKey}
          hallName={activeShowtime.hallName}
          screenType={activeShowtime.hallScreenType}
          rowsCount={activeShowtime.hallRowsCount}
          colsCount={activeShowtime.hallColsCount}
          vipRows={activeShowtime.hallVipRows}
          basePriceCents={activeShowtime.basePriceCents}
          vipPriceCents={activeShowtime.vipPriceCents}
          occupiedSeats={occupiedSet}
          selectedSeats={selectedSeats}
          initialSeatCode={preview3DSeat}
          onToggleSeat={toggleSeat}
        />
      )}

      {/* Trailer Dialog */}
      <ModalDialog
        open={trailerOpen}
        onClose={() => setTrailerOpen(false)}
        title={`${movie.title} Trailer`}
        titleId="movie-trailer-title"
      >
        {trailerOpen && movie.trailerKey && (
          <div className="aspect-video w-full overflow-hidden rounded-lg bg-black">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${movie.trailerKey}?autoplay=1`}
              title={`${movie.title} trailer`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
              className="h-full w-full border-0"
            />
          </div>
        )}
      </ModalDialog>

      <TicketStubModal
        booking={issuedBooking}
        open={stubOpen}
        onClose={() => setStubOpen(false)}
      />
    </div>
  );
}
