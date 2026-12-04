"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { ModalDialog } from "@/components/ModalDialog";
import { RoleGuard } from "@/components/RoleGuard";
import { formatCurrency, formatShowtimeDate, formatShowtimeTime } from "@/lib/seats";

type TabId = "overview" | "movies" | "showtimes" | "locations" | "coupons";

const SCREEN_TYPES = [
  "Classic",
  "IMAX",
  "Infinity Vision",
  "Director's Cut",
  "Lounge Recliners",
  "4DX",
] as const;

const DEFAULT_TIME_SLOTS = ["10:30", "13:00", "16:00", "19:00", "21:30"];

type OverviewData = {
  metrics: {
    citiesCount: number;
    cinemasCount: number;
    hallsCount: number;
    activeMoviesCount: number;
    scheduledShowtimesCount: number;
    activeBookingsCount: number;
    checkedInCount: number;
    totalSeatsSold: number;
    occupancyPercent: number;
    grossRevenueCents: number;
  };
  hallBreakdown: {
    hallId: number;
    hallName: string;
    cinemaName: string;
    screenType: string;
    showtimeCount: number;
    seatsSold: number;
    totalCapacity: number;
    fillPercent: number;
  }[];
};

type MovieRow = {
  id: number;
  title: string;
  genre: string;
  language: string;
  durationMin: number;
  rating: "G" | "PG" | "PG-13" | "R";
  status: "now_showing" | "coming_soon" | "archived";
  releaseDate: string;
};

type ShowtimeRow = {
  id: number;
  movieId: number;
  hallId: number;
  movieTitle: string;
  cinemaName: string;
  hallName: string;
  hallScreenType: string;
  startsAt: string;
  basePriceCents: number;
  vipPriceCents: number;
  bookedSeats: number;
  totalSeats: number;
  status: string;
};

type CityRow = { id: number; name: string };
type CinemaRow = { id: number; cityId: number; name: string; address: string };
type HallRow = {
  id: number;
  cinemaId: number;
  name: string;
  cinemaName: string;
  cityName: string;
  screenType: string;
  rowsCount: number;
  colsCount: number;
  vipRows: string;
};

type CouponRow = {
  id: number;
  code: string;
  discountType: string;
  discountValue: number;
  minSpendCents: number;
  active: boolean;
};

type TmdbItem = {
  tmdbId: number;
  title: string;
  releaseDate: string;
  overview: string;
  posterUrl: string | null;
};

type TmdbDraftMovie = {
  tmdbId: number;
  title: string;
  genre: string;
  language: string;
  durationMin: number;
  rating: "G" | "PG" | "PG-13" | "R";
  director: string;
  synopsis: string;
  posterUrl: string;
  backdropUrl: string;
  trailerKey: string;
  releaseDate: string;
  status: "now_showing" | "coming_soon";
};

function todayIso(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const period = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${period}`;
}

export default function AdminPortalPage() {
  return (
    <RoleGuard minRole="manager">
      <AdminPortalContent />
    </RoleGuard>
  );
}

function AdminPortalContent() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [tab, setTab] = useState<TabId>("overview");

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [movies, setMovies] = useState<MovieRow[]>([]);
  const [showtimes, setShowtimes] = useState<ShowtimeRow[]>([]);
  const [cities, setCities] = useState<CityRow[]>([]);
  const [cinemas, setCinemas] = useState<CinemaRow[]>([]);
  const [halls, setHalls] = useState<HallRow[]>([]);
  const [coupons, setCoupons] = useState<CouponRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // TMDB 2-Step Import Wizard state
  const [tmdbOpen, setTmdbOpen] = useState(false);
  const [tmdbStep, setTmdbStep] = useState<"search" | "configure">("search");
  const [tmdbQuery, setTmdbQuery] = useState("");
  const [tmdbConfigured, setTmdbConfigured] = useState<boolean | null>(null);
  const [tmdbResults, setTmdbResults] = useState<TmdbItem[]>([]);
  const [tmdbLoading, setTmdbLoading] = useState(false);
  const [fetchingTmdbId, setFetchingTmdbId] = useState<number | null>(null);
  const [tmdbDraft, setTmdbDraft] = useState<TmdbDraftMovie | null>(null);
  const [tmdbError, setTmdbError] = useState<string | null>(null);
  const [tmdbSaving, setTmdbSaving] = useState(false);

  // Shared Bulk Schedule Run state (used in TMDB Step 2 & Movie "Schedule Run")
  const [runOpen, setRunOpen] = useState(false);
  const [runMovie, setRunMovie] = useState<MovieRow | null>(null);
  const [runHallIds, setRunHallIds] = useState<number[]>([]);
  const [runStartDate, setRunStartDate] = useState(() => todayIso());
  const [runEndDate, setRunEndDate] = useState(() => addDaysIso(3));
  const [runTimes, setRunTimes] = useState<string[]>(["13:00", "16:00", "19:00"]);
  const [customTimeInput, setCustomTimeInput] = useState("20:30");
  const [runBasePhp, setRunBasePhp] = useState("420");
  const [runVipPhp, setRunVipPhp] = useState("560");
  const [runMarkNowShowing, setRunMarkNowShowing] = useState(true);
  const [runReplaceExisting, setRunReplaceExisting] = useState(true);
  const [runSaving, setRunSaving] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);

  // Single Showtime Modal state (Create + Edit)
  const [stOpen, setStOpen] = useState(false);
  const [editingShowtimeId, setEditingShowtimeId] = useState<number | null>(null);
  const [stMovieId, setStMovieId] = useState("");
  const [stHallId, setStHallId] = useState("");
  const [stStartsAt, setStStartsAt] = useState(() => `${addDaysIso(1)}T18:30`);
  const [stBasePhp, setStBasePhp] = useState("420");
  const [stVipPhp, setStVipPhp] = useState("550");
  const [stError, setStError] = useState<string | null>(null);

  // City / Cinema / Hall Modals state (Create + Edit)
  const [cityOpen, setCityOpen] = useState(false);
  const [cityName, setCityName] = useState("");
  const [locError, setLocError] = useState<string | null>(null);

  const [cinemaOpen, setCinemaOpen] = useState(false);
  const [editingCinemaId, setEditingCinemaId] = useState<number | null>(null);
  const [cinemaCityId, setCinemaCityId] = useState("");
  const [cinemaName, setCinemaName] = useState("");
  const [cinemaAddress, setCinemaAddress] = useState("");

  const [hallOpen, setHallOpen] = useState(false);
  const [editingHallId, setEditingHallId] = useState<number | null>(null);
  const [hallCinemaId, setHallCinemaId] = useState("");
  const [hallName, setHallName] = useState("");
  const [hallScreenType, setHallScreenType] =
    useState<(typeof SCREEN_TYPES)[number]>("IMAX");
  const [hallRows, setHallRows] = useState("7");
  const [hallCols, setHallCols] = useState("10");
  const [hallVipRows, setHallVipRows] = useState("F,G");

  // Coupon Modal state (Create + Edit)
  const [cpOpen, setCpOpen] = useState(false);
  const [editingCouponId, setEditingCouponId] = useState<number | null>(null);
  const [cpCode, setCpCode] = useState("");
  const [cpType, setCpType] = useState<"percent" | "fixed">("percent");
  const [cpVal, setCpVal] = useState("15");
  const [cpMinPhp, setCpMinPhp] = useState("400");
  const [cpError, setCpError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [oRes, mRes, sRes, hRes, lRes, cRes] = await Promise.all([
        fetch("/api/overview", { cache: "no-store" }),
        fetch("/api/movies", { cache: "no-store" }),
        fetch("/api/showtimes", { cache: "no-store" }),
        fetch("/api/halls", { cache: "no-store" }),
        fetch("/api/locations", { cache: "no-store" }),
        fetch("/api/coupons", { cache: "no-store" }),
      ]);
      const [oData, mData, sData, hData, lData, cData] = await Promise.all([
        oRes.json(),
        mRes.json(),
        sRes.json(),
        hRes.json(),
        lRes.json(),
        cRes.json(),
      ]);
      setOverview(oData);
      const mList: MovieRow[] = mData.movies ?? [];
      const hList: HallRow[] = hData.halls ?? [];
      const cityList: CityRow[] = lData.cities ?? [];
      const cinemaList: CinemaRow[] = lData.cinemas ?? [];
      setMovies(mList);
      setShowtimes(sData.showtimes ?? []);
      setHalls(hList);
      setCities(cityList);
      setCinemas(cinemaList);
      setCoupons(cData.coupons ?? []);
      if (!stMovieId && mList[0]) setStMovieId(String(mList[0].id));
      if (!stHallId && hList[0]) setStHallId(String(hList[0].id));
      if (!cinemaCityId && cityList[0]) setCinemaCityId(String(cityList[0].id));
      if (!hallCinemaId && cinemaList[0]) setHallCinemaId(String(cinemaList[0].id));
    } finally {
      setLoading(false);
    }
  }, [stHallId, stMovieId, cinemaCityId, hallCinemaId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const hallsByCinema = useMemo(() => {
    const groups = new Map<string, HallRow[]>();
    for (const h of halls) {
      const key = `${h.cinemaName} (${h.cityName})`;
      const list = groups.get(key) ?? [];
      list.push(h);
      groups.set(key, list);
    }
    return Array.from(groups.entries());
  }, [halls]);

  function toggleRunHall(hallId: number) {
    setRunHallIds((prev) =>
      prev.includes(hallId) ? prev.filter((id) => id !== hallId) : [...prev, hallId]
    );
  }

  function toggleRunTime(timeStr: string) {
    setRunTimes((prev) =>
      prev.includes(timeStr)
        ? prev.filter((t) => t !== timeStr)
        : [...prev, timeStr].sort()
    );
  }

  function addCustomTime() {
    if (!/^\d{2}:\d{2}$/.test(customTimeInput)) return;
    if (!runTimes.includes(customTimeInput)) {
      setRunTimes((prev) => [...prev, customTimeInput].sort());
    }
  }

  async function searchTmdb(q: string) {
    setTmdbLoading(true);
    setTmdbError(null);
    try {
      const res = await fetch(`/api/tmdb/search?q=${encodeURIComponent(q)}`, {
        cache: "no-store",
      });
      const data = await res.json();
      setTmdbConfigured(Boolean(data.configured));
      setTmdbResults(data.results ?? []);
    } finally {
      setTmdbLoading(false);
    }
  }

  async function selectTmdbMovieForConfig(tmdbId: number) {
    setFetchingTmdbId(tmdbId);
    setTmdbError(null);
    try {
      const dRes = await fetch(`/api/tmdb/movie/${tmdbId}`, { cache: "no-store" });
      const dJson = await dRes.json();
      if (!dRes.ok || !dJson.movie) {
        setTmdbError(dJson.error ?? "Failed to load movie details from TMDB.");
        return;
      }
      const m = dJson.movie;
      const release = m.releaseDate || todayIso();
      const isFutureRelease = release > todayIso();

      setTmdbDraft({
        tmdbId: m.tmdbId,
        title: m.title,
        genre: m.genre || "Action",
        language: m.language || "English",
        durationMin: Number(m.durationMin) || 120,
        rating: (m.rating as TmdbDraftMovie["rating"]) || "PG-13",
        director: m.director || "TBA",
        synopsis: m.synopsis || "Synopsis coming soon.",
        posterUrl: m.posterUrl || "",
        backdropUrl: m.backdropUrl || "",
        trailerKey: m.trailerKey || "",
        releaseDate: release,
        status: isFutureRelease ? "coming_soon" : "now_showing",
      });
      setRunHallIds([]);
      setRunStartDate(isFutureRelease ? release : todayIso());
      setRunEndDate(isFutureRelease ? release : addDaysIso(3));
      setRunTimes(["13:00", "16:00", "19:00"]);
      setRunBasePhp("420");
      setRunVipPhp("560");
      setTmdbStep("configure");
    } finally {
      setFetchingTmdbId(null);
    }
  }

  async function submitConfiguredTmdbImport(e: React.FormEvent) {
    e.preventDefault();
    if (!tmdbDraft) return;
    setTmdbSaving(true);
    setTmdbError(null);
    try {
      const hasSchedule = runHallIds.length > 0 && runTimes.length > 0;
      const finalStatus = hasSchedule ? "now_showing" : tmdbDraft.status;

      const cRes = await fetch("/api/movies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: tmdbDraft.title,
          genre: tmdbDraft.genre,
          language: tmdbDraft.language,
          durationMin: tmdbDraft.durationMin,
          rating: tmdbDraft.rating,
          director: tmdbDraft.director,
          synopsis: tmdbDraft.synopsis,
          posterUrl: tmdbDraft.posterUrl,
          backdropUrl: tmdbDraft.backdropUrl,
          trailerKey: tmdbDraft.trailerKey,
          tmdbId: tmdbDraft.tmdbId,
          releaseDate: tmdbDraft.releaseDate,
          posterTone: "amber",
          status: finalStatus,
        }),
      });
      const cJson = await cRes.json();
      if (!cRes.ok || !cJson.movie) {
        setTmdbError(cJson.error ?? "Failed to save movie.");
        return;
      }

      let scheduleNote = "";
      if (hasSchedule) {
        const bRes = await fetch("/api/showtimes/bulk", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            movieId: cJson.movie.id,
            hallIds: runHallIds,
            startDate: runStartDate,
            endDate: runEndDate,
            times: runTimes,
            basePriceCents: Math.round(Number(runBasePhp) * 100),
            vipPriceCents: Math.round(Number(runVipPhp) * 100),
          }),
        });
        const bJson = await bRes.json();
        if (!bRes.ok) {
          setTmdbError(
            `Movie imported, but showtimes failed: ${bJson.error ?? "Unknown error"}`
          );
          await loadAll();
          return;
        }
        scheduleNote = ` Scheduled ${bJson.createdCount} showtime(s)${
          bJson.skippedCount > 0 ? ` (${bJson.skippedCount} overlapping skipped)` : ""
        }.`;
      }

      setTmdbOpen(false);
      setTmdbDraft(null);
      setTmdbStep("search");
      setBanner(
        `Imported "${tmdbDraft.title}" as ${
          finalStatus === "coming_soon" ? "TBA / Coming Soon" : "Now Showing"
        }.${scheduleNote}`
      );
      await loadAll();
    } finally {
      setTmdbSaving(false);
    }
  }

  async function updateMovieStatus(
    movieId: number,
    nextStatus: MovieRow["status"]
  ) {
    setErrorBanner(null);
    const res = await fetch(`/api/movies/${movieId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (!res.ok) {
      const data = await res.json();
      setErrorBanner(data.error ?? "Failed to update movie status.");
      return;
    }
    setBanner("Updated movie release status.");
    await loadAll();
  }

  function openScheduleRunForMovie(movie: MovieRow) {
    setRunMovie(movie);
    setRunError(null);
    const existing = showtimes.filter(
      (s) => s.movieId === movie.id && s.status === "scheduled"
    );
    if (existing.length > 0) {
      const existingHallIds = Array.from(new Set(existing.map((s) => s.hallId)));
      const dates = existing.map((s) => s.startsAt.slice(0, 10)).sort();
      const times = Array.from(new Set(existing.map((s) => s.startsAt.slice(11, 16)))).sort();
      setRunHallIds(existingHallIds);
      setRunStartDate(dates[0] ?? todayIso());
      setRunEndDate(dates[dates.length - 1] ?? addDaysIso(3));
      setRunTimes(times.length > 0 ? times : ["13:00", "16:00", "19:00"]);
      setRunBasePhp(String(Math.round(existing[0].basePriceCents / 100)));
      setRunVipPhp(String(Math.round(existing[0].vipPriceCents / 100)));
      setRunReplaceExisting(true);
    } else {
      setRunHallIds(halls[0] ? [halls[0].id] : []);
      setRunStartDate(todayIso());
      setRunEndDate(addDaysIso(3));
      setRunTimes(["13:00", "16:00", "19:00"]);
      setRunBasePhp("420");
      setRunVipPhp("560");
      setRunReplaceExisting(false);
    }
    setRunMarkNowShowing(true);
    setRunOpen(true);
  }

  async function submitScheduleRun(e: React.FormEvent) {
    e.preventDefault();
    if (!runMovie) return;
    setRunSaving(true);
    setRunError(null);
    try {
      const bRes = await fetch("/api/showtimes/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          movieId: runMovie.id,
          hallIds: runHallIds,
          startDate: runStartDate,
          endDate: runEndDate,
          times: runTimes,
          basePriceCents: Math.round(Number(runBasePhp) * 100),
          vipPriceCents: Math.round(Number(runVipPhp) * 100),
          replaceExisting: runReplaceExisting,
        }),
      });
      const bJson = await bRes.json();
      if (!bRes.ok) {
        setRunError(bJson.error ?? "Failed to schedule screening run.");
        return;
      }
      if (runMarkNowShowing && runMovie.status !== "now_showing") {
        await fetch(`/api/movies/${runMovie.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "now_showing" }),
        });
      }
      setRunOpen(false);
      const parts = [
        `${bJson.createdCount ?? 0} created`,
        bJson.updatedCount > 0 ? `${bJson.updatedCount} price-updated` : "",
        bJson.skippedCount > 0 ? `${bJson.skippedCount} overlapping skipped` : "",
      ].filter(Boolean);
      setBanner(`Saved schedule for "${runMovie.title}": ${parts.join(", ")}.`);
      await loadAll();
    } finally {
      setRunSaving(false);
    }
  }

  async function deleteMovie(movie: MovieRow) {
    setErrorBanner(null);
    const res = await fetch(`/api/movies/${movie.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      setErrorBanner(data.error ?? "Failed to delete movie.");
      return;
    }
    setBanner(`Deleted movie "${movie.title}".`);
    await loadAll();
  }

  function openEditShowtime(s: ShowtimeRow) {
    setEditingShowtimeId(s.id);
    setStMovieId(String(s.movieId));
    setStHallId(String(s.hallId));
    setStStartsAt(s.startsAt.slice(0, 16));
    setStBasePhp(String(Math.round(s.basePriceCents / 100)));
    setStVipPhp(String(Math.round(s.vipPriceCents / 100)));
    setStError(null);
    setStOpen(true);
  }

  async function saveShowtime(e: React.FormEvent) {
    e.preventDefault();
    setStError(null);
    const isEdit = editingShowtimeId !== null;
    const res = await fetch(
      isEdit ? `/api/showtimes/${editingShowtimeId}` : "/api/showtimes",
      {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isEdit ? {} : { movieId: Number(stMovieId) }),
          hallId: Number(stHallId),
          startsAt: stStartsAt.length === 16 ? `${stStartsAt}:00` : stStartsAt,
          basePriceCents: Math.round(Number(stBasePhp) * 100),
          vipPriceCents: Math.round(Number(stVipPhp) * 100),
        }),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      setStError(data.error ?? "Failed to save showtime.");
      return;
    }
    setStOpen(false);
    setEditingShowtimeId(null);
    setBanner(isEdit ? "Showtime updated." : "Showtime scheduled.");
    await loadAll();
  }

  async function deleteShowtime(id: number) {
    setErrorBanner(null);
    const res = await fetch(`/api/showtimes/${id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      setErrorBanner(data.error ?? "Failed to delete showtime.");
      return;
    }
    setBanner("Showtime deleted.");
    await loadAll();
  }

  async function createCity(e: React.FormEvent) {
    e.preventDefault();
    setLocError(null);
    const res = await fetch("/api/locations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "city", name: cityName }),
    });
    const data = await res.json();
    if (!res.ok) {
      setLocError(data.error ?? "Failed to add city.");
      return;
    }
    setCityOpen(false);
    setCityName("");
    setBanner(`Added city "${data.city.name}".`);
    await loadAll();
  }

  function openEditCinema(c: CinemaRow) {
    setLocError(null);
    setEditingCinemaId(c.id);
    setCinemaCityId(String(c.cityId));
    setCinemaName(c.name);
    setCinemaAddress(c.address);
    setCinemaOpen(true);
  }

  async function saveCinema(e: React.FormEvent) {
    e.preventDefault();
    setLocError(null);
    const isEdit = editingCinemaId !== null;
    const res = await fetch("/api/locations", {
      method: isEdit ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        isEdit
          ? {
              id: editingCinemaId,
              cityId: Number(cinemaCityId),
              name: cinemaName,
              address: cinemaAddress,
            }
          : {
              type: "cinema",
              cityId: Number(cinemaCityId),
              name: cinemaName,
              address: cinemaAddress,
            }
      ),
    });
    const data = await res.json();
    if (!res.ok) {
      setLocError(data.error ?? "Failed to save cinema.");
      return;
    }
    setCinemaOpen(false);
    setEditingCinemaId(null);
    setCinemaName("");
    setCinemaAddress("");
    setBanner(
      isEdit
        ? `Updated cinema "${data.cinema.name}".`
        : `Added cinema "${data.cinema.name}".`
    );
    await loadAll();
  }

  async function deleteCinema(c: CinemaRow) {
    setErrorBanner(null);
    const res = await fetch(`/api/locations?cinemaId=${c.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      setErrorBanner(data.error ?? "Failed to delete cinema.");
      return;
    }
    setBanner(`Deleted cinema "${c.name}".`);
    await loadAll();
  }

  function openEditHall(h: HallRow) {
    setLocError(null);
    setEditingHallId(h.id);
    setHallCinemaId(String(h.cinemaId));
    setHallName(h.name);
    setHallScreenType(
      (SCREEN_TYPES.includes(h.screenType as (typeof SCREEN_TYPES)[number])
        ? h.screenType
        : "Classic") as (typeof SCREEN_TYPES)[number]
    );
    setHallRows(String(h.rowsCount));
    setHallCols(String(h.colsCount));
    setHallVipRows(h.vipRows);
    setHallOpen(true);
  }

  async function saveHall(e: React.FormEvent) {
    e.preventDefault();
    setLocError(null);
    const isEdit = editingHallId !== null;
    const res = await fetch(isEdit ? `/api/halls/${editingHallId}` : "/api/halls", {
      method: isEdit ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        cinemaId: Number(hallCinemaId),
        name: hallName,
        screenType: hallScreenType,
        rowsCount: Number(hallRows),
        colsCount: Number(hallCols),
        vipRows: hallVipRows,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setLocError(data.error ?? "Failed to save hall.");
      return;
    }
    setHallOpen(false);
    setEditingHallId(null);
    setHallName("");
    setBanner(
      isEdit
        ? `Updated hall "${data.hall.name}" (${data.hall.screenType}).`
        : `Added hall "${data.hall.name}" (${data.hall.screenType}).`
    );
    await loadAll();
  }

  async function deleteHall(h: HallRow) {
    setErrorBanner(null);
    const res = await fetch(`/api/halls/${h.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      setErrorBanner(data.error ?? "Failed to delete hall.");
      return;
    }
    setBanner(`Deleted hall "${h.name}".`);
    await loadAll();
  }

  function openEditCoupon(c: CouponRow) {
    setCpError(null);
    setEditingCouponId(c.id);
    setCpCode(c.code);
    setCpType(c.discountType === "fixed" ? "fixed" : "percent");
    setCpVal(
      c.discountType === "fixed"
        ? String(Math.round(c.discountValue / 100))
        : String(c.discountValue)
    );
    setCpMinPhp(String(Math.round(c.minSpendCents / 100)));
    setCpOpen(true);
  }

  async function saveCoupon(e: React.FormEvent) {
    e.preventDefault();
    setCpError(null);
    const isEdit = editingCouponId !== null;
    const res = await fetch(
      isEdit ? `/api/coupons/${editingCouponId}` : "/api/coupons",
      {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: cpCode,
          discountType: cpType,
          discountValue:
            cpType === "percent" ? Number(cpVal) : Math.round(Number(cpVal) * 100),
          minSpendCents: Math.round(Number(cpMinPhp) * 100),
        }),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      setCpError(data.error ?? "Failed to save coupon.");
      return;
    }
    setCpOpen(false);
    setEditingCouponId(null);
    setCpCode("");
    setBanner(isEdit ? "Promo coupon updated." : "Promo coupon created.");
    await loadAll();
  }

  async function toggleCouponActive(c: CouponRow) {
    setErrorBanner(null);
    const res = await fetch(`/api/coupons/${c.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !c.active }),
    });
    if (res.ok) {
      setBanner(`Coupon ${c.code} ${!c.active ? "enabled" : "disabled"}.`);
      await loadAll();
    }
  }

  async function deleteCoupon(c: CouponRow) {
    setErrorBanner(null);
    const res = await fetch(`/api/coupons/${c.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      setErrorBanner(data.error ?? "Failed to delete coupon.");
      return;
    }
    setBanner(`Deleted coupon ${c.code}.`);
    await loadAll();
  }

  async function resetDb() {
    const res = await fetch("/api/demo/reset", { method: "POST" });
    if (res.ok) {
      setBanner("Database reset to clean initial seed.");
      await loadAll();
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div>
          <p className="font-mono-code text-xs uppercase tracking-wider text-[var(--accent)]">
            Cinema Operations Portal
          </p>
          <h1 className="font-display mt-1 text-3xl font-bold">
            Admin &amp; Scheduling
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Manage cinemas, screen formats (IMAX, Infinity Vision, 4DX), TMDB imports, and multi-day runs.
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => void resetDb()}
            className="min-h-[44px] rounded-md border border-[var(--danger)] px-4 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-tint)]"
          >
            Reset Demo Database
          </button>
        )}
      </div>

      {banner && (
        <div
          role="status"
          className="rounded-md border border-[var(--success)] bg-[var(--success-tint)] p-3 text-sm text-[var(--success)]"
        >
          {banner}
        </div>
      )}

      {errorBanner && (
        <div
          role="alert"
          className="rounded-md border border-[var(--danger)] bg-[var(--danger-tint)] p-3 text-sm text-[var(--danger)]"
        >
          {errorBanner}
        </div>
      )}

      {/* Navigation Tabs */}
      <div role="tablist" aria-label="Admin sections" className="flex flex-wrap gap-2">
        {(
          [
            { id: "overview", label: "Overview" },
            { id: "movies", label: "Movies & TMDB" },
            { id: "showtimes", label: "Showtimes" },
            { id: "locations", label: "Cinemas & Halls" },
            { id: "coupons", label: "Promo Coupons" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`min-h-[44px] rounded-md border px-4 text-xs font-semibold ${
              tab === t.id
                ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="py-8 text-center text-sm text-[var(--text-muted)]">
          Loading operations data...
        </p>
      ) : (
        <>
          {tab === "overview" && overview && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p className="text-xs text-[var(--text-muted)]">Gross Revenue</p>
                  <p className="font-mono-code mt-1 text-2xl font-bold text-[var(--accent)]">
                    {formatCurrency(overview.metrics.grossRevenueCents)}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p className="text-xs text-[var(--text-muted)]">Seats Sold</p>
                  <p className="font-mono-code mt-1 text-2xl font-bold">
                    {overview.metrics.totalSeatsSold}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p className="text-xs text-[var(--text-muted)]">Active Branches</p>
                  <p className="font-mono-code mt-1 text-2xl font-bold">
                    {overview.metrics.cinemasCount} ({overview.metrics.citiesCount} cities)
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p className="text-xs text-[var(--text-muted)]">Capacity Fill</p>
                  <p className="font-mono-code mt-1 text-2xl font-bold">
                    {overview.metrics.occupancyPercent}%
                  </p>
                </div>
              </div>

              <div tabIndex={0} role="region" aria-label="Hall occupancy breakdown" className="table-wrapper">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Cinema Branch</th>
                      <th>Hall</th>
                      <th>Format</th>
                      <th>Shows</th>
                      <th>Sold / Cap</th>
                      <th>Fill</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.hallBreakdown.map((h) => (
                      <tr key={h.hallId}>
                        <th scope="row" data-label="Branch">{h.cinemaName}</th>
                        <td data-label="Hall">{h.hallName}</td>
                        <td data-label="Format" className="font-mono-code">{h.screenType}</td>
                        <td data-label="Shows" className="font-mono-code">{h.showtimeCount}</td>
                        <td data-label="Sold" className="font-mono-code">
                          {h.seatsSold} / {h.totalCapacity}
                        </td>
                        <td data-label="Fill" className="font-mono-code font-semibold text-[var(--accent)]">
                          {h.fillPercent}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "movies" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[var(--text-muted)]">
                  Set release status (Now Showing / TBA) or schedule a multi-cinema screening run.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setTmdbStep("search");
                    setTmdbDraft(null);
                    setTmdbError(null);
                    setTmdbOpen(true);
                    void searchTmdb(tmdbQuery);
                  }}
                  className="min-h-[44px] rounded-md bg-[var(--primary)] px-4 text-xs font-semibold text-white"
                >
                  Import from TMDB
                </button>
              </div>
              <div tabIndex={0} role="region" aria-label="Movies catalog" className="table-wrapper">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Genre</th>
                      <th>Release</th>
                      <th>Runtime</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {movies.map((m) => (
                      <tr key={m.id}>
                        <th scope="row" data-label="Title">{m.title}</th>
                        <td data-label="Genre">{m.genre}</td>
                        <td data-label="Release" className="font-mono-code">{m.releaseDate}</td>
                        <td data-label="Runtime" className="font-mono-code">{m.durationMin}m</td>
                        <td data-label="Status">
                          <select
                            aria-label={`Status for ${m.title}`}
                            value={m.status}
                            onChange={(e) =>
                              void updateMovieStatus(
                                m.id,
                                e.target.value as MovieRow["status"]
                              )
                            }
                            className="min-h-[38px] rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-2 text-xs font-semibold"
                          >
                            <option value="now_showing">Now Showing</option>
                            <option value="coming_soon">TBA (Coming Soon)</option>
                            <option value="archived">Archived</option>
                          </select>
                        </td>
                        <td data-label="Actions">
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => openScheduleRunForMovie(m)}
                              className="min-h-[38px] rounded border border-[var(--primary)] bg-[var(--primary-tint)] px-3 text-xs font-semibold text-[var(--text)] hover:bg-[var(--primary)] hover:text-white"
                            >
                              Schedule Run
                            </button>
                            <button
                              type="button"
                              onClick={() => void deleteMovie(m)}
                              className="min-h-[38px] rounded border border-[var(--danger)]/50 px-2.5 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-tint)]"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "showtimes" && (
            <div className="space-y-4">
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingShowtimeId(null);
                    setStError(null);
                    setStOpen(true);
                  }}
                  className="min-h-[44px] rounded-md bg-[var(--primary)] px-4 text-xs font-semibold text-white"
                >
                  Add Single Showtime
                </button>
              </div>
              <div tabIndex={0} role="region" aria-label="Showtimes list" className="table-wrapper">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Film</th>
                      <th>Branch &amp; Hall</th>
                      <th>Format</th>
                      <th>Starts At</th>
                      <th>Price</th>
                      <th>Booked</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {showtimes.map((s) => (
                      <tr key={s.id}>
                        <th scope="row" data-label="Film">{s.movieTitle}</th>
                        <td data-label="Hall">
                          {s.cinemaName} | {s.hallName}
                        </td>
                        <td data-label="Format" className="font-mono-code">
                          {s.hallScreenType}
                        </td>
                        <td data-label="Starts" className="font-mono-code">
                          {formatShowtimeDate(s.startsAt)} {formatShowtimeTime(s.startsAt)}
                        </td>
                        <td data-label="Price" className="font-mono-code">
                          {formatCurrency(s.basePriceCents)}
                        </td>
                        <td data-label="Booked" className="font-mono-code">
                          {s.bookedSeats}/{s.totalSeats}
                        </td>
                        <td data-label="Actions">
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditShowtime(s)}
                              className="min-h-[34px] rounded border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-2.5 text-xs font-semibold hover:border-[var(--primary)]"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={s.bookedSeats > 0}
                              onClick={() => void deleteShowtime(s.id)}
                              className="min-h-[34px] rounded border border-[var(--danger)]/50 px-2.5 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-tint)] disabled:opacity-40"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "locations" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[var(--text-muted)]">
                  Add cities, cinema branches, and auditorium halls with screen formats (IMAX, Infinity Vision, 4DX, etc.).
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setLocError(null);
                      setCityOpen(true);
                    }}
                    className="min-h-[44px] rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-xs font-semibold"
                  >
                    + Add City
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLocError(null);
                      setEditingCinemaId(null);
                      setCinemaName("");
                      setCinemaAddress("");
                      setCinemaOpen(true);
                    }}
                    className="min-h-[44px] rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-xs font-semibold"
                  >
                    + Add Cinema
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLocError(null);
                      setEditingHallId(null);
                      setHallName("");
                      setHallOpen(true);
                    }}
                    className="min-h-[44px] rounded-md bg-[var(--primary)] px-4 text-xs font-semibold text-white"
                  >
                    + Add Hall / Format
                  </button>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {cinemas.map((cinema) => {
                  const cityName =
                    cities.find((c) => c.id === cinema.cityId)?.name ?? "Unknown City";
                  const cinemaHalls = halls.filter((h) => h.cinemaId === cinema.id);
                  return (
                    <div
                      key={cinema.id}
                      className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2 border-b border-[var(--border)] pb-3">
                        <div>
                          <span className="font-mono-code text-[11px] uppercase text-[var(--accent)]">
                            {cityName}
                          </span>
                          <h2 className="font-display text-lg font-bold">{cinema.name}</h2>
                          <p className="text-xs text-[var(--text-muted)]">{cinema.address}</p>
                        </div>
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditCinema(cinema)}
                            className="min-h-[34px] shrink-0 rounded border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-2.5 text-xs font-semibold"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={cinemaHalls.length > 0}
                            onClick={() => void deleteCinema(cinema)}
                            className="min-h-[34px] shrink-0 rounded border border-[var(--danger)]/50 px-2.5 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-tint)] disabled:opacity-40"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setLocError(null);
                              setEditingHallId(null);
                              setHallCinemaId(String(cinema.id));
                              setHallName("");
                              setHallOpen(true);
                            }}
                            className="min-h-[34px] shrink-0 rounded border border-[var(--primary)] bg-[var(--primary-tint)] px-2.5 text-xs font-semibold"
                          >
                            + Hall
                          </button>
                        </div>
                      </div>

                      {cinemaHalls.length === 0 ? (
                        <p className="text-xs text-[var(--text-muted)]">
                          No halls configured yet.
                        </p>
                      ) : (
                        <ul className="space-y-2">
                          {cinemaHalls.map((h) => (
                            <li
                              key={h.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-2 text-xs"
                            >
                              <div>
                                <span className="font-semibold">{h.name}</span>{" "}
                                <span className="font-mono-code ml-1 rounded bg-[var(--primary-tint)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text)]">
                                  {h.screenType}
                                </span>
                                <span className="font-mono-code ml-2 text-[var(--text-muted)]">
                                  {h.rowsCount}x{h.colsCount} ({h.rowsCount * h.colsCount} seats)
                                  {h.vipRows ? ` | VIP: ${h.vipRows}` : ""}
                                </span>
                              </div>
                              <div className="flex gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditHall(h)}
                                  className="min-h-[30px] rounded border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-xs font-semibold"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void deleteHall(h)}
                                  className="min-h-[30px] rounded border border-[var(--danger)]/50 px-2 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-tint)]"
                                >
                                  Delete
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === "coupons" && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setEditingCouponId(null);
                    setCpError(null);
                    setCpCode("");
                    setCpType("percent");
                    setCpVal("15");
                    setCpMinPhp("400");
                    setCpOpen(true);
                  }}
                  className="min-h-[44px] rounded-md bg-[var(--primary)] px-4 text-xs font-semibold text-white"
                >
                  Create Coupon
                </button>
              </div>
              <div tabIndex={0} role="region" aria-label="Promo coupons" className="table-wrapper">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Type</th>
                      <th>Discount</th>
                      <th>Min Spend</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {coupons.map((c) => (
                      <tr key={c.id}>
                        <th scope="row" data-label="Code" className="font-mono-code font-bold text-[var(--accent)]">
                          {c.code}
                        </th>
                        <td data-label="Type" className="uppercase">{c.discountType}</td>
                        <td data-label="Discount" className="font-mono-code">
                          {c.discountType === "percent"
                            ? `${c.discountValue}%`
                            : formatCurrency(c.discountValue)}
                        </td>
                        <td data-label="Min Spend" className="font-mono-code">
                          {formatCurrency(c.minSpendCents)}
                        </td>
                        <td data-label="Status" className="font-mono-code">
                          {c.active ? "ACTIVE" : "INACTIVE"}
                        </td>
                        <td data-label="Actions">
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditCoupon(c)}
                              className="min-h-[34px] rounded border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-2.5 text-xs font-semibold hover:border-[var(--primary)]"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void toggleCouponActive(c)}
                              className="min-h-[34px] rounded border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-2.5 text-xs font-semibold"
                            >
                              {c.active ? "Disable" : "Enable"}
                            </button>
                            <button
                              type="button"
                              onClick={() => void deleteCoupon(c)}
                              className="min-h-[34px] rounded border border-[var(--danger)]/50 px-2.5 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-tint)]"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* Two-Step TMDB Import Modal */}
      <ModalDialog
        open={tmdbOpen}
        onClose={() => setTmdbOpen(false)}
        title={
          tmdbStep === "search"
            ? "Import Movie from TMDB (Step 1: Search)"
            : "Configure Release & Screenings (Step 2)"
        }
        titleId="adm-tmdb-title"
      >
        {tmdbStep === "search" ? (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void searchTmdb(tmdbQuery);
              }}
              className="flex gap-2"
            >
              <input
                type="search"
                aria-label="Search TMDB movie"
                value={tmdbQuery}
                onChange={(e) => setTmdbQuery(e.target.value)}
                placeholder="Search TMDB (e.g. Brand New Day)..."
                className="min-h-[44px] flex-1 rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
              />
              <button
                type="submit"
                disabled={tmdbLoading}
                className="min-h-[44px] rounded-md bg-[var(--primary)] px-4 text-sm font-semibold text-white"
              >
                {tmdbLoading ? "..." : "Search"}
              </button>
            </form>

            {tmdbConfigured === false && (
              <p className="rounded border border-[var(--accent)] bg-[var(--accent-tint)] p-3 text-xs">
                Set <code className="font-mono-code">TMDB_API_KEY</code> or{" "}
                <code className="font-mono-code">TMDB_ACCESS_TOKEN</code> in{" "}
                <code className="font-mono-code">.env.local</code> to enable TMDB search.
              </p>
            )}

            {tmdbError && (
              <p role="alert" className="text-xs text-[var(--danger)]">
                {tmdbError}
              </p>
            )}

            <ul className="max-h-[360px] space-y-2 overflow-y-auto">
              {tmdbResults.map((item) => (
                <li
                  key={item.tmdbId}
                  className="flex items-center justify-between gap-3 rounded border border-[var(--border)] bg-[var(--surface-elevated)] p-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold">{item.title}</p>
                    <p className="font-mono-code text-xs text-[var(--text-muted)]">
                      {item.releaseDate || "Release TBA"}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={fetchingTmdbId === item.tmdbId}
                    onClick={() => void selectTmdbMovieForConfig(item.tmdbId)}
                    className="min-h-[44px] shrink-0 rounded bg-[var(--primary)] px-3 text-xs font-semibold text-white"
                  >
                    {fetchingTmdbId === item.tmdbId ? "Loading..." : "Configure"}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          tmdbDraft && (
            <form onSubmit={submitConfiguredTmdbImport} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-muted)]">Title</label>
                  <input
                    type="text"
                    required
                    value={tmdbDraft.title}
                    onChange={(e) =>
                      setTmdbDraft({ ...tmdbDraft, title: e.target.value })
                    }
                    className="min-h-[40px] w-full rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-muted)]">
                    Release Status
                  </label>
                  <select
                    value={runHallIds.length > 0 ? "now_showing" : tmdbDraft.status}
                    disabled={runHallIds.length > 0}
                    onChange={(e) =>
                      setTmdbDraft({
                        ...tmdbDraft,
                        status: e.target.value as TmdbDraftMovie["status"],
                      })
                    }
                    className="min-h-[40px] w-full rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm disabled:opacity-60"
                  >
                    <option value="coming_soon">TBA / Coming Soon</option>
                    <option value="now_showing">Now Showing</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-muted)]">
                    Release Date
                  </label>
                  <input
                    type="text"
                    required
                    value={tmdbDraft.releaseDate}
                    onChange={(e) =>
                      setTmdbDraft({ ...tmdbDraft, releaseDate: e.target.value })
                    }
                    className="min-h-[40px] w-full rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 font-mono-code text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs text-[var(--text-muted)]">Genre</label>
                    <input
                      type="text"
                      required
                      value={tmdbDraft.genre}
                      onChange={(e) =>
                        setTmdbDraft({ ...tmdbDraft, genre: e.target.value })
                      }
                      className="min-h-[40px] w-full rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[var(--text-muted)]">Rating</label>
                    <select
                      value={tmdbDraft.rating}
                      onChange={(e) =>
                        setTmdbDraft({
                          ...tmdbDraft,
                          rating: e.target.value as TmdbDraftMovie["rating"],
                        })
                      }
                      className="min-h-[40px] w-full rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-2 text-sm"
                    >
                      <option value="G">G</option>
                      <option value="PG">PG</option>
                      <option value="PG-13">PG-13</option>
                      <option value="R">R</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Optional Screening Run on Import */}
              <div className="space-y-3 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] p-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent)]">
                    Cinemas, Formats &amp; Date Range (Optional)
                  </p>
                  <span className="font-mono-code text-[11px] text-[var(--text-muted)]">
                    {runHallIds.length} hall(s) selected
                  </span>
                </div>

                <div className="max-h-36 space-y-2 overflow-y-auto pr-1">
                  {hallsByCinema.map(([cinemaLabel, cinemaHalls]) => (
                    <div key={cinemaLabel} className="space-y-1">
                      <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                        {cinemaLabel}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {cinemaHalls.map((h) => {
                          const checked = runHallIds.includes(h.id);
                          return (
                            <button
                              key={h.id}
                              type="button"
                              onClick={() => toggleRunHall(h.id)}
                              className={`min-h-[34px] rounded border px-2.5 text-xs font-medium ${
                                checked
                                  ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                              }`}
                            >
                              {h.name} ({h.screenType})
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                      From Date
                    </label>
                    <input
                      type="date"
                      value={runStartDate}
                      onChange={(e) => setRunStartDate(e.target.value)}
                      className="min-h-[38px] w-full rounded border border-[var(--border)] bg-[var(--surface)] px-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                      To Date
                    </label>
                    <input
                      type="date"
                      value={runEndDate}
                      onChange={(e) => setRunEndDate(e.target.value)}
                      className="min-h-[38px] w-full rounded border border-[var(--border)] bg-[var(--surface)] px-2 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <span className="mb-1 block text-[11px] text-[var(--text-muted)]">
                    Daily Times
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {DEFAULT_TIME_SLOTS.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => toggleRunTime(t)}
                        className={`font-mono-code min-h-[32px] rounded border px-2 text-xs ${
                          runTimes.includes(t)
                            ? "border-[var(--accent)] bg-[var(--accent-tint)] font-semibold text-[var(--text)]"
                            : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)]"
                        }`}
                      >
                        {formatTime12h(t)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                      Base Price (PHP)
                    </label>
                    <input
                      type="number"
                      min="100"
                      value={runBasePhp}
                      onChange={(e) => setRunBasePhp(e.target.value)}
                      className="min-h-[38px] w-full rounded border border-[var(--border)] bg-[var(--surface)] px-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                      VIP Price (PHP)
                    </label>
                    <input
                      type="number"
                      min="100"
                      value={runVipPhp}
                      onChange={(e) => setRunVipPhp(e.target.value)}
                      className="min-h-[38px] w-full rounded border border-[var(--border)] bg-[var(--surface)] px-2 text-xs"
                    />
                  </div>
                </div>
              </div>

              {tmdbError && (
                <p role="alert" className="text-xs text-[var(--danger)]">
                  {tmdbError}
                </p>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setTmdbStep("search")}
                  className="min-h-[44px] rounded-md border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-4 text-xs font-semibold"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={tmdbSaving}
                  className="min-h-[44px] flex-1 rounded-md bg-[var(--primary)] px-4 text-sm font-semibold text-white"
                >
                  {tmdbSaving
                    ? "Importing..."
                    : runHallIds.length > 0
                    ? "Import & Schedule Run"
                    : `Import as ${tmdbDraft.status === "coming_soon" ? "TBA" : "Now Showing"}`}
                </button>
              </div>
            </form>
          )
        )}
      </ModalDialog>

      {/* Bulk Schedule Run Modal (for existing movies) */}
      <ModalDialog
        open={runOpen}
        onClose={() => setRunOpen(false)}
        title={runMovie ? `Schedule Run: ${runMovie.title}` : "Schedule Run"}
        titleId="adm-run-title"
      >
        <form onSubmit={submitScheduleRun} className="space-y-4">
          <div className="max-h-44 space-y-2 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] p-3">
            {hallsByCinema.map(([cinemaLabel, cinemaHalls]) => (
              <div key={cinemaLabel} className="space-y-1">
                <p className="text-xs font-semibold text-[var(--text-muted)]">
                  {cinemaLabel}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {cinemaHalls.map((h) => {
                    const checked = runHallIds.includes(h.id);
                    return (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => toggleRunHall(h.id)}
                        className={`min-h-[36px] rounded border px-2.5 text-xs font-medium ${
                          checked
                            ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                            : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                        }`}
                      >
                        {h.name} ({h.screenType})
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs text-[var(--text-muted)]">
                From Date
              </label>
              <input
                type="date"
                required
                value={runStartDate}
                onChange={(e) => setRunStartDate(e.target.value)}
                className="min-h-[44px] w-full rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-muted)]">
                To Date
              </label>
              <input
                type="date"
                required
                value={runEndDate}
                onChange={(e) => setRunEndDate(e.target.value)}
                className="min-h-[44px] w-full rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
              />
            </div>
          </div>

          <div>
            <span className="mb-1 block text-xs text-[var(--text-muted)]">
              Daily Showtimes
            </span>
            <div className="flex flex-wrap gap-1.5">
              {Array.from(new Set([...DEFAULT_TIME_SLOTS, ...runTimes]))
                .sort()
                .map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => toggleRunTime(t)}
                    className={`font-mono-code min-h-[36px] rounded border px-2.5 text-xs ${
                      runTimes.includes(t)
                        ? "border-[var(--accent)] bg-[var(--accent-tint)] font-semibold text-[var(--text)]"
                        : "border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text-muted)]"
                    }`}
                  >
                    {formatTime12h(t)}
                  </button>
                ))}
            </div>
            <div className="mt-2 flex gap-2">
              <input
                type="time"
                value={customTimeInput}
                onChange={(e) => setCustomTimeInput(e.target.value)}
                className="min-h-[38px] rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-2 text-xs"
              />
              <button
                type="button"
                onClick={addCustomTime}
                className="min-h-[38px] rounded border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-3 text-xs font-semibold"
              >
                + Add Time
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs text-[var(--text-muted)]">
                Base Price (PHP)
              </label>
              <input
                type="number"
                required
                min="100"
                value={runBasePhp}
                onChange={(e) => setRunBasePhp(e.target.value)}
                className="min-h-[44px] w-full rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-muted)]">
                VIP Price (PHP)
              </label>
              <input
                type="number"
                required
                min="100"
                value={runVipPhp}
                onChange={(e) => setRunVipPhp(e.target.value)}
                className="min-h-[44px] w-full rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <input
              type="checkbox"
              checked={runReplaceExisting}
              onChange={(e) => setRunReplaceExisting(e.target.checked)}
            />
            Replace existing unbooked showtimes for this movie
          </label>

          <label className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <input
              type="checkbox"
              checked={runMarkNowShowing}
              onChange={(e) => setRunMarkNowShowing(e.target.checked)}
            />
            Automatically set movie status to Now Showing
          </label>

          {runError && (
            <p role="alert" className="text-xs text-[var(--danger)]">
              {runError}
            </p>
          )}

          <button
            type="submit"
            disabled={runSaving || runHallIds.length === 0 || runTimes.length === 0}
            className="min-h-[44px] w-full rounded bg-[var(--primary)] text-sm font-semibold text-white disabled:opacity-50"
          >
            {runSaving ? "Scheduling..." : "Generate Showtimes"}
          </button>
        </form>
      </ModalDialog>

      {/* Single Showtime Modal */}
      <ModalDialog
        open={stOpen}
        onClose={() => {
          setStOpen(false);
          setEditingShowtimeId(null);
        }}
        title={editingShowtimeId ? "Edit Showtime" : "Schedule Single Showtime"}
        titleId="adm-st-title"
      >
        <form onSubmit={saveShowtime} className="space-y-3">
          <div>
            <label htmlFor="adm-st-mv" className="mb-1 block text-xs text-[var(--text-muted)]">
              Movie
            </label>
            <select
              id="adm-st-mv"
              disabled={editingShowtimeId !== null}
              value={stMovieId}
              onChange={(e) => setStMovieId(e.target.value)}
              className="min-h-[44px] w-full rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm disabled:opacity-60"
            >
              {movies.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="adm-st-hl" className="mb-1 block text-xs text-[var(--text-muted)]">
              Hall
            </label>
            <select
              id="adm-st-hl"
              value={stHallId}
              onChange={(e) => setStHallId(e.target.value)}
              className="min-h-[44px] w-full rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
            >
              {halls.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.cinemaName} | {h.name} ({h.screenType})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="adm-st-dt" className="mb-1 block text-xs text-[var(--text-muted)]">
              Date &amp; Time
            </label>
            <input
              id="adm-st-dt"
              type="datetime-local"
              required
              value={stStartsAt}
              onChange={(e) => setStStartsAt(e.target.value)}
              className="min-h-[44px] w-full rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="adm-st-base" className="mb-1 block text-xs text-[var(--text-muted)]">
                Base Price (PHP)
              </label>
              <input
                id="adm-st-base"
                type="number"
                required
                value={stBasePhp}
                onChange={(e) => setStBasePhp(e.target.value)}
                className="min-h-[44px] w-full rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="adm-st-vip" className="mb-1 block text-xs text-[var(--text-muted)]">
                VIP Price (PHP)
              </label>
              <input
                id="adm-st-vip"
                type="number"
                required
                value={stVipPhp}
                onChange={(e) => setStVipPhp(e.target.value)}
                className="min-h-[44px] w-full rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
              />
            </div>
          </div>
          {stError && (
            <p role="alert" className="text-xs text-[var(--danger)]">
              {stError}
            </p>
          )}
          <button
            type="submit"
            className="min-h-[44px] w-full rounded bg-[var(--primary)] text-sm font-semibold text-white"
          >
            Save Showtime
          </button>
        </form>
      </ModalDialog>

      {/* Add City Modal */}
      <ModalDialog
        open={cityOpen}
        onClose={() => setCityOpen(false)}
        title="Add City"
        titleId="adm-city-title"
      >
        <form onSubmit={createCity} className="space-y-3">
          <div>
            <label htmlFor="adm-city-name" className="mb-1 block text-xs text-[var(--text-muted)]">
              City Name
            </label>
            <input
              id="adm-city-name"
              type="text"
              required
              value={cityName}
              onChange={(e) => setCityName(e.target.value)}
              placeholder="Quezon City"
              className="min-h-[44px] w-full rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
            />
          </div>
          {locError && (
            <p role="alert" className="text-xs text-[var(--danger)]">
              {locError}
            </p>
          )}
          <button
            type="submit"
            className="min-h-[44px] w-full rounded bg-[var(--primary)] text-sm font-semibold text-white"
          >
            Save City
          </button>
        </form>
      </ModalDialog>

      {/* Add / Edit Cinema Modal */}
      <ModalDialog
        open={cinemaOpen}
        onClose={() => {
          setCinemaOpen(false);
          setEditingCinemaId(null);
        }}
        title={editingCinemaId ? "Edit Cinema Branch" : "Add Cinema Branch"}
        titleId="adm-cinema-title"
      >
        <form onSubmit={saveCinema} className="space-y-3">
          <div>
            <label htmlFor="adm-cinema-city" className="mb-1 block text-xs text-[var(--text-muted)]">
              City
            </label>
            <select
              id="adm-cinema-city"
              value={cinemaCityId}
              onChange={(e) => setCinemaCityId(e.target.value)}
              className="min-h-[44px] w-full rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
            >
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="adm-cinema-name" className="mb-1 block text-xs text-[var(--text-muted)]">
              Cinema Name
            </label>
            <input
              id="adm-cinema-name"
              type="text"
              required
              value={cinemaName}
              onChange={(e) => setCinemaName(e.target.value)}
              placeholder="CineView Mall of Asia"
              className="min-h-[44px] w-full rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="adm-cinema-addr" className="mb-1 block text-xs text-[var(--text-muted)]">
              Address
            </label>
            <input
              id="adm-cinema-addr"
              type="text"
              required
              value={cinemaAddress}
              onChange={(e) => setCinemaAddress(e.target.value)}
              placeholder="Seaside Blvd, Pasay"
              className="min-h-[44px] w-full rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
            />
          </div>
          {locError && (
            <p role="alert" className="text-xs text-[var(--danger)]">
              {locError}
            </p>
          )}
          <button
            type="submit"
            className="min-h-[44px] w-full rounded bg-[var(--primary)] text-sm font-semibold text-white"
          >
            Save Cinema
          </button>
        </form>
      </ModalDialog>

      {/* Add / Edit Hall / Screen Format Modal */}
      <ModalDialog
        open={hallOpen}
        onClose={() => {
          setHallOpen(false);
          setEditingHallId(null);
        }}
        title={editingHallId ? "Edit Auditorium Hall & Format" : "Add Auditorium Hall & Format"}
        titleId="adm-hall-title"
      >
        <form onSubmit={saveHall} className="space-y-3">
          <div>
            <label htmlFor="adm-hall-cinema" className="mb-1 block text-xs text-[var(--text-muted)]">
              Cinema Branch
            </label>
            <select
              id="adm-hall-cinema"
              value={hallCinemaId}
              onChange={(e) => setHallCinemaId(e.target.value)}
              className="min-h-[44px] w-full rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
            >
              {cinemas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="adm-hall-name" className="mb-1 block text-xs text-[var(--text-muted)]">
              Hall Name
            </label>
            <input
              id="adm-hall-name"
              type="text"
              required
              value={hallName}
              onChange={(e) => setHallName(e.target.value)}
              placeholder="Hall 5: Infinity Vision"
              className="min-h-[44px] w-full rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="adm-hall-type" className="mb-1 block text-xs text-[var(--text-muted)]">
              Screen Format
            </label>
            <select
              id="adm-hall-type"
              value={hallScreenType}
              onChange={(e) =>
                setHallScreenType(e.target.value as (typeof SCREEN_TYPES)[number])
              }
              className="min-h-[44px] w-full rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
            >
              {SCREEN_TYPES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label htmlFor="adm-hall-rows" className="mb-1 block text-xs text-[var(--text-muted)]">
                Rows
              </label>
              <input
                id="adm-hall-rows"
                type="number"
                required
                min="2"
                max="14"
                value={hallRows}
                onChange={(e) => setHallRows(e.target.value)}
                className="min-h-[44px] w-full rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="adm-hall-cols" className="mb-1 block text-xs text-[var(--text-muted)]">
                Cols
              </label>
              <input
                id="adm-hall-cols"
                type="number"
                required
                min="4"
                max="16"
                value={hallCols}
                onChange={(e) => setHallCols(e.target.value)}
                className="min-h-[44px] w-full rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="adm-hall-vip" className="mb-1 block text-xs text-[var(--text-muted)]">
                VIP Rows
              </label>
              <input
                id="adm-hall-vip"
                type="text"
                value={hallVipRows}
                onChange={(e) => setHallVipRows(e.target.value)}
                placeholder="F,G"
                className="min-h-[44px] w-full rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 font-mono-code text-sm uppercase"
              />
            </div>
          </div>
          {locError && (
            <p role="alert" className="text-xs text-[var(--danger)]">
              {locError}
            </p>
          )}
          <button
            type="submit"
            className="min-h-[44px] w-full rounded bg-[var(--primary)] text-sm font-semibold text-white"
          >
            Save Hall
          </button>
        </form>
      </ModalDialog>

      {/* Coupon Modal */}
      <ModalDialog
        open={cpOpen}
        onClose={() => {
          setCpOpen(false);
          setEditingCouponId(null);
        }}
        title={editingCouponId ? "Edit Promo Coupon" : "Create Promo Coupon"}
        titleId="adm-cp-title"
      >
        <form onSubmit={saveCoupon} className="space-y-3">
          <div>
            <label htmlFor="adm-cp-code" className="mb-1 block text-xs text-[var(--text-muted)]">
              Code
            </label>
            <input
              id="adm-cp-code"
              type="text"
              required
              value={cpCode}
              onChange={(e) => setCpCode(e.target.value)}
              placeholder="WEEKEND25"
              className="min-h-[44px] w-full rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 font-mono-code text-sm uppercase"
            />
          </div>
          <div>
            <label htmlFor="adm-cp-type" className="mb-1 block text-xs text-[var(--text-muted)]">
              Type
            </label>
            <select
              id="adm-cp-type"
              value={cpType}
              onChange={(e) => setCpType(e.target.value as "percent" | "fixed")}
              className="min-h-[44px] w-full rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
            >
              <option value="percent">Percent Off (%)</option>
              <option value="fixed">Fixed PHP Off</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="adm-cp-val" className="mb-1 block text-xs text-[var(--text-muted)]">
                Value
              </label>
              <input
                id="adm-cp-val"
                type="number"
                required
                min="1"
                value={cpVal}
                onChange={(e) => setCpVal(e.target.value)}
                className="min-h-[44px] w-full rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="adm-cp-min" className="mb-1 block text-xs text-[var(--text-muted)]">
                Min Spend (PHP)
              </label>
              <input
                id="adm-cp-min"
                type="number"
                required
                min="0"
                value={cpMinPhp}
                onChange={(e) => setCpMinPhp(e.target.value)}
                className="min-h-[44px] w-full rounded border border-[var(--border)] bg-[var(--surface-elevated)] px-3 text-sm"
              />
            </div>
          </div>
          {cpError && (
            <p role="alert" className="text-xs text-[var(--danger)]">
              {cpError}
            </p>
          )}
          <button
            type="submit"
            className="min-h-[44px] w-full rounded bg-[var(--primary)] text-sm font-semibold text-white"
          >
            {editingCouponId ? "Update Coupon" : "Create Coupon"}
          </button>
        </form>
      </ModalDialog>
    </div>
  );
}
