import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/features/auth/utils/session';
import { checkoutRateLimit } from '@/lib/rate-limit';
import { sanitizeUserError } from '@/lib/error-sanitizer';
import {
  getHeadlessStoreUrl,
  getRequiredHeadlessSecret,
  signTicketToken,
  verifyTicketToken,
} from '@/features/chat/utils/ticket-auth';

export const dynamic = 'force-dynamic';

/**
 * POST /api/chat/ticket
 * Creates a support ticket originated from the Website Live Chat Widget.
 */
export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
    const { success } = await checkoutRateLimit.limit(`chat-ticket:${ip}`);
    if (!success) {
      return NextResponse.json({ success: false, error: 'Too many requests. Please try again shortly.' }, { status: 429 });
    }

    const body = await req.json();
    const session = await getSession();

    const {
      message,
      category = 'general',
      order_id,
      order_items,
      issue_type_label,
      page_url,
      guest_name,
      guest_email,
    } = body;

    if (!message || !message.trim()) {
      return NextResponse.json(
        { success: false, error: 'Please enter a message.' },
        { status: 400 }
      );
    }

    const userId = session?.userId ? Number(session.userId) : 0;
    const effectiveEmail = session?.email || guest_email;
    const effectiveName = guest_name || (session?.email ? session.email.split('@')[0] : 'Visitor');

    if (!userId && (!effectiveEmail || !effectiveEmail.trim())) {
      return NextResponse.json(
        { success: false, error: 'Please provide an email address so our team can follow up.' },
        { status: 400 }
      );
    }

    // Generate professional, clean subject with NO brackets
    let subject = 'Customer Care Enquiry';
    if (order_id) {
      const issueSuffix = issue_type_label ? ` — ${issue_type_label}` : '';
      subject = `Order Enquiry #${order_id}${issueSuffix}`;
    } else if (category === 'artwork_proof') {
      subject = 'Bespoke Branding & Proofing Enquiry';
    } else if (category === 'billing') {
      subject = 'Invoice & Payment Enquiry';
    } else if (body.subject) {
      subject = body.subject.trim();
    }

    const storeUrl = getHeadlessStoreUrl();
    const res = await fetch(`${storeUrl}/wp-json/headless/v1/tickets`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-headless-secret': getRequiredHeadlessSecret(),
      },
      body: JSON.stringify({
        customer_id: userId || 0,
        guest_name: effectiveName,
        guest_email: effectiveEmail,
        subject,
        message: message.trim(),
        category: category || 'general',
        order_id: order_id ? Number(order_id) : null,
        order_items: order_items || null,
        priority: 'normal',
        source: 'website_chat',
      }),
      cache: 'no-store',
    });

    const data = await res.json();

    if (!res.ok || !data.success) {
      console.error('Failed to create ticket from chat:', data);
      return NextResponse.json(
        { success: false, error: sanitizeUserError(data?.message, 'Failed to submit chat message.') },
        { status: res.status || 500 }
      );
    }

    return NextResponse.json({
      success: true,
      ticket_id: data.ticket_id,
      ticket_number: data.ticket_number,
      ticket_token: signTicketToken(data.ticket_id),
      message: 'Message sent successfully.',
    });
  } catch (error: unknown) {
    console.error('Chat ticket creation error:', error);
    return NextResponse.json(
      { success: false, error: sanitizeUserError(error, 'An unexpected error occurred.') },
      { status: 500 }
    );
  }
}

function cleanCustomerMessage(text: string): string {
  if (!text) return '';
  if (text.includes('CUSTOMER MESSAGE:')) {
    const parts = text.split('CUSTOMER MESSAGE:');
    return parts[parts.length - 1].trim();
  }
  if (text.startsWith('📍 SOURCE:') || text.includes('📍 SOURCE:')) {
    const lines = text.split('\n');
    const msgIndex = lines.findIndex((l) => l.includes('CUSTOMER MESSAGE'));
    if (msgIndex !== -1) {
      return lines.slice(msgIndex + 1).join('\n').trim();
    }
    const cleanLines = lines.filter(
      (l) =>
        !l.startsWith('📍 SOURCE:') &&
        !l.startsWith('Channel:') &&
        !l.startsWith('Page:') &&
        !l.startsWith('Customer Name:') &&
        !l.startsWith('Contact Email:') &&
        !l.startsWith('Order Reference:') &&
        !l.startsWith('Selected Item') &&
        !l.startsWith('Issue Type:') &&
        !l.startsWith('---')
    );
    return cleanLines.join('\n').trim();
  }
  return text;
}

/**
 * GET /api/chat/ticket?id=...
 * Retrieves ticket status and threaded messages for an active chat.
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    const token = searchParams.get('token');

    if (!id || !/^\d+$/.test(id)) {
      return NextResponse.json({ success: false, error: 'Missing or invalid ticket ID.' }, { status: 400 });
    }

    const session = await getSession();
    const hasValidToken = verifyTicketToken(id, token);
    if (!session?.userId && !hasValidToken) {
      return NextResponse.json({ success: false, error: 'Unauthorized ticket access.' }, { status: 401 });
    }

    const storeUrl = getHeadlessStoreUrl();
    const customerQuery = session?.userId ? `?customer_id=${session.userId}` : '';

    const res = await fetch(`${storeUrl}/wp-json/headless/v1/tickets/${id}${customerQuery}`, {
      method: 'GET',
      headers: {
        'x-headless-secret': getRequiredHeadlessSecret(),
      },
      cache: 'no-store',
    });

    if (!res.ok) {
      return NextResponse.json({ success: false, error: 'Ticket not found.' }, { status: 404 });
    }

    const data = await res.json();
    const rawTicket = data.ticket || null;

    if (rawTicket) {
      // Strip any [Website Chat] or bracket prefixes from subject
      if (rawTicket.subject) {
        rawTicket.subject = rawTicket.subject.replace(/\[[^\]]+\]\s*/g, '').trim();
      }
      if (rawTicket.message) {
        rawTicket.message = cleanCustomerMessage(rawTicket.message);
      }
      if (Array.isArray(rawTicket.messages)) {
        rawTicket.messages = rawTicket.messages.map((m: any) => ({
          ...m,
          message: m.sender === 'customer' || m.sender === 'user'
            ? cleanCustomerMessage(m.message)
            : m.message,
        }));
      }
    }

    return NextResponse.json({
      success: true,
      ticket: rawTicket,
    });
  } catch (error: unknown) {
    console.error('Chat ticket fetch error:', error);
    return NextResponse.json(
      { success: false, error: sanitizeUserError(error, 'Failed to fetch ticket.') },
      { status: 500 }
    );
  }
}
