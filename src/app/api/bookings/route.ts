import crypto from "node:crypto";
import { and, desc, eq, inArray, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady } from "@/db";
import {
  bookingSeats,
  bookingSnacks,
  bookings,
  cinemas,
  cities,
  coupons,
  halls,
  movies,
  showtimes,
  snacks,
} from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/roles";
import { getSeatTier, isSeatWithinHall } from "@/lib/seats";

const createBookingSchema = z.object({
  showtimeId: z.coerce.number().int().positive(),
  customerName: z.string().trim().min(2).max(80).optional(),
  customerEmail: z.string().trim().email().max(120).optional(),
  seatCodes: z.array(z.string().trim().min(2).max(4)).min(1).max(12),
  snacks: z
    .array(
      z.object({
        snackId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().int().min(1).max(20),
      })
    )
    .default([]),
  couponCode: z.string().trim().max(24).optional().or(z.literal("")),
  paymentMethod: z.enum(["card", "cash", "ewallet"]).default("card"),
});

function createBookingCode(): string {
  const token = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `CV-${token}`;
}

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const db = await ensureDbReady();
    const baseQuery = db
      .select({
        id: bookings.id,
        bookingCode: bookings.bookingCode,
        showtimeId: bookings.showtimeId,
        userId: bookings.userId,
        customerName: bookings.customerName,
        customerEmail: bookings.customerEmail,
        issuedByRole: bookings.issuedByRole,
        seatsSummary: bookings.seatsSummary,
        seatCount: bookings.seatCount,
        ticketsTotalCents: bookings.ticketsTotalCents,
        snacksTotalCents: bookings.snacksTotalCents,
        discountCents: bookings.discountCents,
        totalCents: bookings.totalCents,
        couponCode: bookings.couponCode,
        paymentMethod: bookings.paymentMethod,
        status: bookings.status,
        refundedCents: bookings.refundedCents,
        createdAt: bookings.createdAt,
        startsAt: showtimes.startsAt,
        movieTitle: movies.title,
        movieRating: movies.rating,
        movieDurationMin: movies.durationMin,
        movieStatus: movies.status,
        movieReleaseDate: movies.releaseDate,
        hallName: halls.name,
        hallScreenType: halls.screenType,
        cinemaName: cinemas.name,
        cityName: cities.name,
      })
      .from(bookings)
      .innerJoin(showtimes, eq(bookings.showtimeId, showtimes.id))
      .innerJoin(movies, eq(showtimes.movieId, movies.id))
      .innerJoin(halls, eq(showtimes.hallId, halls.id))
      .innerJoin(cinemas, eq(halls.cinemaId, cinemas.id))
      .innerJoin(cities, eq(cinemas.cityId, cities.id));

    const rows = hasPermission(user.role, "bookings:view_all")
      ? await baseQuery.orderBy(desc(bookings.id))
      : await baseQuery
          .where(or(eq(bookings.userId, user.id), eq(bookings.customerEmail, user.email)))
          .orderBy(desc(bookings.id));

    const allSnacks = await db.select().from(bookingSnacks);
    const snacksByBooking = new Map<number, typeof allSnacks>();
    for (const s of allSnacks) {
      const list = snacksByBooking.get(s.bookingId) ?? [];
      list.push(s);
      snacksByBooking.set(s.bookingId, list);
    }

    const enriched = rows.map((r) => ({
      ...r,
      snacks: snacksByBooking.get(r.id) ?? [],
    }));

    return NextResponse.json({ bookings: enriched });
  } catch (err) {
    console.error("GET /api/bookings failed:", err);
    return NextResponse.json({ error: "Failed to load bookings." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Please sign in or create an account to complete your booking." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const parsed = createBookingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid booking payload." },
        { status: 400 }
      );
    }

    const isStaff = user.role !== "customer";
    const customerName = isStaff && parsed.data.customerName ? parsed.data.customerName : user.name;
    const customerEmail = (
      isStaff && parsed.data.customerEmail ? parsed.data.customerEmail : user.email
    ).toLowerCase();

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
        movieStatus: movies.status,
        movieReleaseDate: movies.releaseDate,
        hallName: halls.name,
        hallScreenType: halls.screenType,
        rowsCount: halls.rowsCount,
        colsCount: halls.colsCount,
        vipRows: halls.vipRows,
        cinemaName: cinemas.name,
        cityName: cities.name,
      })
      .from(showtimes)
      .innerJoin(movies, eq(showtimes.movieId, movies.id))
      .innerJoin(halls, eq(showtimes.hallId, halls.id))
      .innerJoin(cinemas, eq(halls.cinemaId, cinemas.id))
      .innerJoin(cities, eq(cinemas.cityId, cities.id))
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
    const todayIso = new Date().toISOString().slice(0, 10);
    if (showtimeRow.movieStatus !== "now_showing") {
      return NextResponse.json(
        { error: "Bookings are not open until this movie is marked Now Showing." },
        { status: 400 }
      );
    }
    if (
      /^\d{4}-\d{2}-\d{2}$/.test(showtimeRow.movieReleaseDate) &&
      showtimeRow.movieReleaseDate > todayIso
    ) {
      return NextResponse.json(
        { error: `Booking opens on release date (${showtimeRow.movieReleaseDate}).` },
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
      const priceCents = tier === "vip" ? showtimeRow.vipPriceCents : showtimeRow.basePriceCents;
      return { seatCode: code, seatTier: tier, priceCents };
    });
    const ticketsTotalCents = seatItems.reduce((sum, s) => sum + s.priceCents, 0);

    // Authoritative snack pricing lookup
    const snackRows = await db.select().from(snacks).where(eq(snacks.active, true));
    const snackMap = new Map(snackRows.map((s) => [s.id, s]));
    const resolvedSnacks: {
      snackId: number;
      snackName: string;
      quantity: number;
      unitPriceCents: number;
      totalCents: number;
    }[] = [];

    for (const reqSnack of parsed.data.snacks) {
      const found = snackMap.get(reqSnack.snackId);
      if (!found) continue;
      resolvedSnacks.push({
        snackId: found.id,
        snackName: found.name,
        quantity: reqSnack.quantity,
        unitPriceCents: found.priceCents,
        totalCents: found.priceCents * reqSnack.quantity,
      });
    }
    const snacksTotalCents = resolvedSnacks.reduce((sum, s) => sum + s.totalCents, 0);
    const subtotalCents = ticketsTotalCents + snacksTotalCents;

    // Authoritative coupon check
    let appliedCouponCode: string | null = null;
    let discountCents = 0;
    const rawCoupon = parsed.data.couponCode?.trim().toUpperCase();
    if (rawCoupon) {
      const [coupon] = await db.select().from(coupons).where(eq(coupons.code, rawCoupon));
      if (!coupon || !coupon.active) {
        return NextResponse.json({ error: "Promo code is invalid or inactive." }, { status: 400 });
      }
      if (subtotalCents < coupon.minSpendCents) {
        return NextResponse.json(
          { error: `Minimum spend not met for promo code ${coupon.code}.` },
          { status: 400 }
        );
      }
      appliedCouponCode = coupon.code;
      discountCents =
        coupon.discountType === "percent"
          ? Math.round((subtotalCents * coupon.discountValue) / 100)
          : Math.min(subtotalCents, coupon.discountValue);
    }

    const totalCents = Math.max(0, subtotalCents - discountCents);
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
        return { conflictSeats: alreadyTaken.map((s) => s.seatCode), booking: null };
      }

      const [created] = await tx
        .insert(bookings)
        .values({
          bookingCode,
          showtimeId: showtimeRow.id,
          userId: user.role === "customer" ? user.id : null,
          customerName,
          customerEmail,
          issuedByRole: user.role,
          seatsSummary: normalizedSeats.join(", "),
          seatCount: seatItems.length,
          ticketsTotalCents,
          snacksTotalCents,
          discountCents,
          totalCents,
          couponCode: appliedCouponCode,
          paymentMethod: parsed.data.paymentMethod,
          status: "confirmed",
          refundedCents: 0,
        })
        .returning();

      await tx.insert(bookingSeats).values(
        seatItems.map((s) => ({
          bookingId: created.id,
          showtimeId: showtimeRow.id,
          seatCode: s.seatCode,
          seatTier: s.seatTier,
          priceCents: s.priceCents,
        }))
      );

      if (resolvedSnacks.length > 0) {
        await tx.insert(bookingSnacks).values(
          resolvedSnacks.map((s) => ({
            bookingId: created.id,
            ...s,
          }))
        );
      }

      return {
        conflictSeats: [],
        booking: {
          ...created,
          startsAt: showtimeRow.startsAt,
          movieTitle: showtimeRow.movieTitle,
          movieRating: showtimeRow.movieRating,
          movieDurationMin: showtimeRow.movieDurationMin,
          hallName: showtimeRow.hallName,
          hallScreenType: showtimeRow.hallScreenType,
          cinemaName: showtimeRow.cinemaName,
          cityName: showtimeRow.cityName,
          snacks: resolvedSnacks,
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
      err instanceof Error ? `${err.message} ${(err.cause as Error | undefined)?.message ?? ""}` : "";
    if (msg.includes("UNIQUE constraint failed")) {
      return NextResponse.json(
        { error: "One or more selected seats were just booked by another user." },
        { status: 409 }
      );
    }
    console.error("POST /api/bookings failed:", err);
    return NextResponse.json({ error: "Failed to issue booking." }, { status: 500 });
  }
}
