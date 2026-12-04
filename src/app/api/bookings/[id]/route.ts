import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady } from "@/db";
import { bookingSeats, bookings } from "@/db/schema";
import { getRequestRole, hasPermission } from "@/lib/roles";

const updateBookingSchema = z.object({
  status: z.enum(["checked_in", "cancelled"]),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const bookingId = Number(id);
    if (!Number.isInteger(bookingId) || bookingId <= 0) {
      return NextResponse.json({ error: "Invalid booking ID." }, { status: 400 });
    }

    const body = await request.json();
    const parsed = updateBookingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid booking status." },
        { status: 400 }
      );
    }

    const role = await getRequestRole();
    if (parsed.data.status === "checked_in" && !hasPermission(role, "bookings:checkin")) {
      return NextResponse.json({ error: "Not permitted to check in tickets." }, { status: 403 });
    }
    if (parsed.data.status === "cancelled" && !hasPermission(role, "bookings:cancel")) {
      return NextResponse.json(
        { error: "Manager or Admin role required to cancel bookings." },
        { status: 403 }
      );
    }

    const db = await ensureDbReady();
    const [existing] = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, bookingId));

    if (!existing) {
      return NextResponse.json({ error: "Booking not found." }, { status: 404 });
    }

    if (parsed.data.status === "cancelled") {
      const updated = await db.transaction(async (tx) => {
        const [row] = await tx
          .update(bookings)
          .set({ status: "cancelled" })
          .where(eq(bookings.id, bookingId))
          .returning();
        await tx.delete(bookingSeats).where(eq(bookingSeats.bookingId, bookingId));
        return row;
      });
      return NextResponse.json({ booking: updated });
    }

    if (existing.status === "cancelled") {
      return NextResponse.json(
        { error: "Cancelled bookings cannot be checked in." },
        { status: 400 }
      );
    }

    const [updated] = await db
      .update(bookings)
      .set({ status: "checked_in" })
      .where(eq(bookings.id, bookingId))
      .returning();

    return NextResponse.json({ booking: updated });
  } catch (err) {
    console.error("PATCH /api/bookings/[id] failed:", err);
    return NextResponse.json({ error: "Failed to update booking." }, { status: 500 });
  }
}
