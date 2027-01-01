import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createContext, runInContext } from "node:vm";

test("trusted button submissions correlate without requiring a preceding mouse click", async () => {
  const listeners = new Map();
  const messages = [];
  const requests = [];
  class Button {
    type = "submit";
    form = {};
  }
  const window = {
    parent: { postMessage: (message) => messages.push(message) },
    fetch: async (url, options) => {
      requests.push({ url, options });
      return new Response(null, { status: 201 });
    },
  };
  const context = createContext({
    [Symbol.for("sourcepath.channel.v1")]: (subscribe) => subscribe("http://127.0.0.1:3100"),
    window,
    document: {
      referrer: "http://127.0.0.1:3100/",
      addEventListener: (name, listener) => listeners.set(name, listener),
    },
    location: new URL("http://127.0.0.1:3000/expenses"),
    crypto: { randomUUID },
    HTMLButtonElement: Button,
    URL,
    Headers,
  });
  runInContext(
    readFileSync(new URL("../../instrumentation/submit-runtime.mjs", import.meta.url), "utf8"),
    context,
  );
  const submit = listeners.get("submit");
  submit({ isTrusted: false, submitter: new Button() });
  assert.equal(messages.length, 0);
  const event = { isTrusted: true, submitter: new Button() };
  submit(event);
  const observe = runInContext('globalThis[Symbol.for("sourcepath.submit.v1")]', context);
  const response = await observe(
    { nativeEvent: event },
    () => window.fetch("/api/expenses", { method: "POST" }),
    { path: "src/form.tsx", line: 3, column: 1 },
  );
  assert.equal(response.status, 201);
  const interaction = messages.find((message) => message.sourcepath === "click-v1").interaction_id;
  assert.equal(
    requests[0].options.headers.get("x-sourcepath-correlation").split(":")[0],
    interaction,
  );
  assert.ok(
    messages.some((message) => message.sourcepath === "network-v1" && message.stage === "response"),
  );
});
