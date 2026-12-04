import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady } from "@/db";
import { coupons } from "@/db/schema";
import { getRequestRole, hasPermission } from "@/lib/roles";

const updateCouponSchema = z.object({
  code: z.string().trim().min(3).max(24).optional(),
  discountType: z.enum(["percent", "fixed"]).optional(),
  discountValue: z.coerce.number().int().min(1).max(500000).optional(),
  minSpendCents: z.coerce.number().int().min(0).optional(),
  active: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const role = await getRequestRole();
    if (!role) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    if (!hasPermission(role, "coupons:write")) {
      return NextResponse.json({ error: "Manager or Admin required." }, { status: 403 });
    }

    const { id } = await context.params;
    const couponId = Number(id);
    if (!Number.isInteger(couponId) || couponId <= 0) {
      return NextResponse.json({ error: "Invalid coupon ID." }, { status: 400 });
    }

    const body = await request.json();
    const parsed = updateCouponSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid coupon update." },
        { status: 400 }
      );
    }

    const db = await ensureDbReady();
    const [existing] = await db.select().from(coupons).where(eq(coupons.id, couponId));
    if (!existing) {
      return NextResponse.json({ error: "Coupon not found." }, { status: 404 });
    }

    const nextType = parsed.data.discountType ?? existing.discountType;
    const rawVal = parsed.data.discountValue ?? existing.discountValue;
    const nextVal = nextType === "percent" ? Math.min(90, rawVal) : rawVal;

    const [updated] = await db
      .update(coupons)
      .set({
        ...(parsed.data.code ? { code: parsed.data.code.toUpperCase() } : {}),
        discountType: nextType,
        discountValue: nextVal,
        ...(parsed.data.minSpendCents !== undefined
          ? { minSpendCents: parsed.data.minSpendCents }
          : {}),
        ...(parsed.data.active !== undefined ? { active: parsed.data.active } : {}),
      })
      .where(eq(coupons.id, couponId))
      .returning();

    return NextResponse.json({ coupon: updated });
  } catch (err) {
    console.error("PATCH /api/coupons/[id] failed:", err);
    return NextResponse.json({ error: "Failed to update coupon." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const role = await getRequestRole();
    if (!role) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    if (!hasPermission(role, "coupons:write")) {
      return NextResponse.json({ error: "Manager or Admin required." }, { status: 403 });
    }

    const { id } = await context.params;
    const couponId = Number(id);
    if (!Number.isInteger(couponId) || couponId <= 0) {
      return NextResponse.json({ error: "Invalid coupon ID." }, { status: 400 });
    }

    const db = await ensureDbReady();
    const [deleted] = await db.delete(coupons).where(eq(coupons.id, couponId)).returning();
    if (!deleted) {
      return NextResponse.json({ error: "Coupon not found." }, { status: 404 });
    }
    return NextResponse.json({ deletedId: deleted.id });
  } catch (err) {
    console.error("DELETE /api/coupons/[id] failed:", err);
    return NextResponse.json({ error: "Failed to delete coupon." }, { status: 500 });
  }
}
