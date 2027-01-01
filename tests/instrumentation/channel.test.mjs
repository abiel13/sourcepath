import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createContext, runInContext } from "node:vm";

test("a navigated frame accepts only an allowed inspector parent handshake", () => {
  const listeners = new Map();
  const messages = [];
  const parent = { postMessage: (data, origin) => messages.push({ data, origin }) };
  const window = {
    parent,
    addEventListener: (type, listener) => listeners.set(type, listener),
  };
  const context = createContext({
    window,
    document: {
      referrer: "http://127.0.0.1:3000/expenses",
      addEventListener: () => undefined,
    },
    URL,
  });
  runInContext(
    readFileSync(
      new URL("../../apps/inspector/public/sourcepath-click-bridge.js", import.meta.url),
      "utf8",
    ),
    context,
  );
  const runtime = 'globalThis[Symbol.for("sourcepath.runtime.v1")]';
  assert.equal(runInContext(runtime, context), undefined);
  assert.equal(messages.length, 2);
  const receive = listeners.get("message");
  receive({ source: parent, origin: "http://127.0.0.1:3000", data: { sourcepath: "init-v1" } });
  receive({ source: {}, origin: "http://127.0.0.1:3100", data: { sourcepath: "init-v1" } });
  assert.equal(runInContext(runtime, context), undefined);
  receive({ source: parent, origin: "http://127.0.0.1:3100", data: { sourcepath: "init-v1" } });
  assert.ok(runInContext(runtime, context));
});
