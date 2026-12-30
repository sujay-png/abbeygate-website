import { NextResponse } from "next/server";
import { getStoreUrl } from "@/lib/woocommerce";
import { SESSION_COOKIE, SESSION_SECONDS, STAFF_ROLES, createSessionToken, isLoginConfigured } from "@/lib/session";

const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;
/** Per server instance, so this slows guessing down rather than being a hard limit. */
const failures = new Map<string, { count: number; until: number }>();

type LoginResponse = {
  success?: boolean;
  user?: { id: number | string; roles?: string[] | Record<string, string> };
};

export async function POST(req: Request) {
  const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
  if (!isLoginConfigured()) return fail("Sign-in is not available right now. Please contact support.", 503);

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const previous = failures.get(ip);
  const recent = previous && previous.until > Date.now() ? previous.count : 0;
  if (recent >= MAX_FAILURES) return fail("Too many attempts. Try again in 15 minutes.", 429);
  const countFailure = () => failures.set(ip, { count: recent + 1, until: Date.now() + WINDOW_MS });

  const { username, password } = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (typeof username !== "string" || typeof password !== "string" || !username || !password) {
    return fail("Enter your username and password.", 400);
  }

  let data: LoginResponse;
  try {
    // Same endpoint the storefront uses for customers.
    const res = await fetch(`${getStoreUrl()}/wp-json/headless/v1/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-headless-secret": process.env.WP_HEADLESS_SECRET || "",
      },
      body: JSON.stringify({ username, password }),
      cache: "no-store",
    });
    data = (await res.json()) as LoginResponse;
    if (!res.ok || !data.success || !data.user) {
      countFailure();
      return fail("Incorrect username or password.", 401);
    }
  } catch {
    return fail("Could not reach the website. Try again shortly.", 502);
  }

  if (!Object.values(data.user!.roles || {}).some((role) => STAFF_ROLES.includes(role))) {
    countFailure();
    return fail("This account does not have access. Ask an administrator.", 403);
  }

  failures.delete(ip);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, createSessionToken(Number(data.user!.id)), {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
  return response;
}
