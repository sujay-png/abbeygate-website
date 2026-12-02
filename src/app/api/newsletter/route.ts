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

    // Honeypot triggered: pretend success silently so bots don't retry
    if (honeypot) {
      return NextResponse.json({
        success: true,
        message: 'Thank you for signing up!',
      });
    }

    if (!email || !EMAIL_RE.test(email)) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid email address.' },
        { status: 400 },
      );
    }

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
      headers: {
        Accept: 'application/javascript, application/json',
      },
      signal: AbortSignal.timeout(8000),
    });

    const rawText = await mcRes.text();
    const jsonMatch = rawText.match(/^mcCallback\(([\s\S]*)\);?\s*$/);
    if (!jsonMatch) {
      return NextResponse.json(
        { success: false, error: 'Unable to complete signup right now. Please try again.' },
        { status: 502 },
      );
    }

    const parsed = JSON.parse(jsonMatch[1]) as { result?: string; msg?: string };

    if (parsed.result === 'success') {
      const cleaned = cleanMailchimpMessage(parsed.msg || '');
      return NextResponse.json({
        success: true,
        message: cleaned || 'Thank you for signing up!',
      });
    }

    const rawMsg = parsed.msg || '';
    if (rawMsg.toLowerCase().includes('already subscribed')) {
      return NextResponse.json({
        success: true,
        alreadySubscribed: true,
        message: 'You are already subscribed with this email address.',
      });
    }

    const cleanedError = cleanMailchimpMessage(rawMsg);
    return NextResponse.json(
      {
        success: false,
        error: cleanedError || 'Could not subscribe. Please check your email and try again.',
      },
      { status: 400 },
    );
  } catch (error) {
    console.error('[Newsletter] Signup error:', error);
    return NextResponse.json(
      { success: false, error: 'Something went wrong. Please try again later.' },
      { status: 500 },
    );
  }
}
