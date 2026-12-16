import { woocommerceApi } from './client';

/**
 * WooCommerce's default order list leaves out the store's custom statuses, so an order would vanish
 * from the website once staff moved it to, say, "With Sales". They have to be asked for by name.
 */
const ORDER_STATUSES = [
  'pending', 'processing', 'on-hold', 'completed', 'cancelled', 'refunded', 'failed',
  'with-sales', 'awaiting-artwork', 'in-production', 'awaiting-despatch', 'shipped-tracking',
].join(',');

/** Lists orders in every status. `query` is the rest of the query string, e.g. `customer=7&per_page=50`. */
export async function listOrders<T>(query: string, revalidate: number | false = false): Promise<T[]> {
  try {
    return await woocommerceApi.request<T[]>(`/orders?${query}&status=${ORDER_STATUSES}`, { revalidate });
  } catch (err) {
    // WooCommerce rejects the whole request if one of these statuses has since been removed.
    if (!/status/i.test(err instanceof Error ? err.message : '')) throw err;
    console.warn('WooCommerce rejected the order status list; custom statuses will be missing:', err);
    return woocommerceApi.request<T[]>(`/orders?${query}`, { revalidate });
  }
}

/** "with-sales" -> "with sales" */
export function formatOrderStatus(status: string): string {
  return status.replace(/-/g, ' ');
}
