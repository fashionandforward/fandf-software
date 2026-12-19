import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  decryptSession,
  isPathAllowed,
  SESSION_COOKIE_NAME,
} from "@/lib/auth-crypto";

const PUBLIC_PREFIXES = [
  "/login",
  "/customer/invoices",
  "/api/",
  "/_next/",
  "/manifest.webmanifest",
  "/sw.js",
  "/logo.png",
  "/favicon.ico",
];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    PUBLIC_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(prefix)
    )
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = decryptSession(token);

  if (!session) {
    const loginUrl = new URL("/login", request.url);
    return NextResponse.redirect(loginUrl);
  }

  if (!isPathAllowed(pathname, session)) {
    const unauthUrl = new URL("/unauthorized", request.url);
    return NextResponse.redirect(unauthUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
