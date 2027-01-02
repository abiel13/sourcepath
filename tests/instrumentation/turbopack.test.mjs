import assert from "node:assert/strict";
import { test } from "node:test";
import { instrumentClient } from "../../instrumentation/client-transform.mjs";
import { withSourcepath } from "../../next-turbopack-adapter.mjs";

test("Turbopack keeps existing rules and registers separate development runtimes", () => {
  const custom = { loaders: ["theme-loader"], as: "*.js" };
  const config = { turbopack: { rules: { "*.theme": custom } }, reactStrictMode: true };
  const root = import.meta.dirname;
  const adapted = withSourcepath(config, root);
  const rules = adapted.turbopack.rules;
  assert.equal(rules["*.theme"], custom);
  assert.deepEqual(Object.keys(config.turbopack.rules), ["*.theme"]);
  assert.equal(adapted.reactStrictMode, true);
  for (const [pattern, runtime, server] of [
    ["*.{jsx,tsx}", "browser", false],
    ["*.{js,ts}", "node", true],
  ]) {
    const [rule] = rules[pattern];
    assert.deepEqual(rule.condition, { all: ["development", runtime, { not: "foreign" }] });
    assert.deepEqual(rule.loaders[0].options, {
      projectRoot: root,
      server,
      runtimePackage: "sourcepath-local",
    });
    assert.match(rule.loaders[0].loader, /sourcepath-loader\.cjs$/);
  }
});

test("portable bootstrap imports retain the original source map", () => {
  const source = "export const Page = () => <button onClick={() => true}>Open</button>;";
  const file = "src/app/page.tsx";
  const result = instrumentClient(source, file, "sourcepath-local");
  assert.match(
    result.code,
    /import "sourcepath-local\/apps\/inspector\/public\/sourcepath-click-bridge\.js"/,
  );
  assert.deepEqual(result.map.sources, [file]);
  assert.deepEqual(result.map.sourcesContent, [source]);
  assert.equal(instrumentClient(result.code, file, "sourcepath-local").code, result.code);
});
