import { getStoreUrl } from "./woocommerce";

export function hasWpAppAuth(): boolean {
  return Boolean(process.env.WP_USERNAME && process.env.WP_APP_PASSWORD);
}

function getWpAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (hasWpAppAuth()) {
    const user = process.env.WP_USERNAME || "";
    const pass = process.env.WP_APP_PASSWORD || "";
    headers.Authorization = `Basic ${Buffer.from(`${user}:${pass}`).toString("base64")}`;
  }
  return headers;
}

export function decodeHtml(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&#8217;|&rsquo;/g, "'")
    .replace(/&#8211;|&ndash;/g, "–")
    .replace(/&#8212;|&mdash;/g, "—")
    .replace(/&nbsp;/g, " ")
    .trim();
}

export async function wpFetch<T>(
  path: string,
  options: {
    method?: "GET" | "POST" | "PUT" | "DELETE";
    params?: Record<string, string | number | boolean | undefined>;
    body?: unknown;
  } = {},
): Promise<T> {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  const url = new URL(`${getStoreUrl()}/wp-json/wp/v2${normalized}`);
  if (options.params) {
    for (const [k, v] of Object.entries(options.params)) {
      if (v !== undefined) url.searchParams.set(k, String(v));
    }
  }

  const method = options.method ?? "GET";
  if (method !== "GET" && !hasWpAppAuth()) {
    throw new Error(
      "Add WP_USERNAME and WP_APP_PASSWORD to admin-dashboard/.env.local to create, edit, or delete WordPress posts.",
    );
  }

  const res = await fetch(url.toString(), {
    method,
    headers: getWpAuthHeaders(),
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`WordPress ${res.status}: ${errText.slice(0, 240)}`);
  }

  return (await res.json()) as T;
}
