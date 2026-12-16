import { NextRequest, NextResponse } from 'next/server';
import { createSession } from '@/features/auth/utils/session';
import { linkGuestOrder } from '@/features/checkout/services/link-guest-order';
import { enquiryRateLimit } from '@/lib/rate-limit';
import { getWooStoreUrl } from '@/lib/woocommerce/config';

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
    const { success } = await enquiryRateLimit.limit(`claim-order:${ip}`);
    if (!success) {
      return NextResponse.json({ error: 'Too many requests. Please try again shortly.' }, { status: 429 });
    }

    const { username, password, orderId, orderKey, stripeIntentId, stripeClientSecret } = await req.json();

    if (!username || !password) {
      return NextResponse.json({ error: 'Username/Email and password are required' }, { status: 400 });
    }

    const storeUrl = getWooStoreUrl();

    // 1. Authenticate with headless login endpoint
    const response = await fetch(`${storeUrl}/wp-json/headless/v1/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-headless-secret': process.env.WP_HEADLESS_SECRET || '',
      },
      body: JSON.stringify({ username, password }),
      cache: 'no-store',
    });

    const data = await response.json().catch(() => null);

    if (!response.ok || !data?.success) {
      return NextResponse.json({ error: data?.message || 'Invalid email or password.' }, { status: 401 });
    }

    const customerId = data.user.id;
    const userEmail = String(data.user.email || '').trim().toLowerCase();

    // 2. Log customer in to the Next.js session
    await createSession(customerId, data.user.email, data.user.roles, { emailVerified: true });

    // 3. Link the guest order they just placed, if the proof checks out and nobody else owns it
    await linkGuestOrder(Number(customerId), userEmail, {
      orderId: orderId ? String(orderId) : undefined,
      orderKey: typeof orderKey === 'string' ? orderKey : undefined,
      stripeIntentId: stripeIntentId ? String(stripeIntentId) : undefined,
      stripeClientSecret: typeof stripeClientSecret === 'string' ? stripeClientSecret : undefined,
    });

    return NextResponse.json({ success: true, customerId });
  } catch (error: any) {
    console.error('Claim order error:', error);
    return NextResponse.json({ error: 'Failed to authenticate and link order.' }, { status: 500 });
  }
}
