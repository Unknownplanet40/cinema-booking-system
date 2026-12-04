import { count, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady } from "@/db";
import { halls, showtimes } from "@/db/schema";
import { getRequestRole, hasPermission } from "@/lib/roles";

const updateHallSchema = z.object({
  cinemaId: z.coerce.number().int().positive().optional(),
  name: z.string().trim().min(2).max(80).optional(),
  screenType: z
    .enum([
      "Classic",
      "IMAX",
      "Infinity Vision",
      "Director's Cut",
      "Lounge Recliners",
      "4DX",
    ])
    .optional(),
  rowsCount: z.coerce.number().int().min(2).max(14).optional(),
  colsCount: z.coerce.number().int().min(4).max(16).optional(),
  vipRows: z.string().trim().max(40).optional(),
});

function normalizeVipRows(raw: string, rowsCount: number): string {
  const maxCode = 64 + rowsCount;
  const letters = raw
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter((s) => /^[A-Z]$/.test(s) && s.charCodeAt(0) <= maxCode);
  return Array.from(new Set(letters)).sort().join(",");
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const role = await getRequestRole();
    if (!role) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    if (!hasPermission(role, "halls:write")) {
      return NextResponse.json({ error: "Manager or Admin required." }, { status: 403 });
    }

    const { id } = await context.params;
    const hallId = Number(id);
    if (!Number.isInteger(hallId) || hallId <= 0) {
      return NextResponse.json({ error: "Invalid hall ID." }, { status: 400 });
    }

    const body = await request.json();
    const parsed = updateHallSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid hall update." },
        { status: 400 }
      );
    }

    const db = await ensureDbReady();
    const [existing] = await db.select().from(halls).where(eq(halls.id, hallId));
    if (!existing) {
      return NextResponse.json({ error: "Hall not found." }, { status: 404 });
    }

    const nextRows = parsed.data.rowsCount ?? existing.rowsCount;
    const nextVip =
      parsed.data.vipRows !== undefined
        ? normalizeVipRows(parsed.data.vipRows, nextRows)
        : normalizeVipRows(existing.vipRows, nextRows);

    const [updated] = await db
      .update(halls)
      .set({
        ...(parsed.data.cinemaId !== undefined ? { cinemaId: parsed.data.cinemaId } : {}),
        ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
        ...(parsed.data.screenType !== undefined ? { screenType: parsed.data.screenType } : {}),
        rowsCount: nextRows,
        ...(parsed.data.colsCount !== undefined ? { colsCount: parsed.data.colsCount } : {}),
        vipRows: nextVip,
      })
      .where(eq(halls.id, hallId))
      .returning();

    return NextResponse.json({ hall: updated });
  } catch (err) {
    console.error("PATCH /api/halls/[id] failed:", err);
    return NextResponse.json({ error: "Failed to update hall." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const role = await getRequestRole();
    if (!role) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    if (!hasPermission(role, "halls:write")) {
      return NextResponse.json({ error: "Manager or Admin required." }, { status: 403 });
    }

    const { id } = await context.params;
    const hallId = Number(id);
    if (!Number.isInteger(hallId) || hallId <= 0) {
      return NextResponse.json({ error: "Invalid hall ID." }, { status: 400 });
    }

    const db = await ensureDbReady();
    const [{ value: showtimeCount }] = await db
      .select({ value: count() })
      .from(showtimes)
      .where(eq(showtimes.hallId, hallId));
    if (Number(showtimeCount) > 0) {
      return NextResponse.json(
        { error: "Cannot delete hall with scheduled showtimes." },
        { status: 409 }
      );
    }

    const [deleted] = await db.delete(halls).where(eq(halls.id, hallId)).returning();
    if (!deleted) {
      return NextResponse.json({ error: "Hall not found." }, { status: 404 });
    }
    return NextResponse.json({ deletedId: deleted.id });
  } catch (err) {
    console.error("DELETE /api/halls/[id] failed:", err);
    return NextResponse.json({ error: "Failed to delete hall." }, { status: 500 });
  }
}
