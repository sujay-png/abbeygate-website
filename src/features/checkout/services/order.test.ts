import { beforeEach, expect, it, vi } from 'vitest';

const { request, getCheckoutSession, updateCheckoutSession } = vi.hoisted(() => ({
  request: vi.fn(), getCheckoutSession: vi.fn(), updateCheckoutSession: vi.fn(),
}));
vi.mock('@/lib/woocommerce/client', () => ({ woocommerceApi: { request } }));
vi.mock('./session', () => ({
  getCheckoutSession, updateCheckoutSession, acquireCheckoutOrderLock: async () => true, releaseCheckoutOrderLock: async () => {},
}));
vi.mock('@/features/account/services/orders', () => ({ invalidateCustomerOrdersCache: vi.fn(), findCustomerIdByEmail: async () => 0 }));

import { createOrderFromSession } from './order';

const pay = () =>
  createOrderFromSession({
    sessionId: 's1', paymentMethod: 'stripe', billingDetails: { name: 'A B', email: 'a@example.com' },
    extraMeta: [{ key: '_stripe_intent_id', value: 'pi_1' }],
  });
const created = () => request.mock.calls.filter(([, options]) => options?.method === 'POST');

beforeEach(() => {
  vi.resetAllMocks();
  getCheckoutSession.mockResolvedValue({
    id: 's1',
    quote: { lines: [{ productId: '1179', name: 'Diary', quantity: 1, unitPrice: 14.58, lineTotal: 14.58 }], discount: 0, shipping: { label: 'Delivery', cost: 15.75 }, total: 36.4 },
  });
  updateCheckoutSession.mockResolvedValue(null);
});

it('creates the order for a new payment', async () => {
  request.mockImplementation(async (_path, options) => (options?.method === 'POST' ? { id: 60, order_key: 'k', number: '60' } : []));
  expect(await pay()).toMatchObject({ status: 'created', orderId: 60 });
  expect(created()).toHaveLength(1);
});

it('does not create a second order when a retry follows a timeout', async () => {
  request.mockResolvedValue([{ id: 60, order_key: 'k', meta_data: [{ key: '_stripe_intent_id', value: 'pi_1' }] }]);
  expect(await pay()).toEqual({ status: 'already_exists', orderId: 60, orderKey: 'k' });
  expect(created()).toHaveLength(0);
});

it('still creates the order when the payment has no email (WooCommerce rejects a blank one)', async () => {
  request.mockImplementation(async (_path, options) => (options?.method === 'POST' ? { id: 61, order_key: 'k' } : []));
  const result = await createOrderFromSession({
    sessionId: 's1', paymentMethod: 'stripe', billingDetails: { name: 'A B', email: '' },
    extraMeta: [{ key: '_stripe_intent_id', value: 'pi_2' }],
  });
  expect(result).toMatchObject({ status: 'created', orderId: 61 });
  expect(JSON.parse(JSON.stringify(created()[0][1].body.billing))).not.toHaveProperty('email');
});
