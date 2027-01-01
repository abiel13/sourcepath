import { test } from "node:test";
import assert from "node:assert/strict";
import {
  clickQuery,
  parseClickMessage,
  parseTraceMessage,
} from "../../apps/inspector/src/lib/interaction.ts";

test("accepts a bounded opt-in click message and builds a query", () => {
  const click = parseClickMessage({
    sourcepath: "click-v1",
    interaction_id: "abc-123",
    label: "Add expense",
    tag: "BUTTON",
    route: "/expenses",
  });
  assert.deepEqual(click, {
    interactionId: "abc-123",
    label: "Add expense",
    tag: "button",
    route: "/expenses",
  });
  assert.equal(clickQuery(click!), "Find code for Add expense button on route /expenses");
});

test("accepts bounded automatic trace events", () => {
  const event = parseTraceMessage({
    sourcepath: "trace-v2",
    interaction_id: "abc-123",
    sequence: 1,
    timestamp: "2026-12-30T00:00:00.000Z",
    event_type: "handler_entered",
    path: "src/components/expense-workspace.tsx",
    line: 78,
    column: 47,
    handler_id: "src/components/expense-workspace.tsx:78:47",
  });
  assert.equal(event?.event_type, "handler_entered");
  assert.equal(event?.line, 78);
  assert.equal("sourcepath" in (event ?? {}), false);
});

test("rejects malformed trace payloads", () => {
  const valid = {
    sourcepath: "trace-v2",
    interaction_id: "abc-123",
    sequence: 1,
    timestamp: "2026-12-30T00:00:00.000Z",
    event_type: "handler_entered",
    path: "src/components/expense-workspace.tsx",
    line: 79,
    column: 47,
    handler_id: "src/components/expense-workspace.tsx:79:47",
  };
  for (const invalid of [
    { ...valid, interaction_id: "!" },
    { ...valid, sequence: 13 },
    { ...valid, path: "../secret.tsx" },
    { ...valid, line: 0 },
    { ...valid, handler_id: "other" },
    { ...valid, timestamp: "not a date" },
    { ...valid, event_type: "form_value" },
  ]) {
    assert.equal(parseTraceMessage(invalid), null);
  }
});

test("rejects malformed click messages", () => {
  for (const data of [
    null,
    {},
    {
      sourcepath: "click-v1",
      interaction_id: "!",
      label: "Add expense",
      tag: "BUTTON",
      route: "/",
    },
    { sourcepath: "click-v1", interaction_id: "abc", label: "secret", tag: "INPUT", route: "/" },
    {
      sourcepath: "click-v1",
      interaction_id: "abc",
      label: "Add expense",
      tag: "BUTTON",
      route: "//evil",
    },
    {
      sourcepath: "click-v1",
      interaction_id: "abc",
      label: "Add expense",
      tag: "BUTTON",
      route: "/account/12345",
    },
  ]) {
    assert.equal(parseClickMessage(data), null);
  }
});
