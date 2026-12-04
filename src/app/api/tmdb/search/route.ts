import { NextResponse } from "next/server";
import { isTmdbConfigured, searchTmdbMovies } from "@/lib/tmdb";

export async function GET(request: Request) {
  try {
    if (!isTmdbConfigured()) {
      return NextResponse.json({ configured: false, results: [] });
    }
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("q") ?? "";
    const results = await searchTmdbMovies(query);
    return NextResponse.json({ configured: true, results });
  } catch (err) {
    console.error("GET /api/tmdb/search failed:", err);
    return NextResponse.json({ error: "Failed to query TMDB catalog." }, { status: 502 });
  }
}
