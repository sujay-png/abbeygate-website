import { NextResponse } from "next/server";
import { UserError, errorResponse } from "@/lib/api-error";
import { wpFetch } from "@/lib/wp-rest";

type Context = { params: Promise<{ id: string }> };

/** Emails the reply to the customer. It is saved on the enquiry only once the email has gone. */
export async function POST(req: Request, context: Context) {
  try {
    const id = Number((await context.params).id);
    const { message } = (await req.json()) as { message?: string };
    if (!message?.trim()) throw new UserError("Write a reply first.");
    await wpFetch(`/staff/enquiries/${id}/reply`, {
      method: "POST",
      namespace: "headless/v1",
      body: { message: message.trim() },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "The reply could not be sent.");
  }
}

export async function PUT(req: Request, context: Context) {
  try {
    const id = Number((await context.params).id);
    const { done } = (await req.json()) as { done?: boolean };
    await wpFetch(`/staff/enquiries/${id}/status`, {
      method: "POST",
      namespace: "headless/v1",
      body: { status: done ? "done" : "new" },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "The enquiry could not be updated.");
  }
}
