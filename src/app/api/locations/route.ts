import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady } from "@/db";
import { cinemas, cities, halls } from "@/db/schema";
import { getRequestRole, hasPermission } from "@/lib/roles";

export async function GET() {
  try {
    const db = await ensureDbReady();
    const [cityList, cinemaList, hallList] = await Promise.all([
      db.select().from(cities).orderBy(asc(cities.name)),
      db.select().from(cinemas).orderBy(asc(cinemas.name)),
      db.select().from(halls).orderBy(asc(halls.id)),
    ]);

    return NextResponse.json({
      cities: cityList,
      cinemas: cinemaList,
      halls: hallList,
    });
  } catch (err) {
    console.error("GET /api/locations failed:", err);
    return NextResponse.json({ error: "Failed to load cinema locations." }, { status: 500 });
  }
}

const createCinemaSchema = z.object({
  type: z.enum(["city", "cinema"]),
  name: z.string().trim().min(2).max(100),
  cityId: z.coerce.number().int().positive().optional(),
  address: z.string().trim().max(180).optional(),
});

export async function POST(request: Request) {
  try {
    const role = await getRequestRole();
    if (!role) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    if (!hasPermission(role, "halls:write")) {
      return NextResponse.json({ error: "Manager or Admin required." }, { status: 403 });
    }

    const body = await request.json();
    const parsed = createCinemaSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid location payload." },
        { status: 400 }
      );
    }

    const db = await ensureDbReady();
    if (parsed.data.type === "city") {
      const existing = await db.select().from(cities).where(eq(cities.name, parsed.data.name));
      if (existing.length > 0) {
        return NextResponse.json({ error: "City already exists." }, { status: 409 });
      }
      const [created] = await db.insert(cities).values({ name: parsed.data.name }).returning();
      return NextResponse.json({ city: created }, { status: 201 });
    }

    if (!parsed.data.cityId || !parsed.data.address) {
      return NextResponse.json({ error: "City and address are required for a cinema." }, { status: 400 });
    }
    const [created] = await db
      .insert(cinemas)
      .values({
        cityId: parsed.data.cityId,
        name: parsed.data.name,
        address: parsed.data.address,
      })
      .returning();
    return NextResponse.json({ cinema: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/locations failed:", err);
    return NextResponse.json({ error: "Failed to create location." }, { status: 500 });
  }
}

const updateCinemaSchema = z.object({
  id: z.coerce.number().int().positive(),
  cityId: z.coerce.number().int().positive().optional(),
  name: z.string().trim().min(2).max(100).optional(),
  address: z.string().trim().min(2).max(180).optional(),
});

export async function PATCH(request: Request) {
  try {
    const role = await getRequestRole();
    if (!role) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    if (!hasPermission(role, "halls:write")) {
      return NextResponse.json({ error: "Manager or Admin required." }, { status: 403 });
    }

    const body = await request.json();
    const parsed = updateCinemaSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid cinema update." },
        { status: 400 }
      );
    }

    const db = await ensureDbReady();
    const [updated] = await db
      .update(cinemas)
      .set({
        ...(parsed.data.cityId !== undefined ? { cityId: parsed.data.cityId } : {}),
        ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
        ...(parsed.data.address !== undefined ? { address: parsed.data.address } : {}),
      })
      .where(eq(cinemas.id, parsed.data.id))
      .returning();

    if (!updated) return NextResponse.json({ error: "Cinema not found." }, { status: 404 });
    return NextResponse.json({ cinema: updated });
  } catch (err) {
    console.error("PATCH /api/locations failed:", err);
    return NextResponse.json({ error: "Failed to update cinema." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const role = await getRequestRole();
    if (!role) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    if (!hasPermission(role, "halls:write")) {
      return NextResponse.json({ error: "Manager or Admin required." }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const cinemaId = Number(searchParams.get("cinemaId"));
    if (!Number.isInteger(cinemaId) || cinemaId <= 0) {
      return NextResponse.json({ error: "Valid cinemaId is required." }, { status: 400 });
    }

    const db = await ensureDbReady();
    const existingHalls = await db
      .select({ id: halls.id })
      .from(halls)
      .where(eq(halls.cinemaId, cinemaId));
    if (existingHalls.length > 0) {
      return NextResponse.json(
        { error: "Delete all halls in this cinema first." },
        { status: 409 }
      );
    }

    const [deleted] = await db
      .delete(cinemas)
      .where(eq(cinemas.id, cinemaId))
      .returning();
    if (!deleted) return NextResponse.json({ error: "Cinema not found." }, { status: 404 });
    return NextResponse.json({ deletedId: deleted.id });
  } catch (err) {
    console.error("DELETE /api/locations failed:", err);
    return NextResponse.json({ error: "Failed to delete cinema." }, { status: 500 });
  }
}
