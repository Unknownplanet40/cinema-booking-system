import { asc, count, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady } from "@/db";
import { bookingSeats, cinemas, cities, halls, movies, showtimes } from "@/db/schema";
import { getRequestRole, hasPermission } from "@/lib/roles";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const movieId = Number(id);
    if (!Number.isInteger(movieId) || movieId <= 0) {
      return NextResponse.json({ error: "Invalid movie ID." }, { status: 400 });
    }

    const db = await ensureDbReady();
    const [movie] = await db.select().from(movies).where(eq(movies.id, movieId));
    if (!movie) {
      return NextResponse.json({ error: "Movie not found." }, { status: 404 });
    }

    const movieShowtimes = await db
      .select({
        id: showtimes.id,
        movieId: showtimes.movieId,
        hallId: showtimes.hallId,
        startsAt: showtimes.startsAt,
        basePriceCents: showtimes.basePriceCents,
        vipPriceCents: showtimes.vipPriceCents,
        status: showtimes.status,
        hallName: halls.name,
        hallScreenType: halls.screenType,
        hallRowsCount: halls.rowsCount,
        hallColsCount: halls.colsCount,
        hallVipRows: halls.vipRows,
        cinemaId: cinemas.id,
        cinemaName: cinemas.name,
        cinemaAddress: cinemas.address,
        cityId: cities.id,
        cityName: cities.name,
      })
      .from(showtimes)
      .innerJoin(halls, eq(showtimes.hallId, halls.id))
      .innerJoin(cinemas, eq(halls.cinemaId, cinemas.id))
      .innerJoin(cities, eq(cinemas.cityId, cities.id))
      .where(eq(showtimes.movieId, movieId))
      .orderBy(asc(showtimes.startsAt));

    const seatCounts = await db
      .select({
        showtimeId: bookingSeats.showtimeId,
        bookedCount: count(bookingSeats.id),
      })
      .from(bookingSeats)
      .groupBy(bookingSeats.showtimeId);

    const bookedMap = new Map<number, number>(
      seatCounts.map((s) => [s.showtimeId, Number(s.bookedCount)])
    );

    const enriched = movieShowtimes
      .filter((s) => s.status === "scheduled")
      .map((s) => {
        const totalSeats = s.hallRowsCount * s.hallColsCount;
        const bookedSeats = bookedMap.get(s.id) ?? 0;
        return {
          ...s,
          totalSeats,
          bookedSeats,
          availableSeats: Math.max(0, totalSeats - bookedSeats),
        };
      });

    return NextResponse.json({ movie, showtimes: enriched });
  } catch (err) {
    console.error("GET /api/movies/[id] failed:", err);
    return NextResponse.json({ error: "Failed to load movie." }, { status: 500 });
  }
}

const updateMovieSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  genre: z.string().trim().min(1).max(60).optional(),
  language: z.string().trim().min(1).max(40).optional(),
  durationMin: z.coerce.number().int().min(30).max(360).optional(),
  rating: z.enum(["G", "PG", "PG-13", "R"]).optional(),
  director: z.string().trim().min(1).max(100).optional(),
  synopsis: z.string().trim().min(10).max(600).optional(),
  posterUrl: z.string().trim().url().optional().or(z.literal("")).nullable(),
  backdropUrl: z.string().trim().url().optional().or(z.literal("")).nullable(),
  trailerKey: z.string().trim().max(40).optional().or(z.literal("")).nullable(),
  status: z.enum(["now_showing", "coming_soon", "archived"]).optional(),
  releaseDate: z.string().trim().min(4).max(32).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const role = await getRequestRole();
    if (!role) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    if (!hasPermission(role, "movies:write")) {
      return NextResponse.json({ error: "Manager or Admin role required." }, { status: 403 });
    }

    const { id } = await context.params;
    const movieId = Number(id);
    if (!Number.isInteger(movieId) || movieId <= 0) {
      return NextResponse.json({ error: "Invalid movie ID." }, { status: 400 });
    }

    const body = await request.json();
    const parsed = updateMovieSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid movie update." },
        { status: 400 }
      );
    }

    const db = await ensureDbReady();
    const [updated] = await db
      .update(movies)
      .set({
        ...parsed.data,
        ...(parsed.data.posterUrl !== undefined
          ? { posterUrl: parsed.data.posterUrl || null }
          : {}),
        ...(parsed.data.backdropUrl !== undefined
          ? { backdropUrl: parsed.data.backdropUrl || null }
          : {}),
        ...(parsed.data.trailerKey !== undefined
          ? { trailerKey: parsed.data.trailerKey || null }
          : {}),
      })
      .where(eq(movies.id, movieId))
      .returning();

    if (!updated) return NextResponse.json({ error: "Movie not found." }, { status: 404 });
    return NextResponse.json({ movie: updated });
  } catch (err) {
    console.error("PATCH /api/movies/[id] failed:", err);
    return NextResponse.json({ error: "Failed to update movie." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const role = await getRequestRole();
    if (!role) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    if (!hasPermission(role, "movies:write")) {
      return NextResponse.json({ error: "Manager or Admin role required." }, { status: 403 });
    }

    const { id } = await context.params;
    const movieId = Number(id);
    if (!Number.isInteger(movieId) || movieId <= 0) {
      return NextResponse.json({ error: "Invalid movie ID." }, { status: 400 });
    }

    const db = await ensureDbReady();
    const [deleted] = await db.delete(movies).where(eq(movies.id, movieId)).returning();
    if (!deleted) return NextResponse.json({ error: "Movie not found." }, { status: 404 });
    return NextResponse.json({ deletedId: deleted.id });
  } catch (err) {
    console.error("DELETE /api/movies/[id] failed:", err);
    return NextResponse.json({ error: "Failed to delete movie." }, { status: 500 });
  }
}
