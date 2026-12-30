import type { Enquiry, Inbox, Ticket, TicketMessage } from "@/types/admin";

export type RawInbox = {
  enquiries: Array<{
    id: number;
    title: string;
    content: string;
    status: string;
    created_at: string;
    replies: Array<{ message: string; created_at: string }>;
  }>;
  tickets: Array<{
    id: number;
    ticket_number: string;
    subject: string;
    customer_name: string;
    customer_email: string;
    category: string;
    status: string;
    order_id: string | number;
    last_reply_by: string;
    updated_at: string;
  }>;
};

export type RawTicketDetail = {
  ticket: {
    order_items?: string | null;
    messages: Array<{ id: number | string; sender: string; author_name: string; message: string; created_at: string }>;
  };
};

/** Enquiries older than this were answered by email before the panel existed, so they do not count as waiting. */
const STILL_NEW_DAYS = 30;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " ", rsquo: "'" };

function plain(html: string): string {
  return html
    .replace(/<br\s*\/?>\r?\n?/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&#0?(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&([a-z]+);/gi, (all, name) => ENTITIES[name.toLowerCase()] ?? all)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** The website form saves its answers as "<strong>Label:</strong> value<br/>". */
export function readAnswers(content: string): Array<{ label: string; value: string }> {
  return [...content.matchAll(/<strong>([^<:]+):<\/strong>([\s\S]*?)(?=<strong>[^<:]+:<\/strong>|<h2>|$)/g)]
    .map(([, label, value]) => ({ label: label.trim(), value: plain(value) }))
    .filter((a) => a.value !== "");
}

function mapEnquiry(e: RawInbox["enquiries"][number], now: number): Enquiry {
  const answers = readAnswers(e.content);
  const get = (label: string) => answers.find((a) => a.label === label)?.value ?? "";
  const isOld = now - new Date(e.created_at).getTime() > STILL_NEW_DAYS * 86_400_000;
  return {
    id: e.id,
    type: /^quote request/i.test(e.title) ? "Quote request" : "Contact form",
    name: get("Name") || plain(e.title),
    company: get("Company"),
    email: get("Email"),
    date: e.created_at,
    done: e.status ? e.status === "done" : isOld,
    message: get("Notes") || get("Comments"),
    details: answers.filter((a) => !["Name", "Company", "Email", "Notes", "Comments"].includes(a.label)),
    replies: e.replies.map((r) => ({ message: r.message, date: r.created_at })),
  };
}

const CATEGORIES: Record<string, string> = {
  order_issue: "Order",
  delivery_tracking: "Delivery",
  artwork_proof: "Artwork",
  product_quality: "Product quality",
  return_refund: "Return or refund",
  billing: "Invoice or payment",
};

function mapTicket(t: RawInbox["tickets"][number]): Ticket {
  const closed = t.status === "resolved" || t.status === "closed";
  return {
    id: t.id,
    number: t.ticket_number.replace(/^#/, ""),
    subject: plain(t.subject),
    customer: plain(t.customer_name).trim() || "Customer",
    email: t.customer_email,
    category: CATEGORIES[t.category] ?? "General",
    orderId: t.order_id ? String(t.order_id) : "",
    date: t.updated_at,
    state: closed ? "resolved" : t.last_reply_by === "staff" && t.status === "waiting_customer" ? "waiting" : "to-reply",
  };
}

export const mapInbox = (raw: RawInbox, now = Date.now()): Inbox => ({
  enquiries: raw.enquiries.map((e) => mapEnquiry(e, now)),
  tickets: raw.tickets.map(mapTicket),
});

export const mapTicketMessages = (raw: RawTicketDetail): TicketMessage[] =>
  raw.ticket.messages.map((m) => ({
    id: String(m.id),
    fromStaff: m.sender === "staff",
    author: plain(m.author_name),
    message: plain(m.message),
    date: m.created_at,
  }));
