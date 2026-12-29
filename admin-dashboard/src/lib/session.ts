import { createHmac, timingSafeEqual } from "node:crypto";

/** Signed sign-in cookie. Staff only: the login route checks the WordPress role before issuing one. */
export const SESSION_COOKIE = "abbeygate_admin";
export const SESSION_SECONDS = 8 * 60 * 60;

/** WordPress roles allowed into this dashboard. */
export const STAFF_ROLES = ["administrator", "shop_manager"];

export function isLoginConfigured(): boolean {
  return Boolean(process.env.WP_HEADLESS_SECRET && process.env.SESSION_SECRET);
}

// The prefix stops a value signed elsewhere with the same secret being accepted here.
const sign = (payload: string) =>
  createHmac("sha256", process.env.SESSION_SECRET || "").update(`admin-dashboard.${payload}`).digest();

export function createSessionToken(userId: number, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ userId, exp: now + SESSION_SECONDS * 1000 })).toString("base64url");
  return `${payload}.${sign(payload).toString("base64url")}`;
}

export function isValidSession(token: string | undefined, now = Date.now()): boolean {
  if (!token || !process.env.SESSION_SECRET) return false;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return false;
  const given = Buffer.from(signature, "base64url");
  const expected = sign(payload);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return false;
  try {
    const { exp } = JSON.parse(Buffer.from(payload, "base64url").toString()) as { exp?: number };
    return typeof exp === "number" && exp > now;
  } catch {
    return false;
  }
}
