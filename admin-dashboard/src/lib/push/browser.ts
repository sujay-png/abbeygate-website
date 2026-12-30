import { api } from "@/lib/api-client";
import { isAppleMobile } from "@/lib/device";

/** Turning order alerts on and off in this browser. */
export type PushState =
  | "unsupported" // this browser cannot, or alerts are not set up on the server
  | "needs-install" // iPhone and iPad: only works from the Home Screen
  | "blocked" // the person blocked alerts, and only they can undo it
  | "off"
  | "on";

function keyToBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const raw = atob(base64url.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(base64url.length / 4) * 4, "="));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (!("serviceWorker" in navigator)) return null;
  const registration = await navigator.serviceWorker.getRegistration("/");
  return (await registration?.pushManager?.getSubscription()) ?? null;
}

const getPublicKey = async () => (await api<{ publicKey: string }>("/api/push")).publicKey;

export async function getPushState(): Promise<PushState> {
  if (!(await getPublicKey())) return "unsupported";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return isAppleMobile() ? "needs-install" : "unsupported";
  }
  if (Notification.permission === "denied") return "blocked";
  return Notification.permission === "granted" && (await currentSubscription()) ? "on" : "off";
}

/** Tells the server this device is still in use. */
export async function renewPush(): Promise<void> {
  const subscription = await currentSubscription();
  if (subscription) await api("/api/push", "POST", subscription);
}

/** Call from a tap or click: browsers only show the question then. */
export async function enablePush(): Promise<PushState> {
  const permission = await Notification.requestPermission();
  if (permission === "denied") return "blocked";
  if (permission !== "granted") return "off";

  await navigator.serviceWorker.register("/sw.js");
  const registration = await navigator.serviceWorker.ready;
  const { pushManager } = registration;
  // A subscription left from an older server key would never receive anything.
  await (await pushManager.getSubscription())?.unsubscribe();
  let subscription: PushSubscription;
  try {
    subscription = await pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyToBytes(await getPublicKey()),
    });
  } catch {
    throw new Error("This browser could not turn on alerts. Try Chrome, Edge or Safari.");
  }
  try {
    await api("/api/push", "POST", subscription);
  } catch (err) {
    await subscription.unsubscribe().catch(() => false);
    throw err;
  }
  // Shows what an alert looks like, and whether this device is set to silence them.
  await registration.showNotification("Order alerts are on", {
    body: "You will be told here when a new order comes in.",
    icon: "/icons/icon-192.png",
    tag: "alerts-on",
  });
  return "on";
}

/** Also called on sign-out, so the next person using this device does not get the alerts. */
export async function disablePush(): Promise<void> {
  try {
    const subscription = await currentSubscription();
    if (!subscription) return;
    // Unsubscribing alone already stops alerts. The server call only tidies up.
    await Promise.all([
      subscription.unsubscribe(),
      fetch("/api/push", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: subscription.endpoint }),
        signal: AbortSignal.timeout(3000),
      }).catch(() => null),
    ]);
  } catch (err) {
    console.warn("Turning off order alerts failed:", err);
  }
}
