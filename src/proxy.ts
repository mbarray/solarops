import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Always allow /login. Do not bounce cookie-holders back to "/" —
  // on serverless, a cookie can exist while session verification fails,
  // which previously caused an infinite / ↔ /login redirect (black screen).
  if (pathname === "/login") {
    return NextResponse.next();
  }

  const session = request.cookies.get("solarops_session")?.value;
  if (!session) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("from", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  // Skip auth for API, Next internals, PWA assets, and public static files.
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|brand/|icons/|sw\\.js|manifest\\.webmanifest|offline\\.html|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml|webmanifest)$).*)",
  ],
};
