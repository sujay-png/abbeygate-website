import { StoreError } from "./api-error";
import { errorCode, getStoreUrl } from "./woocommerce";

export function hasWpAppAuth(): boolean {
  return Boolean(process.env.WP_USERNAME && process.env.WP_APP_PASSWORD);
}

function getWpAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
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
    namespace?: "wp/v2" | "headless/v1";
    /** An image to upload to the media library, instead of a JSON body. */
    file?: { bytes: ArrayBuffer; type: string; name: string };
  } = {},
): Promise<T> {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  const url = new URL(`${getStoreUrl()}/wp-json/${options.namespace ?? "wp/v2"}${normalized}`);
  if (options.params) {
    for (const [k, v] of Object.entries(options.params)) {
      if (v !== undefined) url.searchParams.set(k, String(v));
    }
  }

  const method = options.method ?? "GET";
  if (method !== "GET" && !hasWpAppAuth()) {
    throw new StoreError("WP_USERNAME or WP_APP_PASSWORD is not set");
  }

  const res = await fetch(url.toString(), {
    method,
    headers: {
      ...getWpAuthHeaders(),
      ...(options.file
        ? {
            "Content-Type": options.file.type,
            "Content-Disposition": `attachment; filename="${options.file.name}"`,
          }
        : { "Content-Type": "application/json" }),
    },
    body: options.file?.bytes ?? (options.body !== undefined ? JSON.stringify(options.body) : undefined),
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new StoreError(`WordPress ${res.status}: ${errText.slice(0, 240)}`, res.status, errorCode(errText));
  }

  return (await res.json()) as T;
}
