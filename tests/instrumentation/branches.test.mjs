import assert from "node:assert/strict";
import { test } from "node:test";
import {
  observeBranch,
  observeSync,
  withRequestSpans,
} from "../../instrumentation/server-spans.mjs";
import { instrumentServerFunctions } from "../../instrumentation/server-transform.mjs";

test("branch observations retain short-circuit semantics and stay within the owning request", async () => {
  const path = "src/server/example.ts";
  const { code } = instrumentServerFunctions(
    "function choose(value, probe) { try { if (value && probe()) return 1; return 0; } catch { return -1; } }",
    path,
    "./runtime.mjs",
  );
  const run = new Function(
    "_sourcepathSync",
    "_sourcepathBranch",
    code.replace(/import[^;]+;/, "") + "\nreturn choose;",
  )(observeSync, observeBranch);
  let probes = 0;
  const traces = await Promise.all(
    [false, true].map((value) =>
      withRequestSpans(
        `${crypto.randomUUID()}:${crypto.randomUUID()}`,
        { path, line: 1, column: 1 },
        async () => {
          await Promise.resolve();
          const result = run(value, () => {
            probes++;
            throw new Error("fixture");
          });
          return new Response(String(result));
        },
      ),
    ),
  );
  assert.equal(probes, 1);
  assert.equal(await traces[0].text(), "0");
  assert.equal(await traces[1].text(), "-1");
  const [normal, failed] = traces.map(
    (response) => JSON.parse(response.headers.get("x-sourcepath-branches")).branches,
  );
  assert.deepEqual(normal.find((branch) => branch.kind === "try").taken, ["yes"]);
  assert.deepEqual(failed.find((branch) => branch.kind === "try").taken, ["yes", "no"]);
  assert.equal(normal[0].site, failed[0].site);
  assert.notEqual(normal[0].span, failed[0].span);
});
