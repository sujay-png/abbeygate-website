export type Device = { endpoint: string; keys: { p256dh: string; auth: string } };

/**
 * Browsers' own push services. The server sends requests to the address a
 * browser gives it, so anything else is refused.
 */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/, // Chrome, Edge on Android, Samsung Internet
  /^([a-z0-9-]+\.)+push\.apple\.com$/, // Safari, iPhone
  /^([a-z0-9-]+\.)+push\.services\.mozilla\.com$/, // Firefox
  /^([a-z0-9-]+\.)+notify\.windows\.com$/, // Edge on Windows
];

export function isPushServiceUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 1000) return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.port === "" &&
      url.username === "" &&
      PUSH_HOSTS.some((host) => host.test(url.hostname))
    );
  } catch {
    return false;
  }
}

/** Returns only the fields needed, or null when it is not a real browser subscription. */
export function parseDevice(value: unknown): Device | null {
  const { endpoint, keys } = (value ?? {}) as Partial<Device>;
  if (!isPushServiceUrl(endpoint)) return null;
  if (!/^[\w-]{80,100}=*$/.test(String(keys?.p256dh)) || !/^[\w-]{20,30}=*$/.test(String(keys?.auth))) return null;
  return { endpoint, keys: { p256dh: keys!.p256dh, auth: keys!.auth } };
}
