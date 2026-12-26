/**
 * Server-side WooCommerce REST API helper (wc/v3).
 * Never import this into client components.
 */

export function getStoreUrl(): string {
  const raw =
    process.env.WOOCOMMERCE_STORE_URL || "https://dashboard.abbeygate-business.com";
  return raw
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/wp-json\/wc\/v3$/i, "")
    .replace(/\/wp-json\/wc\/store\/v1$/i, "")
    .replace(/\/wp-json$/i, "")
    .replace(/\/+$/, "");
}

export function hasWooCredentials(): boolean {
  return Boolean(
    process.env.WOOCOMMERCE_CONSUMER_KEY && process.env.WOOCOMMERCE_CONSUMER_SECRET,
  );
}

function getAuthHeader(): string {
  const key = process.env.WOOCOMMERCE_CONSUMER_KEY || "";
  const secret = process.env.WOOCOMMERCE_CONSUMER_SECRET || "";
  return `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}`;
}

function parseJsonSafe<T>(text: string): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    const objIdx = text.indexOf("{");
    const arrIdx = text.indexOf("[");
    const start =
      objIdx !== -1 && arrIdx !== -1
        ? Math.min(objIdx, arrIdx)
        : Math.max(objIdx, arrIdx);
    if (start !== -1) {
      return JSON.parse(text.slice(start)) as T;
    }
    throw new Error(`Invalid JSON from WooCommerce: ${text.slice(0, 160)}`);
  }
}

export async function wcFetch<T>(
  path: string,
  options: {
    method?: "GET" | "POST" | "PUT" | "DELETE";
    params?: Record<string, string | number | boolean | undefined>;
    body?: unknown;
  } = {},
): Promise<T> {
  if (!hasWooCredentials()) {
    throw new Error(
      "Missing WOOCOMMERCE_CONSUMER_KEY or WOOCOMMERCE_CONSUMER_SECRET in admin-dashboard/.env.local",
    );
  }

  const normalized = path.startsWith("/") ? path : `/${path}`;
  const url = new URL(`${getStoreUrl()}/wp-json/wc/v3${normalized}`);
  if (options.params) {
    for (const [k, v] of Object.entries(options.params)) {
      if (v !== undefined) url.searchParams.set(k, String(v));
    }
  }

  const res = await fetch(url.toString(), {
    method: options.method ?? "GET",
    headers: {
      Authorization: getAuthHeader(),
      "Content-Type": "application/json",
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`WooCommerce ${res.status}: ${errText.slice(0, 240)}`);
  }

  const text = await res.text();
  return parseJsonSafe<T>(text);
}

export function stripHtml(input?: string | null): string {
  return (input || "").replace(/<[^>]+>/g, "").trim();
}
