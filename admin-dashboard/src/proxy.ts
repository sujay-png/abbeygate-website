import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, isLoginConfigured, isValidSession } from "@/lib/session";

/**
 * This app can edit the live store, so every page and API route needs a staff sign-in.
 * Without the login settings, a production build refuses to run and local development stays open.
 */
export function proxy(request: NextRequest) {
  if (!isLoginConfigured()) {
    if (process.env.NODE_ENV !== "production") return NextResponse.next();
    console.error("[admin-dashboard] Set WP_HEADLESS_SECRET and SESSION_SECRET to enable sign-in.");
    return new NextResponse("The dashboard is not available right now. Please contact support.", { status: 503 });
  }

  const { pathname } = request.nextUrl;
  if (pathname === "/login" || pathname === "/api/auth/login") return NextResponse.next();
  if (isValidSession(request.cookies.get(SESSION_COOKIE)?.value)) return NextResponse.next();
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401 });
  }
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = { // Skips what must load before sign-in: the app's own files, and order news from WooCommerce, which is signed.
  matcher:
    "/((?!_next/static|_next/image|favicon.ico|icon.png|apple-icon.png|manifest.webmanifest|sw.js|icons/|images/logo/|images/login/|api/webhooks/).*)",
 };
