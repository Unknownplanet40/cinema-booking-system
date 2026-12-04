import crypto from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import { ensureDbReady } from "@/db";
import { sessions, users } from "@/db/schema";

export const SESSION_COOKIE_NAME = "cineview_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type AuthUser = {
  id: number;
  name: string;
  email: string;
  role: "customer" | "cashier" | "manager" | "admin";
};

function getSessionSecret(): string {
  return process.env.AUTH_SECRET || "cineview-local-dev-secret-change-in-prod";
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const expected = Buffer.from(keyHex, "hex");
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function signTokenPayload(payload: string): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");
}

export function buildSignedSessionCookie(
  sessionId: string,
  role: AuthUser["role"],
  expiresAtMs: number
): string {
  const payload = `${sessionId}.${role}.${expiresAtMs}`;
  const sig = signTokenPayload(payload);
  return `${payload}.${sig}`;
}

export function parseSignedSessionCookie(raw: string | undefined): {
  sessionId: string;
  role: AuthUser["role"];
  expiresAtMs: number;
} | null {
  if (!raw) return null;
  const parts = raw.split(".");
  if (parts.length !== 4) return null;
  const [sessionId, role, expStr, sig] = parts;
  const expiresAtMs = Number(expStr);
  if (!sessionId || !Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) {
    return null;
  }
  if (role !== "customer" && role !== "cashier" && role !== "manager" && role !== "admin") {
    return null;
  }
  const expectedSig = signTokenPayload(`${sessionId}.${role}.${expStr}`);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  return { sessionId, role, expiresAtMs };
}

export async function createUserSession(user: AuthUser): Promise<{
  cookieValue: string;
  expiresAtDate: Date;
}> {
  const db = await ensureDbReady();
  const sessionId = `u${user.id}_${crypto.randomBytes(20).toString("hex")}`;
  const expiresAtMs = Date.now() + SESSION_TTL_MS;
  const expiresAtDate = new Date(expiresAtMs);

  await db.insert(sessions).values({
    id: sessionId,
    userId: user.id,
    expiresAt: expiresAtDate.toISOString(),
  });

  const cookieValue = buildSignedSessionCookie(sessionId, user.role, expiresAtMs);
  return { cookieValue, expiresAtDate };
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const parsed = parseSignedSessionCookie(raw);
    if (!parsed) return null;

    const db = await ensureDbReady();
    const nowIso = new Date().toISOString();
    const [row] = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
      })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(and(eq(sessions.id, parsed.sessionId), gt(sessions.expiresAt, nowIso)));

    if (row) return row;

    // On Vercel ephemeral /tmp demo mode, different serverless instances have separate /tmp DBs.
    // The HMAC signature + expiry are already verified, so resolve the user by embedded ID.
    if (process.env.VERCEL === "1" && !process.env.DATABASE_URL) {
      const idMatch = /^u(\d+)_/.exec(parsed.sessionId);
      if (idMatch) {
        const userId = Number(idMatch[1]);
        const [fallbackUser] = await db
          .select({
            id: users.id,
            name: users.name,
            email: users.email,
            role: users.role,
          })
          .from(users)
          .where(eq(users.id, userId));
        if (fallbackUser && fallbackUser.role === parsed.role) {
          return fallbackUser;
        }
      }
    }

    return null;
  } catch {
    return null;
  }
}

export async function deleteSessionByCookie(): Promise<void> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const parsed = parseSignedSessionCookie(raw);
    if (!parsed) return;
    const db = await ensureDbReady();
    await db.delete(sessions).where(eq(sessions.id, parsed.sessionId));
  } catch {
    // Ignore cleanup errors on logout.
  }
}
