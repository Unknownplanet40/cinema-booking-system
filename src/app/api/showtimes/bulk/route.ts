import { eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady } from "@/db";
import { halls, movies, showtimes } from "@/db/schema";
import { getRequestRole, hasPermission } from "@/lib/roles";

const bulkShowtimeSchema = z.object({
  movieId: z.coerce.number().int().positive(),
  hallIds: z.array(z.coerce.number().int().positive()).min(1, "Select at least one hall"),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Start date must be YYYY-MM-DD"),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "End date must be YYYY-MM-DD"),
  times: z.array(z.string().regex(/^\d{2}:\d{2}$/, "Time must be HH:MM")).min(1, "Select at least one time"),
  basePriceCents: z.coerce.number().int().min(1000).max(500000),
  vipPriceCents: z.coerce.number().int().min(1000).max(500000),
});

function expandDateRange(startDate: string, endDate: string): string[] {
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return [];
  }
  const dates: string[] = [];
  const cursor = new Date(start);
  while (cursor <= end && dates.length < 31) {
    const yyyy = cursor.getFullYear();
    const mm = String(cursor.getMonth() + 1).padStart(2, "0");
    const dd = String(cursor.getDate()).padStart(2, "0");
    dates.push(`${yyyy}-${mm}-${dd}`);
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}

export async function POST(request: Request) {
  try {
    const role = await getRequestRole();
    if (!role) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    if (!hasPermission(role, "showtimes:write")) {
      return NextResponse.json({ error: "Manager or Admin role required." }, { status: 403 });
    }

    const body = await request.json();
    const parsed = bulkShowtimeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid bulk schedule payload." },
        { status: 400 }
      );
    }

    const dates = expandDateRange(parsed.data.startDate, parsed.data.endDate);
    if (dates.length === 0) {
      return NextResponse.json(
        { error: "End date must be on or after start date (max 31 days)." },
        { status: 400 }
      );
    }

    const db = await ensureDbReady();
    const [movie] = await db
      .select()
      .from(movies)
      .where(eq(movies.id, parsed.data.movieId));
    if (!movie) {
      return NextResponse.json({ error: "Movie not found." }, { status: 404 });
    }

    const validHalls = await db
      .select({ id: halls.id })
      .from(halls)
      .where(inArray(halls.id, parsed.data.hallIds));
    const validHallSet = new Set(validHalls.map((h) => h.id));
    if (validHallSet.size === 0) {
      return NextResponse.json({ error: "No valid halls selected." }, { status: 400 });
    }

    const existingRows = await db
      .select({
        hallId: showtimes.hallId,
        startsAt: showtimes.startsAt,
        status: showtimes.status,
        durationMin: movies.durationMin,
      })
      .from(showtimes)
      .innerJoin(movies, eq(showtimes.movieId, movies.id))
      .where(inArray(showtimes.hallId, Array.from(validHallSet)));

    const bufferMs = 15 * 60 * 1000;
    const intervalsByHall = new Map<number, { start: number; end: number }[]>();
    for (const row of existingRows) {
      if (row.status !== "scheduled") continue;
      const start = new Date(row.startsAt).getTime();
      if (Number.isNaN(start)) continue;
      const end = start + row.durationMin * 60 * 1000 + bufferMs;
      const list = intervalsByHall.get(row.hallId) ?? [];
      list.push({ start, end });
      intervalsByHall.set(row.hallId, list);
    }

    const toInsert: {
      movieId: number;
      hallId: number;
      startsAt: string;
      basePriceCents: number;
      vipPriceCents: number;
      status: "scheduled";
    }[] = [];
    let skippedCount = 0;

    const uniqueTimes = Array.from(new Set(parsed.data.times)).sort();
    for (const dateStr of dates) {
      for (const timeStr of uniqueTimes) {
        const startsAt = `${dateStr}T${timeStr}:00`;
        const slotStart = new Date(startsAt).getTime();
        if (Number.isNaN(slotStart)) continue;
        const slotEnd = slotStart + movie.durationMin * 60 * 1000 + bufferMs;

        for (const hallId of validHallSet) {
          const hallIntervals = intervalsByHall.get(hallId) ?? [];
          const overlaps = hallIntervals.some(
            (iv) => slotStart < iv.end && slotEnd > iv.start
          );
          if (overlaps) {
            skippedCount++;
            continue;
          }
          hallIntervals.push({ start: slotStart, end: slotEnd });
          intervalsByHall.set(hallId, hallIntervals);
          toInsert.push({
            movieId: movie.id,
            hallId,
            startsAt,
            basePriceCents: parsed.data.basePriceCents,
            vipPriceCents: parsed.data.vipPriceCents,
            status: "scheduled",
          });
        }
      }
    }

    if (toInsert.length > 0) {
      await db.insert(showtimes).values(toInsert);
    }

    return NextResponse.json(
      { createdCount: toInsert.length, skippedCount },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/showtimes/bulk failed:", err);
    return NextResponse.json(
      { error: "Failed to bulk schedule showtimes." },
      { status: 500 }
    );
  }
}
