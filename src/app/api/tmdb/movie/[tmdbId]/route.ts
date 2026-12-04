import { NextResponse } from "next/server";
import { getTmdbMovieDetails, isTmdbConfigured } from "@/lib/tmdb";

export async function GET(
  _request: Request,
  context: { params: Promise<{ tmdbId: string }> }
) {
  try {
    if (!isTmdbConfigured()) {
      return NextResponse.json({ error: "TMDB credentials are not configured." }, { status: 400 });
    }
    const { tmdbId } = await context.params;
    const id = Number(tmdbId);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "Invalid TMDB movie ID." }, { status: 400 });
    }
    const movie = await getTmdbMovieDetails(id);
    return NextResponse.json({ movie });
  } catch (err) {
    console.error("GET /api/tmdb/movie/[tmdbId] failed:", err);
    return NextResponse.json({ error: "Failed to load movie details from TMDB." }, { status: 502 });
  }
}
