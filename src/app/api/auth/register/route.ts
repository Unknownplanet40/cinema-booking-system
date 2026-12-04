import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ensureDbReady } from "@/db";
import { users } from "@/db/schema";
import { createUserSession, hashPassword, SESSION_COOKIE_NAME } from "@/lib/auth";

const registerSchema = z.object({
  name: z.string().trim().min(2, "Full name is required").max(80),
  email: z.string().trim().email("Valid email address is required").max(120),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid registration details." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const db = await ensureDbReady();

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email));
    if (existing.length > 0) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const [created] = await db
      .insert(users)
      .values({
        name: parsed.data.name,
        email,
        passwordHash: hashPassword(parsed.data.password),
        role: "customer",
      })
      .returning({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
      });

    const { cookieValue, expiresAtDate } = await createUserSession(created);
    const response = NextResponse.json({ user: created }, { status: 201 });
    response.cookies.set(SESSION_COOKIE_NAME, cookieValue, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      expires: expiresAtDate,
    });
    return response;
  } catch (err) {
    console.error("POST /api/auth/register failed:", err);
    return NextResponse.json({ error: "Registration failed." }, { status: 500 });
  }
}
