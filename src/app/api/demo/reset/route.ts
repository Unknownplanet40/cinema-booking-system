import { count } from "drizzle-orm";
import { NextResponse } from "next/server";
import { resetDemoDatabase } from "@/db";
import { bookings, cinemas, movies, showtimes } from "@/db/schema";
import { getRequestRole, hasPermission } from "@/lib/roles";

export async function POST(request: Request) {
  try {
    const isDemoAction = request.headers.get("x-demo-action") === "1";
    const role = await getRequestRole();
    if (!isDemoAction && (!role || !hasPermission(role, "demo:reset"))) {
      return NextResponse.json({ error: "Admin role required." }, { status: 403 });
    }

    const db = await resetDemoDatabase();
    const [
      [{ value: moviesCount }],
      [{ value: cinemasCount }],
      [{ value: showtimesCount }],
      [{ value: bookingsCount }],
    ] = await Promise.all([
      db.select({ value: count() }).from(movies),
      db.select({ value: count() }).from(cinemas),
      db.select({ value: count() }).from(showtimes),
      db.select({ value: count() }).from(bookings),
    ]);

    return NextResponse.json({
      reset: true,
      counts: {
        movies: moviesCount,
        cinemas: cinemasCount,
        showtimes: showtimesCount,
        bookings: bookingsCount,
      },
    });
  } catch (err) {
    console.error("POST /api/demo/reset failed:", err);
    return NextResponse.json({ error: "Failed to reset database." }, { status: 500 });
  }
}
