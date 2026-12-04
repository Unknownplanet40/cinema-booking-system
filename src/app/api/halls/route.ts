import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady } from "@/db";
import { halls } from "@/db/schema";
import { getRequestRole, hasPermission } from "@/lib/roles";

const createHallSchema = z.object({
  name: z.string().trim().min(2, "Hall name is required").max(80),
  screenType: z.enum(["Standard", "IMAX", "Dolby"]),
  rowsCount: z.coerce.number().int().min(2).max(16),
  colsCount: z.coerce.number().int().min(4).max(18),
  vipRows: z.string().trim().max(40).default(""),
});

function normalizeVipRows(raw: string, rowsCount: number): string {
  const maxLetterCode = 64 + rowsCount;
  const letters = raw
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter((s) => /^[A-Z]$/.test(s) && s.charCodeAt(0) <= maxLetterCode);
  return Array.from(new Set(letters)).sort().join(",");
}

export async function GET() {
  try {
    const db = await ensureDbReady();
    const list = await db.select().from(halls).orderBy(asc(halls.id));
    return NextResponse.json({ halls: list });
  } catch (err) {
    console.error("GET /api/halls failed:", err);
    return NextResponse.json({ error: "Failed to load halls." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const role = await getRequestRole();
    if (!hasPermission(role, "halls:write")) {
      return NextResponse.json(
        { error: "Manager or Admin role required to manage halls." },
        { status: 403 }
      );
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
    const existing = await db
      .select({ id: halls.id })
      .from(halls)
      .where(eq(halls.name, parsed.data.name));
    if (existing.length > 0) {
      return NextResponse.json(
        { error: "A hall with this name already exists." },
        { status: 409 }
      );
    }

    const vipRows = normalizeVipRows(parsed.data.vipRows, parsed.data.rowsCount);
    const [created] = await db
      .insert(halls)
      .values({
        name: parsed.data.name,
        screenType: parsed.data.screenType,
        rowsCount: parsed.data.rowsCount,
        colsCount: parsed.data.colsCount,
        vipRows,
      })
      .returning();

    return NextResponse.json({ hall: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/halls failed:", err);
    return NextResponse.json({ error: "Failed to create hall." }, { status: 500 });
  }
}
