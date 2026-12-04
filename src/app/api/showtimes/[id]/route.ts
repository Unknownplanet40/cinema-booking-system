import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady } from "@/db";
import { bookingSeats, halls, movies, showtimes } from "@/db/schema";
import { getRequestRole, hasPermission } from "@/lib/roles";

const updateShowtimeSchema = z.object({
  status: z.enum(["scheduled", "cancelled", "completed"]).optional(),
  basePriceCents: z.coerce.number().int().min(100).max(50000).optional(),
  vipPriceCents: z.coerce.number().int().min(100).max(50000).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const showtimeId = Number(id);
    if (!Number.isInteger(showtimeId) || showtimeId <= 0) {
      return NextResponse.json({ error: "Invalid showtime ID." }, { status: 400 });
    }

    const db = await ensureDbReady();
    const [row] = await db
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
        movieDirector: movies.director,
        movieSynopsis: movies.synopsis,
        moviePosterTone: movies.posterTone,
        hallName: halls.name,
        hallScreenType: halls.screenType,
        hallRowsCount: halls.rowsCount,
        hallColsCount: halls.colsCount,
        hallVipRows: halls.vipRows,
      })
      .from(showtimes)
      .innerJoin(movies, eq(showtimes.movieId, movies.id))
      .innerJoin(halls, eq(showtimes.hallId, halls.id))
      .where(eq(showtimes.id, showtimeId));

    if (!row) {
      return NextResponse.json({ error: "Showtime not found." }, { status: 404 });
    }

    const taken = await db
      .select({ seatCode: bookingSeats.seatCode })
      .from(bookingSeats)
      .where(eq(bookingSeats.showtimeId, showtimeId));

    const occupiedSeats = taken.map((t) => t.seatCode);
    const totalSeats = row.hallRowsCount * row.hallColsCount;

    return NextResponse.json({
      showtime: {
        ...row,
        totalSeats,
        bookedSeats: occupiedSeats.length,
        availableSeats: Math.max(0, totalSeats - occupiedSeats.length),
      },
      occupiedSeats,
    });
  } catch (err) {
    console.error("GET /api/showtimes/[id] failed:", err);
    return NextResponse.json({ error: "Failed to load showtime." }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const role = await getRequestRole();
    if (!hasPermission(role, "showtimes:write")) {
      return NextResponse.json(
        { error: "Manager or Admin role required to update showtimes." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const showtimeId = Number(id);
    if (!Number.isInteger(showtimeId) || showtimeId <= 0) {
      return NextResponse.json({ error: "Invalid showtime ID." }, { status: 400 });
    }

    const body = await request.json();
    const parsed = updateShowtimeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid showtime update." },
        { status: 400 }
      );
    }

    const db = await ensureDbReady();
    const [updated] = await db
      .update(showtimes)
      .set(parsed.data)
      .where(eq(showtimes.id, showtimeId))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Showtime not found." }, { status: 404 });
    }

    return NextResponse.json({ showtime: updated });
  } catch (err) {
    console.error("PATCH /api/showtimes/[id] failed:", err);
    return NextResponse.json({ error: "Failed to update showtime." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const role = await getRequestRole();
    if (!hasPermission(role, "showtimes:write")) {
      return NextResponse.json(
        { error: "Manager or Admin role required to delete showtimes." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const showtimeId = Number(id);
    if (!Number.isInteger(showtimeId) || showtimeId <= 0) {
      return NextResponse.json({ error: "Invalid showtime ID." }, { status: 400 });
    }

    const db = await ensureDbReady();
    const [deleted] = await db
      .delete(showtimes)
      .where(eq(showtimes.id, showtimeId))
      .returning();

    if (!deleted) {
      return NextResponse.json({ error: "Showtime not found." }, { status: 404 });
    }

    return NextResponse.json({ deletedId: deleted.id });
  } catch (err) {
    console.error("DELETE /api/showtimes/[id] failed:", err);
    return NextResponse.json({ error: "Failed to delete showtime." }, { status: 500 });
  }
}
