import assert from "node:assert/strict";
import { test } from "node:test";
import { SESSION_SECONDS, createSessionToken, isValidSession } from "./session.ts";

test("accepts its own session until it expires", () => {
  process.env.SESSION_SECRET = "one";
  const token = createSessionToken(5, 1000);
  assert.equal(isValidSession(token, 2000), true);
  assert.equal(isValidSession(token, 1000 + SESSION_SECONDS * 1000), false);
});

test("rejects missing, edited and foreign sessions", () => {
  process.env.SESSION_SECRET = "one";
  const token = createSessionToken(5);
  const forged = Buffer.from(JSON.stringify({ userId: 1, exp: Date.now() + 1e9 })).toString("base64url");
  assert.equal(isValidSession(undefined), false);
  assert.equal(isValidSession("rubbish"), false);
  assert.equal(isValidSession(`${forged}.${token.split(".")[1]}`), false);
  process.env.SESSION_SECRET = "two";
  assert.equal(isValidSession(token), false);
  delete process.env.SESSION_SECRET;
  assert.equal(isValidSession(token), false);
});
