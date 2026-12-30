import assert from "node:assert/strict";
import { test } from "node:test";
import { mapInbox, readAnswers } from "./inbox.ts";

const CONTENT =
  "<h2>Details</h2>\n<strong>Name:</strong> Jo O&#039;Neil<br/>\n<strong>Email:</strong> jo@example.test<br/>\n<strong>Phone:</strong> <br/>\n<strong>Company:</strong> A &amp; B<br/>\n<br/>\n<h2>Project Details</h2>\n<strong>Quantity:</strong> 50<br/>\n<strong>Notes:</strong><br/>First line<br />\nNote: second<br/>\n";
const NOW = Date.parse("2026-12-30T12:00:00Z");
const enquiry = (over = {}) => ({
  id: 1, title: "Quote Request: A", content: CONTENT, status: "", created_at: "2026-12-29T10:00:00Z", replies: [], ...over,
});
const ticket = (over = {}) => ({
  id: 2, ticket_number: "#ABY-1", subject: "Hi", customer_name: "Sam", customer_email: "s@example.test",
  category: "billing", status: "open", order_id: "", last_reply_by: "customer", updated_at: "2026-12-29T10:00:00Z", ...over,
});

test("form answers are read, blanks dropped and several lines kept", () => {
  assert.deepEqual(readAnswers(CONTENT), [
    { label: "Name", value: "Jo O'Neil" },
    { label: "Email", value: "jo@example.test" },
    { label: "Company", value: "A & B" },
    { label: "Quantity", value: "50" },
    { label: "Notes", value: "First line\nNote: second" },
  ]);
});

test("only recent unanswered enquiries wait for a reply", () => {
  const done = (over: object) => mapInbox({ enquiries: [enquiry(over)], tickets: [] }, NOW).enquiries[0].done;
  assert.equal(done({}), false);
  assert.equal(done({ created_at: "2026-10-01T10:00:00Z" }), true);
  assert.equal(done({ created_at: "2026-10-01T10:00:00Z", status: "new" }), false);
  assert.equal(done({ status: "done" }), true);
});

test("a ticket waits for staff until staff reply or resolve it", () => {
  const state = (over: object) => mapInbox({ enquiries: [], tickets: [ticket(over)] }, NOW).tickets[0].state;
  assert.equal(state({}), "to-reply");
  assert.equal(state({ status: "waiting_customer", last_reply_by: "staff" }), "waiting");
  assert.equal(state({ status: "open", last_reply_by: "customer" }), "to-reply");
  assert.equal(state({ status: "resolved" }), "resolved");
});
