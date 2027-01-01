import assert from "node:assert/strict";
import { test } from "node:test";
import {
  observeAsync,
  observeSync,
  withRequestSpans,
} from "../../instrumentation/server-spans.mjs";
import { instrumentServerFunctions } from "../../instrumentation/server-transform.mjs";

const location = (name) => ({ name, path: "src/server/example.ts", line: 1, column: 1 });
const marker = () => `${crypto.randomUUID()}:${crypto.randomUUID()}`;

test("overlapping async roots keep distinct parents and report caught rejection", async () => {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const firstMarker = marker();
  const secondMarker = marker();
  const run = (id, wait, name) =>
    withRequestSpans(id, location(name), async () => {
      await observeAsync(location("asyncWork"), async () => {
        await wait;
        assert.equal(
          observeSync(location("syncWork"), () => 42),
          42,
        );
        const expected = new Error("never serialized");
        await assert.rejects(
          observeAsync(location("failure"), async () => {
            throw expected;
          }),
          (error) => error === expected,
        );
      });
      return new Response("preserved", { status: 201 });
    });
  const first = run(firstMarker, gate, "first");
  const second = await run(secondMarker, Promise.resolve(), "second");
  release();
  for (const [response, id, name] of [
    [await first, firstMarker, "first"],
    [second, secondMarker, "second"],
  ]) {
    assert.equal(response.status, 201);
    assert.equal(await response.text(), "preserved");
    const raw = response.headers.get("x-sourcepath-spans");
    assert.ok(!raw.includes("never serialized"));
    const {
      marker: echoed,
      events: [root, asyncWork, syncWork, failure],
    } = JSON.parse(raw);
    assert.equal(echoed, id);
    assert.equal(root.name, name);
    assert.equal(root.parent, null);
    assert.equal(asyncWork.parent, root.id);
    assert.equal(syncWork.parent, asyncWork.id);
    assert.equal(failure.parent, asyncWork.id);
    assert.equal(failure.outcome, "error");
    assert.ok(asyncWork.entered < syncWork.entered && syncWork.exited < asyncWork.exited);
  }
});

test("server transform preserves receiver, arguments, defaults and original location", () => {
  const source = "function add(value = 2) { return this.base + value + arguments.length; }";
  const { code, map } = instrumentServerFunctions(source, "src/server/example.ts", "./runtime.mjs");
  const body = code.replace(/import[^;]+;/, "");
  const fn = new Function("_sourcepathSync", `${body}\nreturn add;`)(observeSync);
  assert.equal(fn.call({ base: 4 }), 6);
  assert.equal(fn.call({ base: 4 }, 3), 8);
  assert.deepEqual(map.sources, ["src/server/example.ts"]);
});

test("parallel siblings retain their own parent after resuming in reverse order", async () => {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const response = await withRequestSpans(marker(), location("root"), async () => {
    const first = observeAsync(location("firstBranch"), async () => {
      await gate;
      observeSync(location("firstChild"), () => null);
    });
    const second = observeAsync(location("secondBranch"), async () => {
      await Promise.resolve();
      observeSync(location("secondChild"), () => null);
      release();
    });
    await Promise.all([first, second]);
    return new Response();
  });
  const { events } = JSON.parse(response.headers.get("x-sourcepath-spans"));
  const spans = Object.fromEntries(events.map((span) => [span.name, span]));
  assert.equal(spans.firstBranch.parent, spans.root.id);
  assert.equal(spans.secondBranch.parent, spans.root.id);
  assert.equal(spans.firstChild.parent, spans.firstBranch.id);
  assert.equal(spans.secondChild.parent, spans.secondBranch.id);
  assert.ok(spans.secondChild.entered < spans.firstChild.entered);
});
