import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady } from "@/db";
import { bookingSeats, bookings, showtimes } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { hasPermission } from "@/lib/roles";

const updateSchema = z.object({
  status: z.enum(["checked_in", "cancelled"]),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const { id } = await context.params;
    const bookingId = Number(id);
    if (!Number.isInteger(bookingId) || bookingId <= 0) {
      return NextResponse.json({ error: "Invalid booking ID." }, { status: 400 });
    }

    const body = await request.json();
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid status update." }, { status: 400 });
    }

    const db = await ensureDbReady();
    const [existing] = await db.select().from(bookings).where(eq(bookings.id, bookingId));
    if (!existing) {
      return NextResponse.json({ error: "Booking not found." }, { status: 404 });
    }

    if (parsed.data.status === "checked_in") {
      if (!hasPermission(user.role, "bookings:checkin")) {
        return NextResponse.json({ error: "Front Desk or Manager role required." }, { status: 403 });
      }
      if (existing.status === "cancelled") {
        return NextResponse.json({ error: "Cancelled bookings cannot be checked in." }, { status: 400 });
      }
      const [updated] = await db
        .update(bookings)
        .set({ status: "checked_in" })
        .where(eq(bookings.id, bookingId))
        .returning();
      return NextResponse.json({ booking: updated });
    }

    // Cancellation: allowed for Manager/Admin OR the owning Customer.
    const isOwner = existing.userId === user.id || existing.customerEmail === user.email;
    const canCancel = hasPermission(user.role, "bookings:cancel") || isOwner;
    if (!canCancel) {
      return NextResponse.json({ error: "Not permitted to cancel this booking." }, { status: 403 });
    }
    if (existing.status === "checked_in") {
      return NextResponse.json({ error: "Checked-in tickets cannot be cancelled." }, { status: 400 });
    }
    if (existing.status === "cancelled") {
      return NextResponse.json({ booking: existing });
    }

    const [show] = await db
      .select({ startsAt: showtimes.startsAt })
      .from(showtimes)
      .where(eq(showtimes.id, existing.showtimeId));

    const twoHoursMs = 2 * 60 * 60 * 1000;
    const timeUntilShowMs = show ? new Date(show.startsAt).getTime() - Date.now() : 0;
    const refundedCents =
      timeUntilShowMs > twoHoursMs ? existing.totalCents : Math.round(existing.totalCents * 0.5);

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(bookings)
        .set({ status: "cancelled", refundedCents })
        .where(eq(bookings.id, bookingId))
        .returning();
      await tx.delete(bookingSeats).where(eq(bookingSeats.bookingId, bookingId));
      return row;
    });

    return NextResponse.json({ booking: updated });
  } catch (err) {
    console.error("PATCH /api/bookings/[id] failed:", err);
    return NextResponse.json({ error: "Failed to update booking." }, { status: 500 });
  }
}
