import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { ensureDbReady } from "@/db";
import { snacks } from "@/db/schema";

export async function GET() {
  try {
    const db = await ensureDbReady();
    const list = await db
      .select()
      .from(snacks)
      .where(eq(snacks.active, true))
      .orderBy(asc(snacks.id));
    return NextResponse.json({ snacks: list });
  } catch (err) {
    console.error("GET /api/snacks failed:", err);
    return NextResponse.json({ error: "Failed to load snack bar items." }, { status: 500 });
  }
}
