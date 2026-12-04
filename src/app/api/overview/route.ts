import { count, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { ensureDbReady } from "@/db";
import { bookingSeats, bookings, cinemas, cities, halls, movies, showtimes } from "@/db/schema";

export async function GET() {
  try {
    const db = await ensureDbReady();

    const [allBookings, allShowtimes, allHalls, allMovies, allCinemas, allCities, seatCounts] =
      await Promise.all([
        db.select().from(bookings),
        db
          .select({
            id: showtimes.id,
            hallId: showtimes.hallId,
            status: showtimes.status,
            rowsCount: halls.rowsCount,
            colsCount: halls.colsCount,
          })
          .from(showtimes)
          .innerJoin(halls, eq(showtimes.hallId, halls.id)),
        db
          .select({
            id: halls.id,
            name: halls.name,
            screenType: halls.screenType,
            rowsCount: halls.rowsCount,
            colsCount: halls.colsCount,
            cinemaName: cinemas.name,
          })
          .from(halls)
          .innerJoin(cinemas, eq(halls.cinemaId, cinemas.id)),
        db.select().from(movies),
        db.select().from(cinemas),
        db.select().from(cities),
        db
          .select({
            showtimeId: bookingSeats.showtimeId,
            bookedCount: count(bookingSeats.id),
          })
          .from(bookingSeats)
          .groupBy(bookingSeats.showtimeId),
      ]);

    const seatMap = new Map<number, number>(
      seatCounts.map((s) => [s.showtimeId, Number(s.bookedCount)])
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
      const cap = hallShowtimes.length * hall.rowsCount * hall.colsCount;
      const sold = hallShowtimes.reduce((sum, s) => sum + (seatMap.get(s.id) ?? 0), 0);
      return {
        hallId: hall.id,
        hallName: hall.name,
        cinemaName: hall.cinemaName,
        screenType: hall.screenType,
        showtimeCount: hallShowtimes.length,
        seatsSold: sold,
        totalCapacity: cap,
        fillPercent: cap > 0 ? Math.round((sold / cap) * 100) : 0,
      };
    });

    return NextResponse.json({
      metrics: {
        citiesCount: allCities.length,
        cinemasCount: allCinemas.length,
        hallsCount: allHalls.length,
        activeMoviesCount: allMovies.filter((m) => m.status === "now_showing").length,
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
    });
  } catch (err) {
    console.error("GET /api/overview failed:", err);
    return NextResponse.json({ error: "Failed to load overview." }, { status: 500 });
  }
}
