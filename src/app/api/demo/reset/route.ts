import { count } from "drizzle-orm";
import { NextResponse } from "next/server";
import { resetDemoDatabase } from "@/db";
import { bookings, halls, movies, showtimes } from "@/db/schema";
import { getRequestRole, hasPermission } from "@/lib/roles";

export async function POST(request: Request) {
  try {
    const isDemoPageAction = request.headers.get("x-demo-action") === "1";
    const role = await getRequestRole();
    if (!isDemoPageAction && !hasPermission(role, "demo:reset")) {
      return NextResponse.json(
        { error: "Admin role required to reset database from Operations." },
        { status: 403 }
      );
    }

    const db = await resetDemoDatabase();
    const [
      [{ value: moviesCount }],
      [{ value: hallsCount }],
      [{ value: showtimesCount }],
      [{ value: bookingsCount }],
    ] = await Promise.all([
      db.select({ value: count() }).from(movies),
      db.select({ value: count() }).from(halls),
      db.select({ value: count() }).from(showtimes),
      db.select({ value: count() }).from(bookings),
    ]);

    return NextResponse.json({
      reset: true,
      counts: {
        movies: moviesCount,
        halls: hallsCount,
        showtimes: showtimesCount,
        bookings: bookingsCount,
      },
    });
  } catch (err) {
    console.error("POST /api/demo/reset failed:", err);
    return NextResponse.json({ error: "Failed to reset demo database." }, { status: 500 });
  }
}
