import { beforeEach, expect, it, vi } from 'vitest';

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('./client', () => ({ woocommerceApi: { request } }));

import { formatOrderStatus, listOrders } from './orders';

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

it('asks for custom statuses, which WooCommerce leaves out by default', async () => {
  request.mockResolvedValue([{ id: 6804 }]);
  expect(await listOrders('customer=7')).toEqual([{ id: 6804 }]);
  expect(request.mock.calls[0][0]).toMatch(/^\/orders\?customer=7&status=.*with-sales.*in-production/);
});

it('falls back to the default list if a status no longer exists, but not for other errors', async () => {
  request.mockRejectedValueOnce(new Error('WooCommerce API error (400): Invalid parameter(s): status')).mockResolvedValueOnce([]);
  expect(await listOrders('customer=7')).toEqual([]);
  expect(request).toHaveBeenLastCalledWith('/orders?customer=7', { revalidate: false });

  request.mockReset().mockRejectedValue(new Error('timeout'));
  await expect(listOrders('customer=7')).rejects.toThrow('timeout');
  expect(request).toHaveBeenCalledOnce();
});

it('makes statuses readable', () => {
  expect(formatOrderStatus('with-sales')).toBe('with sales');
});
