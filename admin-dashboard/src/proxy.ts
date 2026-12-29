import { NextResponse, type NextRequest } from "next/server";

/**
 * This app can edit the live store, so it must never be reachable without a password.
 * Local development is open unless a password is set. A production build without one refuses to run.
 */
export function proxy(request: NextRequest) {
  const user = process.env.ADMIN_USERNAME;
  const password = process.env.ADMIN_PASSWORD;
  if (!user || !password) {
    if (process.env.NODE_ENV !== "production") return NextResponse.next();
    return new NextResponse("Set ADMIN_USERNAME and ADMIN_PASSWORD to use the admin dashboard.", { status: 503 });
  }

  const expected = `Basic ${Buffer.from(`${user}:${password}`).toString("base64")}`;
  if (request.headers.get("authorization") === expected) return NextResponse.next();
  return new NextResponse("Sign in required.", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Abbeygate Admin", charset="UTF-8"' },
  });
}

export const config = { matcher: "/((?!_next/static|_next/image|favicon.ico).*)" };
