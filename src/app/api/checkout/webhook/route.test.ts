import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextRequest } from 'next/server';

const { captureMessage, createOrderFromSession, retrieve, update } = vi.hoisted(() => ({
  captureMessage: vi.fn(), createOrderFromSession: vi.fn(), retrieve: vi.fn(), update: vi.fn(),
}));
const intent = { id: 'pi_1', amount: 3640, currency: 'gbp', latest_charge: 'ch_1', metadata: { checkoutSessionId: 's1' } };

vi.mock('@sentry/nextjs', () => ({ captureMessage, flush: vi.fn() }));
vi.mock('@/features/checkout/services/order', () => ({ createOrderFromSession }));
vi.mock('@/lib/stripe/client', () => ({
  getStripeClient: () => ({
    webhooks: { constructEvent: () => ({ type: 'payment_intent.succeeded', data: { object: intent } }) },
    paymentIntents: { retrieve, update },
    charges: { update },
  }),
}));

import { POST } from './route';

const deliver = () =>
  POST(new Request('https://shop.test', { method: 'POST', body: '{}', headers: { 'stripe-signature': 'x' } }) as unknown as NextRequest);

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
  process.env.STRIPE_WEBHOOK_SECRET = 'test';
});

describe('Stripe webhook', () => {
  it('fails loudly, so Stripe retries, when a paid order has no session', async () => {
    createOrderFromSession.mockResolvedValue({ status: 'not_found' });
    retrieve.mockResolvedValue(intent);
    expect((await deliver()).status).toBe(500);
    expect(captureMessage).toHaveBeenCalledOnce();
  });

  it('accepts a late retry when the order already exists', async () => {
    createOrderFromSession.mockResolvedValue({ status: 'not_found' });
    retrieve.mockResolvedValue({ ...intent, metadata: { ...intent.metadata, order_id: '50' } });
    expect((await deliver()).status).toBe(200);
    expect(captureMessage).not.toHaveBeenCalled();
  });

  it('asks Stripe to retry when WooCommerce fails', async () => {
    createOrderFromSession.mockRejectedValue(new Error('508'));
    expect((await deliver()).status).toBe(500);
    expect(captureMessage).toHaveBeenCalledOnce();
  });
});
