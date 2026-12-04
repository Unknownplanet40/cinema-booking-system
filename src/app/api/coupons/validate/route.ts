import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady } from "@/db";
import { coupons } from "@/db/schema";
import { formatCurrency } from "@/lib/seats";

const validateSchema = z.object({
  code: z.string().trim().min(1),
  subtotalCents: z.coerce.number().int().min(0),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = validateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Enter a promo code." }, { status: 400 });
    }

    const code = parsed.data.code.toUpperCase();
    const db = await ensureDbReady();
    const [coupon] = await db.select().from(coupons).where(eq(coupons.code, code));

    if (!coupon || !coupon.active) {
      return NextResponse.json({ error: "Promo code is invalid or inactive." }, { status: 404 });
    }
    if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < Date.now()) {
      return NextResponse.json({ error: "Promo code has expired." }, { status: 400 });
    }
    if (parsed.data.subtotalCents < coupon.minSpendCents) {
      return NextResponse.json(
        { error: `Minimum spend of ${formatCurrency(coupon.minSpendCents)} required for ${coupon.code}.` },
        { status: 400 }
      );
    }

    const discountCents =
      coupon.discountType === "percent"
        ? Math.round((parsed.data.subtotalCents * coupon.discountValue) / 100)
        : Math.min(parsed.data.subtotalCents, coupon.discountValue);

    return NextResponse.json({
      valid: true,
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      discountCents,
    });
  } catch (err) {
    console.error("POST /api/coupons/validate failed:", err);
    return NextResponse.json({ error: "Could not validate promo code." }, { status: 500 });
  }
}
