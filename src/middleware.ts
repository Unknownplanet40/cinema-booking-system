import { NextResponse, type NextRequest } from "next/server";

type CinemaRole = "customer" | "cashier" | "manager" | "admin";

function getSecret(): string {
  return process.env.AUTH_SECRET || "cineview-local-dev-secret-change-in-prod";
}

function rank(role: CinemaRole): number {
  switch (role) {
    case "admin":
      return 4;
    case "manager":
      return 3;
    case "cashier":
      return 2;
    case "customer":
      return 1;
  }
}

async function verifySessionCookie(raw: string | undefined): Promise<CinemaRole | null> {
  if (!raw) return null;
  const parts = raw.split(".");
  if (parts.length !== 4) return null;
  const [sessionId, role, expStr, sig] = parts;
  const exp = Number(expStr);
  if (!sessionId || !Number.isFinite(exp) || exp <= Date.now()) {
    return null;
  }
  if (role !== "customer" && role !== "cashier" && role !== "manager" && role !== "admin") {
    return null;
  }

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(getSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signatureBytes = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(`${sessionId}.${role}.${expStr}`)
  );
  const expectedBase64Url = btoa(String.fromCharCode(...new Uint8Array(signatureBytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  if (sig !== expectedBase64Url) return null;
  return role;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const role = await verifySessionCookie(request.cookies.get("cineview_session")?.value);

  if (pathname === "/my-tickets" || pathname.startsWith("/my-tickets/")) {
    if (!role) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  if (pathname === "/staff" || pathname.startsWith("/staff/")) {
    if (!role) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }
    if (rank(role) < rank("cashier")) {
      return NextResponse.redirect(new URL("/", request.url));
    }
  }

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    if (!role) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }
    if (rank(role) < rank("manager")) {
      return NextResponse.redirect(new URL("/", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/my-tickets/:path*", "/staff/:path*", "/admin/:path*"],
};
