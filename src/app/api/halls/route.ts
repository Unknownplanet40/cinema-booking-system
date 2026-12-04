import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady } from "@/db";
import { cinemas, cities, halls } from "@/db/schema";
import { getRequestRole, hasPermission } from "@/lib/roles";

const createHallSchema = z.object({
  cinemaId: z.coerce.number().int().positive(),
  name: z.string().trim().min(2).max(80),
  screenType: z.enum([
    "Classic",
    "IMAX",
    "Infinity Vision",
    "Director's Cut",
    "Lounge Recliners",
    "4DX",
  ]),
  rowsCount: z.coerce.number().int().min(2).max(14),
  colsCount: z.coerce.number().int().min(4).max(16),
  vipRows: z.string().trim().max(40).default(""),
});

function normalizeVipRows(raw: string, rowsCount: number): string {
  const maxCode = 64 + rowsCount;
  const letters = raw
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter((s) => /^[A-Z]$/.test(s) && s.charCodeAt(0) <= maxCode);
  return Array.from(new Set(letters)).sort().join(",");
}

export async function GET() {
  try {
    const db = await ensureDbReady();
    const list = await db
      .select({
        id: halls.id,
        cinemaId: halls.cinemaId,
        name: halls.name,
        screenType: halls.screenType,
        rowsCount: halls.rowsCount,
        colsCount: halls.colsCount,
        vipRows: halls.vipRows,
        cinemaName: cinemas.name,
        cityName: cities.name,
      })
      .from(halls)
      .innerJoin(cinemas, eq(halls.cinemaId, cinemas.id))
      .innerJoin(cities, eq(cinemas.cityId, cities.id))
      .orderBy(asc(halls.id));
    return NextResponse.json({ halls: list });
  } catch (err) {
    console.error("GET /api/halls failed:", err);
    return NextResponse.json({ error: "Failed to load halls." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const role = await getRequestRole();
    if (!role) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    if (!hasPermission(role, "halls:write")) {
      return NextResponse.json({ error: "Manager or Admin role required." }, { status: 403 });
    }

    const body = await request.json();
    const parsed = createHallSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid hall payload." },
        { status: 400 }
      );
    }

    const db = await ensureDbReady();
    const [created] = await db
      .insert(halls)
      .values({
        cinemaId: parsed.data.cinemaId,
        name: parsed.data.name,
        screenType: parsed.data.screenType,
        rowsCount: parsed.data.rowsCount,
        colsCount: parsed.data.colsCount,
        vipRows: normalizeVipRows(parsed.data.vipRows, parsed.data.rowsCount),
      })
      .returning();

    return NextResponse.json({ hall: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/halls failed:", err);
    return NextResponse.json({ error: "Failed to create hall." }, { status: 500 });
  }
}
