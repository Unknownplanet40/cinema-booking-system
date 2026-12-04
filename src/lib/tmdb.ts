const TMDB_API_BASE = "https://api.themoviedb.org/3";
const TMDB_POSTER_BASE = "https://image.tmdb.org/t/p/w500";
const TMDB_BACKDROP_BASE = "https://image.tmdb.org/t/p/w1280";

export type TmdbSearchResult = {
  tmdbId: number;
  title: string;
  releaseDate: string;
  overview: string;
  posterUrl: string | null;
};

export type TmdbMovieImportPayload = {
  tmdbId: number;
  title: string;
  genre: string;
  language: string;
  durationMin: number;
  rating: "G" | "PG" | "PG-13" | "R";
  director: string;
  synopsis: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  trailerKey: string | null;
  releaseDate: string;
};

export function isTmdbConfigured(): boolean {
  return Boolean(process.env.TMDB_ACCESS_TOKEN || process.env.TMDB_API_KEY);
}

async function tmdbFetch<T>(pathname: string, params: Record<string, string> = {}): Promise<T> {
  const accessToken = process.env.TMDB_ACCESS_TOKEN;
  const apiKey = process.env.TMDB_API_KEY;
  if (!accessToken && !apiKey) {
    throw new Error("TMDB credentials are not configured.");
  }

  const url = new URL(`${TMDB_API_BASE}${pathname}`);
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }
  const headers: Record<string, string> = { Accept: "application/json" };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  } else if (apiKey) {
    url.searchParams.set("api_key", apiKey);
  }

  const res = await fetch(url.toString(), { headers, cache: "no-store" });
  if (!res.ok) {
    throw new Error(`TMDB request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

type TmdbListResponse = {
  results?: {
    id: number;
    title?: string;
    release_date?: string;
    overview?: string;
    poster_path?: string | null;
  }[];
};

function mapListResults(data: TmdbListResponse): TmdbSearchResult[] {
  return (data.results ?? []).slice(0, 12).map((item) => ({
    tmdbId: item.id,
    title: item.title ?? "Untitled",
    releaseDate: item.release_date || new Date().toISOString().slice(0, 10),
    overview: item.overview || "No synopsis provided.",
    posterUrl: item.poster_path ? `${TMDB_POSTER_BASE}${item.poster_path}` : null,
  }));
}

export async function searchTmdbMovies(query: string): Promise<TmdbSearchResult[]> {
  const trimmed = query.trim();
  const endpoint = trimmed ? "/search/movie" : "/movie/now_playing";
  const params: Record<string, string> = { language: "en-US", page: "1" };
  if (trimmed) {
    params.query = trimmed;
    params.include_adult = "false";
  }
  const data = await tmdbFetch<TmdbListResponse>(endpoint, params);
  return mapListResults(data);
}

type TmdbDetailResponse = {
  id: number;
  title?: string;
  runtime?: number | null;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  original_language?: string;
  genres?: { id: number; name: string }[];
  credits?: {
    crew?: { job?: string; name?: string }[];
  };
  videos?: {
    results?: { site?: string; type?: string; key?: string }[];
  };
  release_dates?: {
    results?: {
      iso_3166_1?: string;
      release_dates?: { certification?: string }[];
    }[];
  };
};

function mapCertification(raw: string | undefined): "G" | "PG" | "PG-13" | "R" {
  if (raw === "G" || raw === "PG" || raw === "PG-13" || raw === "R") return raw;
  if (raw === "NC-17") return "R";
  return "PG-13";
}

function mapLanguageName(code: string | undefined): string {
  switch (code) {
    case "en":
      return "English";
    case "ja":
      return "Japanese";
    case "ko":
      return "Korean";
    case "tl":
      return "Filipino";
    case "es":
      return "Spanish";
    case "fr":
      return "French";
    default:
      return code ? code.toUpperCase() : "English";
  }
}

export async function getTmdbMovieDetails(tmdbId: number): Promise<TmdbMovieImportPayload> {
  const data = await tmdbFetch<TmdbDetailResponse>(`/movie/${tmdbId}`, {
    append_to_response: "credits,release_dates,videos",
    language: "en-US",
  });

  const director =
    data.credits?.crew?.find((member) => member.job === "Director")?.name || "Unknown Director";
  const usRelease = data.release_dates?.results?.find((r) => r.iso_3166_1 === "US");
  const cert = usRelease?.release_dates?.find((d) => Boolean(d.certification))?.certification;
  const genre = data.genres?.[0]?.name || "Drama";
  const runtime =
    data.runtime && data.runtime >= 30 && data.runtime <= 360 ? data.runtime : 120;
  const ytVideos = (data.videos?.results ?? []).filter((v) => v.site === "YouTube" && v.key);
  const trailer =
    ytVideos.find((v) => v.type === "Trailer")?.key ?? ytVideos[0]?.key ?? null;

  return {
    tmdbId: data.id,
    title: data.title || "Untitled",
    genre,
    language: mapLanguageName(data.original_language),
    durationMin: runtime,
    rating: mapCertification(cert),
    director,
    synopsis: (data.overview || "Synopsis pending from distributor.").slice(0, 580),
    posterUrl: data.poster_path ? `${TMDB_POSTER_BASE}${data.poster_path}` : null,
    backdropUrl: data.backdrop_path ? `${TMDB_BACKDROP_BASE}${data.backdrop_path}` : null,
    trailerKey: trailer,
    releaseDate: data.release_date || new Date().toISOString().slice(0, 10),
  };
}
