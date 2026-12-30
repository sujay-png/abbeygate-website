import { NextResponse } from "next/server";
import { UserError, errorResponse } from "@/lib/api-error";
import { mapTicketMessages, type RawTicketDetail } from "@/lib/inbox";
import { wpFetch } from "@/lib/wp-rest";

type Context = { params: Promise<{ id: string }> };

export async function GET(_req: Request, context: Context) {
  try {
    const id = Number((await context.params).id);
    return NextResponse.json(
      mapTicketMessages(await wpFetch<RawTicketDetail>(`/tickets/${id}`, { namespace: "headless/v1" })),
    );
  } catch (err) {
    return errorResponse(err, "The conversation could not be loaded.");
  }
}

/** Uses the same WordPress route as its own ticket screen, which also emails the customer. */
export async function POST(req: Request, context: Context) {
  try {
    const id = Number((await context.params).id);
    const { message, resolve } = (await req.json()) as { message?: string; resolve?: boolean };
    if (!message?.trim()) throw new UserError("Write a reply first.");
    await wpFetch(`/tickets/${id}/staff-reply`, {
      method: "POST",
      namespace: "headless/v1",
      body: { message: message.trim(), new_status: resolve ? "resolved" : "waiting_customer" },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "The reply could not be sent.");
  }
}

export async function PUT(req: Request, context: Context) {
  try {
    const id = Number((await context.params).id);
    const { resolved } = (await req.json()) as { resolved?: boolean };
    await wpFetch(`/staff/tickets/${id}/status`, {
      method: "POST",
      namespace: "headless/v1",
      body: { status: resolved ? "resolved" : "open" },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "The ticket could not be updated.");
  }
}
