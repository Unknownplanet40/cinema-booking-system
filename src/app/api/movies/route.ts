import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady } from "@/db";
import { movies } from "@/db/schema";
import { getRequestRole, hasPermission } from "@/lib/roles";
import { slugifyTitle } from "@/lib/seats";

const createMovieSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(120),
  genre: z.string().trim().min(1, "Genre is required").max(60),
  language: z.string().trim().min(1).max(40).default("English"),
  durationMin: z.coerce.number().int().min(30).max(360),
  rating: z.enum(["G", "PG", "PG-13", "R"]),
  director: z.string().trim().min(1, "Director is required").max(100),
  synopsis: z.string().trim().min(10, "Synopsis must be at least 10 characters").max(600),
  posterTone: z
    .enum(["amber", "crimson", "teal", "slate", "emerald", "indigo"])
    .default("amber"),
  posterUrl: z.string().trim().url().optional().or(z.literal("")),
  backdropUrl: z.string().trim().url().optional().or(z.literal("")),
  trailerKey: z.string().trim().max(40).optional().or(z.literal("")),
  tmdbId: z.coerce.number().int().positive().optional().nullable(),
  status: z.enum(["now_showing", "coming_soon", "archived"]).default("now_showing"),
  releaseDate: z.string().trim().min(4).max(32),
});

export async function GET() {
  try {
    const db = await ensureDbReady();
    const list = await db.select().from(movies).orderBy(desc(movies.id));
    return NextResponse.json({ movies: list });
  } catch (err) {
    console.error("GET /api/movies failed:", err);
    return NextResponse.json({ error: "Failed to load movies." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const role = await getRequestRole();
    if (!role) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    if (!hasPermission(role, "movies:write")) {
      return NextResponse.json({ error: "Manager or Admin role required." }, { status: 403 });
    }

    const body = await request.json();
    const parsed = createMovieSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid movie payload." },
        { status: 400 }
      );
    }

    const db = await ensureDbReady();
    const baseSlug = slugifyTitle(parsed.data.title) || `film-${Date.now()}`;
    const existing = await db
      .select({ id: movies.id })
      .from(movies)
      .where(eq(movies.slug, baseSlug));
    const slug = existing.length > 0 ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

    const [created] = await db
      .insert(movies)
      .values({
        ...parsed.data,
        posterUrl: parsed.data.posterUrl || null,
        backdropUrl: parsed.data.backdropUrl || null,
        trailerKey: parsed.data.trailerKey || null,
        tmdbId: parsed.data.tmdbId ?? null,
        slug,
      })
      .returning();

    return NextResponse.json({ movie: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/movies failed:", err);
    return NextResponse.json({ error: "Failed to create movie." }, { status: 500 });
  }
}
