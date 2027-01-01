import assert from "node:assert/strict";
import { test } from "node:test";
import { instrumentRoute } from "../../instrumentation/route-transform.mjs";
import { withSourcepath } from "../../next-webpack-adapter.mjs";

test("route instrumentation is limited to the Node development compiler", () => {
  const adapter = withSourcepath({}, process.cwd());
  for (const [dev, nextRuntime, expected] of [
    [true, "nodejs", 1],
    [true, "edge", 0],
    [false, "nodejs", 0],
  ]) {
    const config = adapter.webpack({ module: { rules: [] } }, { dev, isServer: true, nextRuntime });
    assert.equal(config.module.rules.length, expected);
  }
});

test("route evidence is returned only to an explicitly correlated request", async () => {
  const path = "src/app/api/expenses/route.ts";
  const result = instrumentRoute(
    "\nexport function POST(request) { return new Response(null, { status: 201 }); }",
    path,
  );
  const handler = new Function(result.code.replace("export ", "") + "\nreturn POST;")();
  const url = "http://localhost/api/expenses";
  const marker = `${crypto.randomUUID()}:${crypto.randomUUID()}`;
  const [unrelated, correlated] = await Promise.all([
    handler(new Request(url)),
    handler(new Request(url, { headers: { "x-sourcepath-correlation": marker } })),
  ]);
  assert.equal(unrelated.headers.get("x-sourcepath-route-entry"), null);
  assert.equal(correlated.status, 201);
  assert.deepEqual(JSON.parse(correlated.headers.get("x-sourcepath-route-entry")), {
    marker,
    path,
    line: 2,
    column: 8,
  });
});
