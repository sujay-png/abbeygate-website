/** Calls the dashboard's own API. Errors carry a message that is safe to show. */
export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const isFile = body instanceof Blob;
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      cache: "no-store",
      headers: body === undefined ? undefined : { "Content-Type": isFile ? body.type : "application/json" },
      body: body === undefined ? undefined : isFile ? body : JSON.stringify(body),
    });
  } catch {
    throw new Error("No connection. Check your internet and try again.");
  }
  if (res.status === 401) {
    // Full reload, so no store data is carried across a sign-in change.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/login");
    throw new Error("Please sign in again.");
  }
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(json.error || "Something went wrong. Please try again.");
  return json;
}

export const messageOf = (err: unknown) =>
  err instanceof Error ? err.message : "Something went wrong. Please try again.";
