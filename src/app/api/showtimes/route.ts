import { asc, count, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady } from "@/db";
import { bookingSeats, cinemas, cities, halls, movies, showtimes } from "@/db/schema";
import { getRequestRole, hasPermission } from "@/lib/roles";

const createShowtimeSchema = z.object({
  movieId: z.coerce.number().int().positive(),
  hallId: z.coerce.number().int().positive(),
  startsAt: z.string().trim().min(10, "Start date and time is required"),
  basePriceCents: z.coerce.number().int().min(1000).max(500000),
  vipPriceCents: z.coerce.number().int().min(1000).max(500000),
});

export async function GET() {
  try {
    const db = await ensureDbReady();
    const rows = await db
      .select({
        id: showtimes.id,
        movieId: showtimes.movieId,
        hallId: showtimes.hallId,
        startsAt: showtimes.startsAt,
        basePriceCents: showtimes.basePriceCents,
        vipPriceCents: showtimes.vipPriceCents,
        status: showtimes.status,
        movieTitle: movies.title,
        movieGenre: movies.genre,
        movieDurationMin: movies.durationMin,
        movieRating: movies.rating,
        hallName: halls.name,
        hallScreenType: halls.screenType,
        hallRowsCount: halls.rowsCount,
        hallColsCount: halls.colsCount,
        hallVipRows: halls.vipRows,
        cinemaId: cinemas.id,
        cinemaName: cinemas.name,
        cityId: cities.id,
        cityName: cities.name,
      })
      .from(showtimes)
      .innerJoin(movies, eq(showtimes.movieId, movies.id))
      .innerJoin(halls, eq(showtimes.hallId, halls.id))
      .innerJoin(cinemas, eq(halls.cinemaId, cinemas.id))
      .innerJoin(cities, eq(cinemas.cityId, cities.id))
      .orderBy(asc(showtimes.startsAt));

    const bookedCounts = await db
      .select({
        showtimeId: bookingSeats.showtimeId,
        bookedCount: count(bookingSeats.id),
      })
      .from(bookingSeats)
      .groupBy(bookingSeats.showtimeId);

    const bookedMap = new Map<number, number>(
      bookedCounts.map((b) => [b.showtimeId, Number(b.bookedCount)])
    );

    const enriched = rows.map((row) => {
      const totalSeats = row.hallRowsCount * row.hallColsCount;
      const bookedSeats = bookedMap.get(row.id) ?? 0;
      return {
        ...row,
        totalSeats,
        bookedSeats,
        availableSeats: Math.max(0, totalSeats - bookedSeats),
      };
    });

    return NextResponse.json({ showtimes: enriched });
  } catch (err) {
    console.error("GET /api/showtimes failed:", err);
    return NextResponse.json({ error: "Failed to load showtimes." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const role = await getRequestRole();
    if (!role) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    if (!hasPermission(role, "showtimes:write")) {
      return NextResponse.json({ error: "Manager or Admin role required." }, { status: 403 });
    }

    const body = await request.json();
    const parsed = createShowtimeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid showtime payload." },
        { status: 400 }
      );
    }

    const startDate = new Date(parsed.data.startsAt);
    if (Number.isNaN(startDate.getTime())) {
      return NextResponse.json({ error: "Invalid start timestamp." }, { status: 400 });
    }

    const db = await ensureDbReady();
    const [movie] = await db.select().from(movies).where(eq(movies.id, parsed.data.movieId));
    if (!movie) return NextResponse.json({ error: "Movie not found." }, { status: 404 });

    const [hall] = await db.select().from(halls).where(eq(halls.id, parsed.data.hallId));
    if (!hall) return NextResponse.json({ error: "Hall not found." }, { status: 404 });

    const bufferMs = 15 * 60 * 1000;
    const newStartMs = startDate.getTime();
    const newEndMs = newStartMs + movie.durationMin * 60 * 1000 + bufferMs;

    const existingInHall = await db
      .select({
        startsAt: showtimes.startsAt,
        status: showtimes.status,
        movieTitle: movies.title,
        durationMin: movies.durationMin,
      })
      .from(showtimes)
      .innerJoin(movies, eq(showtimes.movieId, movies.id))
      .where(eq(showtimes.hallId, parsed.data.hallId));

    for (const existing of existingInHall) {
      if (existing.status === "cancelled") continue;
      const exStartMs = new Date(existing.startsAt).getTime();
      const exEndMs = exStartMs + existing.durationMin * 60 * 1000 + bufferMs;
      if (newStartMs < exEndMs && exStartMs < newEndMs) {
        return NextResponse.json(
          { error: `Hall conflict: overlaps with "${existing.movieTitle}" (15-min buffer).` },
          { status: 409 }
        );
      }
    }

    const [created] = await db
      .insert(showtimes)
      .values({
        movieId: parsed.data.movieId,
        hallId: parsed.data.hallId,
        startsAt: parsed.data.startsAt,
        basePriceCents: parsed.data.basePriceCents,
        vipPriceCents: parsed.data.vipPriceCents,
        status: "scheduled",
      })
      .returning();

    return NextResponse.json({ showtime: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/showtimes failed:", err);
    return NextResponse.json({ error: "Failed to schedule showtime." }, { status: 500 });
  }
}
