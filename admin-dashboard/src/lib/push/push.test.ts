import assert from "node:assert/strict";
import { test } from "node:test";
import { buildOrderAlert } from "./order-alert.ts";
import { isPushServiceUrl, parseDevice } from "./subscription.ts";

const order = {
  id: 7001,
  status: "processing",
  total: "412.50",
  billing: { company: "Northgate Legal LLP", first_name: "A" },
  line_items: [{ quantity: 40 }, { quantity: 10 }],
};

test("a paid order makes an alert that opens Orders", () => {
  assert.deepEqual(buildOrderAlert(order), {
    title: "New order: £412.50",
    body: "Northgate Legal LLP, 50 items",
    view: "orders",
    tag: "order-7001",
  });
});

test("a bank transfer order says it is awaiting payment", () => {
  assert.equal(
    buildOrderAlert({ ...order, status: "on-hold", billing: { first_name: "Sam", last_name: "Lee" }, line_items: [{ quantity: 1 }] })?.body,
    "Sam Lee, 1 item, awaiting bank transfer",
  );
});

test("drafts and failed orders make no alert", () => {
  for (const status of ["checkout-draft", "pending", "failed", "cancelled"]) {
    assert.equal(buildOrderAlert({ ...order, status }), null);
  }
});

test("only real browser push services are accepted", () => {
  assert.equal(isPushServiceUrl("https://fcm.googleapis.com/fcm/send/abc"), true);
  assert.equal(isPushServiceUrl("https://wns2-pn1p.notify.windows.com/w/?token=x"), true);
  assert.equal(isPushServiceUrl("https://evil.example/fcm.googleapis.com"), false);
  assert.equal(isPushServiceUrl("http://169.254.169.254/latest"), false);
  assert.equal(parseDevice({ endpoint: "https://fcm.googleapis.com/x", keys: { p256dh: "short", auth: "x" } }), null);
  assert.equal(parseDevice(null), null);
});
