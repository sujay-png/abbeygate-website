import { NextResponse } from "next/server";
import { DEFAULT_WP_ORDER_STATUSES } from "@/data/order-statuses";
import type { OrderStatusOption } from "@/types/admin";

type WcOrderTotal = {
  slug: string;
  name: string;
  total: number;
};

/**
 * READ-ONLY endpoint that fetches WooCommerce's live order statuses
 * (including custom statuses like with-sales, awaiting-artwork, etc.).
 * Falls back cleanly to Abbeygate's repo status list if .env.local keys are missing.
 */
export async function GET() {
  const rawUrl = (
    process.env.WOOCOMMERCE_STORE_URL || "https://dashboard.abbeygate-business.com"
  )
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/wp-json.*$/i, "");

  const consumerKey = process.env.WOOCOMMERCE_CONSUMER_KEY;
  const consumerSecret = process.env.WOOCOMMERCE_CONSUMER_SECRET;

  if (!consumerKey || !consumerSecret) {
    return NextResponse.json({
      source: "fallback",
      message:
        "Add WOOCOMMERCE_CONSUMER_KEY and WOOCOMMERCE_CONSUMER_SECRET to admin-dashboard/.env.local to fetch live WP counts.",
      statuses: DEFAULT_WP_ORDER_STATUSES,
    });
  }

  try {
    const auth = Buffer.from(`${consumerKey}:${consumerSecret}`).toString("base64");
    const response = await fetch(`${rawUrl}/wp-json/wc/v3/reports/orders/totals`, {
      method: "GET",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(`WooCommerce responded ${response.status}`);
    }

    const totals = (await response.json()) as WcOrderTotal[];
    const statuses: OrderStatusOption[] = totals.map((item) => ({
      slug: item.slug.replace(/^wc-/, ""),
      name: item.name,
      total: Number(item.total ?? 0),
    }));

    return NextResponse.json({
      source: "woocommerce",
      statuses: statuses.length > 0 ? statuses : DEFAULT_WP_ORDER_STATUSES,
    });
  } catch (err) {
    console.warn("[admin-dashboard] Failed to fetch WP order statuses:", err);
    return NextResponse.json({
      source: "fallback",
      message: "Could not reach WooCommerce — showing repo order statuses.",
      statuses: DEFAULT_WP_ORDER_STATUSES,
    });
  }
}
