import assert from "node:assert/strict";
import { test } from "node:test";
import { parse } from "@babel/parser";
import traverseModule from "@babel/traverse";
import generatorModule from "@babel/generator";
import { instrumentSource } from "../../instrumentation/transform.mjs";

const traverse = traverseModule.default ?? traverseModule;
const generate = generatorModule.default ?? generatorModule;

function handlerFrom(code) {
  const ast = parse(code, { sourceType: "module", plugins: ["jsx", "typescript"] });
  let handler;
  traverse(ast, {
    JSXAttribute(path) {
      if (path.node.name.name === "onClick") handler = generate(path.node.value.expression).code;
    },
  });
  assert.ok(handler);
  return handler;
}

test("instruments inline arrow handlers with original location and source map", () => {
  const input = "const View = () => (\n  <button onClick={() => 42}>Add</button>\n);";
  const result = instrumentSource(input, "src/components/view.tsx");
  assert.equal(result.instrumentedCount, 1);
  assert.equal(result.skippedCount, 0);
  assert.deepEqual(result.map.sources, ["src/components/view.tsx"]);
  assert.match(result.code, /src\/components\/view\.tsx:2:/);
  assert.match(result.code, /sourcepath:instrumented-v1/);
});

test("expression return value and async result are preserved", async () => {
  for (const expression of ["() => 42", "async () => await Promise.resolve(42)"]) {
    const result = instrumentSource(
      `const View = () => <button onClick={${expression}}>Add</button>;`,
      "src/view.tsx",
    );
    const calls = [];
    globalThis[Symbol.for("sourcepath.runtime.v1")] = {
      emitHandler(event) {
        calls.push(event);
      },
    };
    try {
      const helperName = result.code.match(/const (_sourcepathRuntime\w*) =/)?.[1];
      assert.ok(helperName);
      const helper = (...args) =>
        globalThis[Symbol.for("sourcepath.runtime.v1")]?.emitHandler({
          handler_id: args[0],
          path: args[1],
          line: args[2],
          column: args[3],
        });
      const handler = Function(helperName, `return (${handlerFrom(result.code)});`)(helper);
      assert.equal(await handler(), 42);
      assert.equal(calls.length, 1);
      assert.equal(calls[0].path, "src/view.tsx");
    } finally {
      delete globalThis[Symbol.for("sourcepath.runtime.v1")];
    }
  }
});

test("unsupported handler shapes are skipped and repeat transforms add no marker", () => {
  for (const expression of ["handleClick", "actions.handleClick", "function () { return 42; }"]) {
    const unsupported = instrumentSource(
      `const View = () => <button onClick={${expression}}>Add</button>;`,
      "src/view.tsx",
    );
    assert.equal(unsupported.instrumentedCount, 0);
    assert.equal(unsupported.skippedCount, 1);
    assert.equal(unsupported.code.includes("sourcepath.runtime.v1"), false);
  }
  const once = instrumentSource(
    "const View = () => <button onClick={() => 42}>Add</button>;",
    "src/view.tsx",
  );
  const twice = instrumentSource(once.code, "src/view.tsx");
  assert.equal(twice.code, once.code);
  assert.equal(twice.code.match(/sourcepath:instrumented-v1/g)?.length, 1);
});
