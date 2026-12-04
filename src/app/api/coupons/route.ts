import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady } from "@/db";
import { coupons } from "@/db/schema";
import { getRequestRole, hasPermission } from "@/lib/roles";

const createCouponSchema = z.object({
  code: z.string().trim().min(3).max(24),
  discountType: z.enum(["percent", "fixed"]),
  discountValue: z.coerce.number().int().min(1).max(500000),
  minSpendCents: z.coerce.number().int().min(0).default(0),
});

export async function GET() {
  try {
    const role = await getRequestRole();
    if (!role) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    if (!hasPermission(role, "coupons:write")) {
      return NextResponse.json({ error: "Manager or Admin required." }, { status: 403 });
    }
    const db = await ensureDbReady();
    const list = await db.select().from(coupons).orderBy(desc(coupons.id));
    return NextResponse.json({ coupons: list });
  } catch (err) {
    console.error("GET /api/coupons failed:", err);
    return NextResponse.json({ error: "Failed to load coupons." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const role = await getRequestRole();
    if (!role) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    if (!hasPermission(role, "coupons:write")) {
      return NextResponse.json({ error: "Manager or Admin required." }, { status: 403 });
    }

    const body = await request.json();
    const parsed = createCouponSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid coupon payload." },
        { status: 400 }
      );
    }

    const code = parsed.data.code.toUpperCase();
    const db = await ensureDbReady();
    const existing = await db.select().from(coupons).where(eq(coupons.code, code));
    if (existing.length > 0) {
      return NextResponse.json({ error: "Coupon code already exists." }, { status: 409 });
    }

    const [created] = await db
      .insert(coupons)
      .values({
        code,
        discountType: parsed.data.discountType,
        discountValue:
          parsed.data.discountType === "percent"
            ? Math.min(90, parsed.data.discountValue)
            : parsed.data.discountValue,
        minSpendCents: parsed.data.minSpendCents,
        active: true,
      })
      .returning();

    return NextResponse.json({ coupon: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/coupons failed:", err);
    return NextResponse.json({ error: "Failed to create coupon." }, { status: 500 });
  }
}
