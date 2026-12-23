import { getWooStoreUrl } from '@/lib/woocommerce/config';
import {
  DEFAULT_SHIPPING_RULES,
  mergeShippingRules,
  type ShippingRules,
} from '../utils/shipping';

/**
 * Fetches client-editable shipping pricing rules from WordPress
 * (WooCommerce -> Shipping Rules -> /wp-json/headless/v1/shipping-rules).
 * Falls back safely to DEFAULT_SHIPPING_RULES if the endpoint is unavailable.
 */
export async function getShippingRules(): Promise<ShippingRules> {
  try {
    const baseUrl = getWooStoreUrl().replace(/\/+$/, '');
    const res = await fetch(`${baseUrl}/wp-json/headless/v1/shipping-rules`, {
      next: { revalidate: 300, tags: ['shipping-rules'] },
    });
    if (!res.ok) return DEFAULT_SHIPPING_RULES;
    const data = (await res.json()) as { rules?: Partial<Record<keyof ShippingRules, unknown>> };
    return mergeShippingRules(data?.rules);
  } catch {
    return DEFAULT_SHIPPING_RULES;
  }
}
