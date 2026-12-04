import { count, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { ensureDbReady } from "@/db";
import { bookingSeats, bookings, halls, movies, showtimes } from "@/db/schema";

export async function GET() {
  try {
    const db = await ensureDbReady();

    const [allBookings, allShowtimes, allHalls, allMovies, seatCountsByShowtime] =
      await Promise.all([
        db
          .select({
            id: bookings.id,
            bookingCode: bookings.bookingCode,
            showtimeId: bookings.showtimeId,
            customerName: bookings.customerName,
            seatsSummary: bookings.seatsSummary,
            seatCount: bookings.seatCount,
            totalCents: bookings.totalCents,
            status: bookings.status,
            createdAt: bookings.createdAt,
            movieTitle: movies.title,
            hallName: halls.name,
            startsAt: showtimes.startsAt,
          })
          .from(bookings)
          .innerJoin(showtimes, eq(bookings.showtimeId, showtimes.id))
          .innerJoin(movies, eq(showtimes.movieId, movies.id))
          .innerJoin(halls, eq(showtimes.hallId, halls.id))
          .orderBy(desc(bookings.id)),
        db
          .select({
            id: showtimes.id,
            hallId: showtimes.hallId,
            status: showtimes.status,
            startsAt: showtimes.startsAt,
            rowsCount: halls.rowsCount,
            colsCount: halls.colsCount,
          })
          .from(showtimes)
          .innerJoin(halls, eq(showtimes.hallId, halls.id)),
        db.select().from(halls),
        db.select().from(movies),
        db
          .select({
            showtimeId: bookingSeats.showtimeId,
            bookedCount: count(bookingSeats.id),
          })
          .from(bookingSeats)
          .groupBy(bookingSeats.showtimeId),
      ]);

    const seatMap = new Map<number, number>(
      seatCountsByShowtime.map((s) => [s.showtimeId, Number(s.bookedCount)])
    );

    const activeBookings = allBookings.filter((b) => b.status !== "cancelled");
    const checkedInCount = allBookings.filter((b) => b.status === "checked_in").length;
    const grossRevenueCents = activeBookings.reduce((sum, b) => sum + b.totalCents, 0);
    const totalSeatsSold = activeBookings.reduce((sum, b) => sum + b.seatCount, 0);

    const scheduledShowtimes = allShowtimes.filter((s) => s.status === "scheduled");
    const totalCapacity = scheduledShowtimes.reduce(
      (sum, s) => sum + s.rowsCount * s.colsCount,
      0
    );
    const scheduledOccupied = scheduledShowtimes.reduce(
      (sum, s) => sum + (seatMap.get(s.id) ?? 0),
      0
    );
    const occupancyPercent =
      totalCapacity > 0 ? Math.round((scheduledOccupied / totalCapacity) * 100) : 0;

    const hallBreakdown = allHalls.map((hall) => {
      const hallShowtimes = scheduledShowtimes.filter((s) => s.hallId === hall.id);
      const capacityPerShow = hall.rowsCount * hall.colsCount;
      const hallCapacity = hallShowtimes.length * capacityPerShow;
      const hallSold = hallShowtimes.reduce(
        (sum, s) => sum + (seatMap.get(s.id) ?? 0),
        0
      );
      const fillPercent =
        hallCapacity > 0 ? Math.round((hallSold / hallCapacity) * 100) : 0;
      return {
        hallId: hall.id,
        hallName: hall.name,
        screenType: hall.screenType,
        showtimeCount: hallShowtimes.length,
        seatsSold: hallSold,
        totalCapacity: hallCapacity,
        fillPercent,
      };
    });

    return NextResponse.json({
      metrics: {
        activeMoviesCount: allMovies.filter((m) => m.status === "now_showing").length,
        totalMoviesCount: allMovies.length,
        hallsCount: allHalls.length,
        scheduledShowtimesCount: scheduledShowtimes.length,
        activeBookingsCount: activeBookings.length,
        checkedInCount,
        totalSeatsSold,
        totalCapacity,
        openSeatsCount: Math.max(0, totalCapacity - scheduledOccupied),
        occupancyPercent,
        grossRevenueCents,
      },
      hallBreakdown,
      recentBookings: allBookings.slice(0, 6),
    });
  } catch (err) {
    console.error("GET /api/overview failed:", err);
    return NextResponse.json({ error: "Failed to load overview." }, { status: 500 });
  }
}
