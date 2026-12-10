import { NextRequest, NextResponse } from 'next/server';
import { enquiryRateLimit } from '@/lib/rate-limit';

const MAILCHIMP_JSON_ENDPOINT =
  'https://abbeygatemanufacturing.us13.list-manage.com/subscribe/post-json';
const MAILCHIMP_U = '98ee814e4746bc18b8377ffdd';
const MAILCHIMP_ID = '240c74cc41';
const MAILCHIMP_F_ID = '008707e9f0';
const MAILCHIMP_TAGS = '7264559';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function cleanMailchimpMessage(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^\d+\s*-\s*/, '')
    .trim();
}

type SubscribeResult =
  | { ok: true; alreadySubscribed: boolean; message: string }
  | { ok: false; status: number; error: string };

async function subscribeToNewsletter(email: string, fname: string): Promise<SubscribeResult> {
  const params = new URLSearchParams({
    u: MAILCHIMP_U,
    id: MAILCHIMP_ID,
    f_id: MAILCHIMP_F_ID,
    tags: MAILCHIMP_TAGS,
    EMAIL: email,
    FNAME: fname,
    c: 'mcCallback',
  });

  const mcRes = await fetch(`${MAILCHIMP_JSON_ENDPOINT}?${params.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/javascript, application/json' },
    signal: AbortSignal.timeout(8000),
  });

  const rawText = await mcRes.text();
  const jsonMatch = rawText.match(/^mcCallback\(([\s\S]*)\);?\s*$/);
  if (!jsonMatch) {
    return { ok: false, status: 502, error: 'Unable to complete signup right now. Please try again.' };
  }

  const parsed = JSON.parse(jsonMatch[1]) as { result?: string; msg?: string };
  const rawMsg = parsed.msg || '';

  if (parsed.result === 'success') {
    return { ok: true, alreadySubscribed: false, message: cleanMailchimpMessage(rawMsg) || 'Thank you for signing up!' };
  }
  if (rawMsg.toLowerCase().includes('already subscribed')) {
    return { ok: true, alreadySubscribed: true, message: 'You are already subscribed to our newsletter.' };
  }
  return {
    ok: false,
    status: 400,
    error: cleanMailchimpMessage(rawMsg) || 'Could not subscribe. Please check your email and try again.',
  };
}

/** Brochure emails are sent by WordPress (snippet "Headless Form Submissions", route headless/v1/brochure-request). */
async function sendBrochure(email: string, fname: string): Promise<boolean> {
  const wpUrl = process.env.WOOCOMMERCE_STORE_URL || 'https://dashboard.abbeygate-business.com';
  const secret = process.env.WP_HEADLESS_SECRET;
  if (!secret) {
    console.error('[Newsletter] WP_HEADLESS_SECRET is not set; cannot send brochure.');
    return false;
  }

  const res = await fetch(`${wpUrl}/wp-json/headless/v1/brochure-request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-headless-secret': secret },
    body: JSON.stringify({ email, fname }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    console.error('[Newsletter] Brochure request failed:', res.status, await res.text().catch(() => ''));
    return false;
  }
  return true;
}

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get('x-forwarded-for') || '127.0.0.1';
    const { success } = await enquiryRateLimit.limit(ip);
    if (!success) {
      return NextResponse.json(
        { success: false, error: 'Too many signup attempts. Please try again in a minute.' },
        { status: 429 },
      );
    }

    const body = await req.json().catch(() => null);
    const email = typeof body?.email === 'string' ? body.email.trim() : '';
    const fname = typeof body?.fname === 'string' ? body.fname.trim() : '';
    const honeypot = typeof body?.honeypot === 'string' ? body.honeypot.trim() : '';
    // Separate consent options. Older clients that don't send `newsletter` are treated as a newsletter signup.
    const wantsNewsletter = body?.newsletter === undefined ? true : body.newsletter === true;
    const wantsBrochure = body?.brochure === true;

    // Honeypot triggered: pretend success silently so bots don't retry
    if (honeypot) {
      return NextResponse.json({ success: true, message: 'Thank you!' });
    }

    if (!email || !EMAIL_RE.test(email)) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid email address.' },
        { status: 400 },
      );
    }

    if (!wantsNewsletter && !wantsBrochure) {
      return NextResponse.json(
        { success: false, error: 'Please choose the newsletter, the brochure, or both.' },
        { status: 400 },
      );
    }

    const [newsletter, brochureSent] = await Promise.all([
      wantsNewsletter ? subscribeToNewsletter(email, fname) : Promise.resolve(null),
      wantsBrochure ? sendBrochure(email, fname) : Promise.resolve(false),
    ]);

    if (newsletter && !newsletter.ok && !brochureSent) {
      return NextResponse.json({ success: false, error: newsletter.error }, { status: newsletter.status });
    }
    if (wantsBrochure && !brochureSent && !newsletter?.ok) {
      return NextResponse.json(
        { success: false, error: 'We could not send the brochure right now. Please try again later.' },
        { status: 502 },
      );
    }

    const parts: string[] = [];
    if (newsletter?.ok) parts.push(newsletter.message);
    else if (newsletter && !newsletter.ok) parts.push(`Newsletter signup didn't go through: ${newsletter.error}`);
    if (wantsBrochure) {
      parts.push(
        brochureSent
          ? 'Your copy of our brochure is on its way to your inbox.'
          : 'We could not send the brochure right now. Please try again later.',
      );
    }

    return NextResponse.json({
      success: true,
      alreadySubscribed: newsletter?.ok ? newsletter.alreadySubscribed : false,
      brochureSent,
      message: parts.join(' '),
    });
  } catch (error) {
    console.error('[Newsletter] Signup error:', error);
    return NextResponse.json(
      { success: false, error: 'Something went wrong. Please try again later.' },
      { status: 500 },
    );
  }
}
