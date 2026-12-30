import { createHash } from "node:crypto";
import type { Device } from "./subscription";

/** Devices that asked for alerts, kept in the same Upstash Redis store the storefront uses. */
const KEY = "admin-panel:push-devices";
/** The app renews this each time it opens, so a phone nobody signs in on stops getting alerts. */
const KEEP_MS = 30 * 24 * 60 * 60 * 1000;

type Saved = Device & { seen: number };

export const hasDeviceStore = () =>
  Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);

async function redis<T>(...command: string[]): Promise<T> {
  const res = await fetch(process.env.UPSTASH_REDIS_REST_URL!, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.UPSTASH_REDIS_REST_TOKEN}` },
    body: JSON.stringify(command),
    cache: "no-store",
  });
  const json = (await res.json()) as { result: T; error?: string };
  if (!res.ok || json.error) throw new Error(`Redis ${res.status}: ${json.error}`);
  return json.result;
}

const fieldFor = (endpoint: string) => createHash("sha256").update(endpoint).digest("hex");

/** Returns true when this device was not saved before. */
export async function saveDevice(device: Device): Promise<boolean> {
  const saved: Saved = { ...device, seen: Date.now() };
  return (await redis<number>("HSET", KEY, fieldFor(device.endpoint), JSON.stringify(saved))) === 1;
}

export async function removeDevices(endpoints: string[]): Promise<void> {
  if (endpoints.length > 0) await redis("HDEL", KEY, ...endpoints.map(fieldFor));
}

export async function listDevices(): Promise<Device[]> {
  const all = (await redis<string[]>("HVALS", KEY)).map((value) => JSON.parse(value) as Saved);
  const cutoff = Date.now() - KEEP_MS;
  await removeDevices(all.filter((d) => d.seen < cutoff).map((d) => d.endpoint));
  return all.filter((d) => d.seen >= cutoff);
}
