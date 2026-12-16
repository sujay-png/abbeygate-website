import { beforeEach, describe, expect, it, vi } from 'vitest';

const { createSession, linkPendingOrders, savePendingOrderLink, request } = vi.hoisted(() => ({
  createSession: vi.fn(), linkPendingOrders: vi.fn(), savePendingOrderLink: vi.fn(), request: vi.fn(),
}));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('@/lib/rate-limit', () => ({ authRateLimit: { limit: async () => ({ success: true }) } }));
vi.mock('@/lib/woocommerce/config', () => ({ getWooStoreUrl: () => 'https://store.test' }));
vi.mock('@/lib/woocommerce/client', () => ({ woocommerceApi: { request } }));
vi.mock('@/features/checkout/services/link-guest-order', () => ({ linkPendingOrders, savePendingOrderLink }));
vi.mock('../utils/session', () => ({ createSession }));

import { requestPasswordReset, resetCustomerPassword } from './reset';

const form = (values: Record<string, string>) => {
  const data = new FormData();
  Object.entries(values).forEach(([k, v]) => data.set(k, v));
  return data;
};
const newPassword = { key: 'k', password: 'test-value-1', confirmPassword: 'test-value-1' };
const user = { id: 7, email: 'a@example.com', roles: ['customer'] };

/** The store accepts the reset, and lets `username` (only) log in. */
function mockStore(username: string) {
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    const ok = !url.endsWith('/login') || JSON.parse(String(init.body)).username === username;
    return { ok, json: async () => ({ success: ok, user }) };
  }));
}

beforeEach(() => vi.resetAllMocks());

describe('password reset from the order confirmation page', () => {
  it('remembers the order when requesting the email', async () => {
    mockStore('');
    savePendingOrderLink.mockResolvedValue(true);
    const result = await requestPasswordReset(null, form({ email: 'a@example.com', orderId: '50', orderKey: 'key' }));
    expect(result).toMatchObject({ success: true, orderSaved: true });
    expect(savePendingOrderLink).toHaveBeenCalledWith('a@example.com', expect.objectContaining({ orderId: '50', orderKey: 'key' }));
  });

  it('links the order and signs the customer in after the reset', async () => {
    mockStore('buyer');
    linkPendingOrders.mockResolvedValue(1);
    const result = await resetCustomerPassword(null, form({ ...newPassword, login: 'buyer' }));
    expect(result).toMatchObject({ success: true, orderSaved: true });
    expect(createSession).toHaveBeenCalledWith(7, 'a@example.com', ['customer']);
  });

  it('handles reset links that carry a user ID', async () => {
    mockStore('a@example.com');
    request.mockResolvedValue({ email: 'a@example.com' });
    linkPendingOrders.mockResolvedValue(1);
    expect(await resetCustomerPassword(null, form({ ...newPassword, login: '7' }))).toMatchObject({ orderSaved: true });
  });

  it('leaves an ordinary reset unchanged', async () => {
    mockStore('buyer');
    linkPendingOrders.mockResolvedValue(0);
    const result = await resetCustomerPassword(null, form({ ...newPassword, login: 'buyer' }));
    expect(result).toEqual({ success: true, message: 'Password successfully updated! You can now log in.' });
    expect(createSession).not.toHaveBeenCalled();
  });
});
