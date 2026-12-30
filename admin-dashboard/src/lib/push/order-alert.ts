import { formatGBP } from "../format.ts";

export type PushMessage = {
  title: string;
  body: string;
  /** Screen to open when the alert is clicked. */
  view: string;
  /** A newer alert with the same tag replaces the older one. */
  tag: string;
};

type NewOrder = {
  id?: number;
  number?: string;
  status?: string;
  total?: string;
  billing?: { first_name?: string; last_name?: string; company?: string };
  line_items?: Array<{ quantity?: number }>;
};

/** Paid by card, or waiting for a bank transfer. Drafts and failed payments are not news. */
const NEW_ORDER_STATUSES = ["processing", "on-hold"];

export function buildOrderAlert(order: NewOrder): PushMessage | null {
  if (!order.id || !NEW_ORDER_STATUSES.includes(order.status || "")) return null;
  const name =
    order.billing?.company || [order.billing?.first_name, order.billing?.last_name].filter(Boolean).join(" ");
  const items = (order.line_items || []).reduce((sum, line) => sum + Number(line.quantity || 0), 0);
  return {
    title: `New order: ${formatGBP(Number(order.total || 0))}`,
    body: [
      name || "Customer",
      `${items} ${items === 1 ? "item" : "items"}`,
      order.status === "on-hold" ? "awaiting bank transfer" : "",
    ]
      .filter(Boolean)
      .join(", "),
    view: "orders",
    tag: `order-${order.id}`,
  };
}
