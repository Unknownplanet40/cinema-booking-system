import crypto from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady } from "@/db";
import { bookingSeats, bookings, halls, movies, showtimes } from "@/db/schema";
import { getRequestRole, hasPermission } from "@/lib/roles";
import { getSeatTier, isSeatWithinHall } from "@/lib/seats";

const createBookingSchema = z.object({
  showtimeId: z.coerce.number().int().positive(),
  customerName: z.string().trim().min(2, "Customer name is required").max(80),
  customerEmail: z.string().trim().email("Valid email address is required").max(120),
  seatCodes: z.array(z.string().trim().min(2).max(4)).min(1, "Select at least one seat").max(12),
});

function createBookingCode(): string {
  const token = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `MD-${token}`;
}

export async function GET() {
  try {
    const db = await ensureDbReady();
    const rows = await db
      .select({
        id: bookings.id,
        bookingCode: bookings.bookingCode,
        showtimeId: bookings.showtimeId,
        customerName: bookings.customerName,
        customerEmail: bookings.customerEmail,
        issuedByRole: bookings.issuedByRole,
        seatsSummary: bookings.seatsSummary,
        seatCount: bookings.seatCount,
        totalCents: bookings.totalCents,
        status: bookings.status,
        createdAt: bookings.createdAt,
        startsAt: showtimes.startsAt,
        movieTitle: movies.title,
        movieRating: movies.rating,
        movieDurationMin: movies.durationMin,
        hallName: halls.name,
        hallScreenType: halls.screenType,
      })
      .from(bookings)
      .innerJoin(showtimes, eq(bookings.showtimeId, showtimes.id))
      .innerJoin(movies, eq(showtimes.movieId, movies.id))
      .innerJoin(halls, eq(showtimes.hallId, halls.id))
      .orderBy(desc(bookings.id));

    return NextResponse.json({ bookings: rows });
  } catch (err) {
    console.error("GET /api/bookings failed:", err);
    return NextResponse.json({ error: "Failed to load bookings." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const role = await getRequestRole();
    if (!hasPermission(role, "bookings:create")) {
      return NextResponse.json({ error: "Not permitted to issue bookings." }, { status: 403 });
    }

    const body = await request.json();
    const parsed = createBookingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid booking payload." },
        { status: 400 }
      );
    }

    const normalizedSeats = Array.from(
      new Set(parsed.data.seatCodes.map((s) => s.trim().toUpperCase()))
    ).sort();

    const db = await ensureDbReady();
    const [showtimeRow] = await db
      .select({
        id: showtimes.id,
        status: showtimes.status,
        startsAt: showtimes.startsAt,
        basePriceCents: showtimes.basePriceCents,
        vipPriceCents: showtimes.vipPriceCents,
        movieTitle: movies.title,
        movieRating: movies.rating,
        movieDurationMin: movies.durationMin,
        hallName: halls.name,
        hallScreenType: halls.screenType,
        rowsCount: halls.rowsCount,
        colsCount: halls.colsCount,
        vipRows: halls.vipRows,
      })
      .from(showtimes)
      .innerJoin(movies, eq(showtimes.movieId, movies.id))
      .innerJoin(halls, eq(showtimes.hallId, halls.id))
      .where(eq(showtimes.id, parsed.data.showtimeId));

    if (!showtimeRow) {
      return NextResponse.json({ error: "Showtime not found." }, { status: 404 });
    }
    if (showtimeRow.status !== "scheduled") {
      return NextResponse.json(
        { error: "Tickets cannot be issued for a cancelled or completed showtime." },
        { status: 400 }
      );
    }

    for (const seatCode of normalizedSeats) {
      if (!isSeatWithinHall(seatCode, showtimeRow.rowsCount, showtimeRow.colsCount)) {
        return NextResponse.json(
          { error: `Seat ${seatCode} is outside ${showtimeRow.hallName} dimensions.` },
          { status: 400 }
        );
      }
    }

    const seatItems = normalizedSeats.map((code) => {
      const tier = getSeatTier(code, showtimeRow.vipRows);
      const priceCents =
        tier === "vip" ? showtimeRow.vipPriceCents : showtimeRow.basePriceCents;
      return { seatCode: code, seatTier: tier, priceCents };
    });

    const totalCents = seatItems.reduce((sum, item) => sum + item.priceCents, 0);
    const seatsSummary = normalizedSeats.join(", ");
    const bookingCode = createBookingCode();

    const result = await db.transaction(async (tx) => {
      const alreadyTaken = await tx
        .select({ seatCode: bookingSeats.seatCode })
        .from(bookingSeats)
        .where(
          and(
            eq(bookingSeats.showtimeId, showtimeRow.id),
            inArray(bookingSeats.seatCode, normalizedSeats)
          )
        );

      if (alreadyTaken.length > 0) {
        return {
          conflictSeats: alreadyTaken.map((s) => s.seatCode),
          booking: null,
        };
      }

      const [createdBooking] = await tx
        .insert(bookings)
        .values({
          bookingCode,
          showtimeId: showtimeRow.id,
          customerName: parsed.data.customerName,
          customerEmail: parsed.data.customerEmail,
          issuedByRole: role,
          seatsSummary,
          seatCount: seatItems.length,
          totalCents,
          status: "confirmed",
        })
        .returning();

      await tx.insert(bookingSeats).values(
        seatItems.map((s) => ({
          bookingId: createdBooking.id,
          showtimeId: showtimeRow.id,
          seatCode: s.seatCode,
          seatTier: s.seatTier,
          priceCents: s.priceCents,
        }))
      );

      return {
        conflictSeats: [],
        booking: {
          ...createdBooking,
          startsAt: showtimeRow.startsAt,
          movieTitle: showtimeRow.movieTitle,
          movieRating: showtimeRow.movieRating,
          movieDurationMin: showtimeRow.movieDurationMin,
          hallName: showtimeRow.hallName,
          hallScreenType: showtimeRow.hallScreenType,
        },
      };
    });

    if (result.conflictSeats.length > 0) {
      return NextResponse.json(
        {
          error: `Seat(s) already booked: ${result.conflictSeats.join(", ")}.`,
          conflictSeats: result.conflictSeats,
        },
        { status: 409 }
      );
    }

    return NextResponse.json({ booking: result.booking }, { status: 201 });
  } catch (err) {
    const msg =
      err instanceof Error
        ? `${err.message} ${(err.cause as Error | undefined)?.message ?? ""}`
        : "";
    if (msg.includes("UNIQUE constraint failed")) {
      return NextResponse.json(
        { error: "One or more selected seats were just booked by another operator." },
        { status: 409 }
      );
    }
    console.error("POST /api/bookings failed:", err);
    return NextResponse.json({ error: "Failed to issue booking." }, { status: 500 });
  }
}
