import * as t from "@babel/types";
import generatorModule from "@babel/generator";
import { parse } from "@babel/parser";
import traverseModule from "@babel/traverse";

const traverse = traverseModule.default ?? traverseModule;
const generate = generatorModule.default ?? generatorModule;
const marker = "sourcepath:instrumented-v1";

function runtimeDeclaration(name) {
  const runtime = parse(
    `const ${name} = (handlerId, path, line, column) => {
      globalThis[Symbol.for("sourcepath.runtime.v1")]?.emitHandler({
        handler_id: handlerId,
        path,
        line,
        column,
      });
    };`,
    { sourceType: "module" },
  ).program.body[0];
  t.addComment(runtime, "leading", ` ${marker} `);
  return runtime;
}

export function instrumentSource(source, fileName) {
  if (source.includes(marker)) {
    return { code: source, map: null, instrumentedCount: 0, skippedCount: 0 };
  }
  const ast = parse(source, {
    sourceType: "module",
    plugins: ["jsx", "typescript"],
    sourceFilename: fileName,
  });
  let helperName;
  let instrumentedCount = 0;
  let skippedCount = 0;
  let submitCount = 0;
  const observedSubmits = new WeakSet();
  traverse(ast, {
    Program(path) {
      helperName = path.scope.generateUidIdentifier("sourcepathRuntime").name;
    },
    JSXAttribute(path) {
      if (path.node.name.name === "onSubmit") {
        const handler = path.node.value?.expression;
        if (!t.isIdentifier(handler)) return;
        const binding = path.scope.getBinding(handler.name);
        const declaration = binding?.path.node;
        if (!t.isFunctionDeclaration(declaration) || !declaration.loc) return;
        const location = t.valueToNode({
          path: fileName,
          line: declaration.loc.start.line,
          column: declaration.loc.start.column + 1,
        });
        const event = path.scope.generateUidIdentifier("sourcepathSubmitEvent");
        const runtime = parse('globalThis[Symbol.for("sourcepath.submit.v1")]', {
          sourceType: "module",
        }).program.body[0].expression;
        const parameter = declaration.params[0];
        if (declaration.async && t.isIdentifier(parameter) && !observedSubmits.has(declaration)) {
          observedSubmits.add(declaration);
          binding.path.traverse({
            Function(inner) {
              inner.skip();
            },
            AwaitExpression(awaitPath) {
              const call = awaitPath.node.argument;
              if (
                !t.isCallExpression(call) ||
                !t.isIdentifier(call.callee) ||
                !call.loc ||
                call.arguments.some((argument) => t.isSpreadElement(argument))
              )
                return;
              let containsAwait = false;
              t.traverseFast(call, (node) => {
                if (t.isAwaitExpression(node) || t.isYieldExpression(node)) containsAwait = true;
              });
              if (containsAwait) return;
              const site = t.valueToNode({
                path: fileName,
                name: call.callee.name,
                line: call.loc.start.line,
                column: call.loc.start.column + 1,
              });
              const observer = t.memberExpression(
                t.cloneNode(runtime, true),
                t.identifier("observeAwait"),
              );
              awaitPath.node.argument = t.conditionalExpression(
                t.cloneNode(runtime, true),
                t.callExpression(observer, [
                  t.identifier(parameter.name),
                  site,
                  t.arrowFunctionExpression([], call),
                ]),
                t.cloneNode(call, true),
              );
              awaitPath.skip();
            },
          });
        }
        path.node.value.expression = t.arrowFunctionExpression(
          [event],
          t.conditionalExpression(
            runtime,
            t.callExpression(t.cloneNode(runtime, true), [event, handler, location]),
            t.callExpression(handler, [event]),
          ),
        );
        submitCount++;
        return;
      }
      if (path.node.name.name !== "onClick") return;
      const handler = path.node.value?.expression;
      if (!t.isArrowFunctionExpression(handler) || !handler.loc || !helperName) {
        skippedCount += 1;
        return;
      }
      const line = handler.loc.start.line;
      const column = handler.loc.start.column + 1;
      const handlerId = `${fileName}:${line}:${column}`;
      const traceCall = t.expressionStatement(
        t.callExpression(t.identifier(helperName), [
          t.stringLiteral(handlerId),
          t.stringLiteral(fileName),
          t.numericLiteral(line),
          t.numericLiteral(column),
        ]),
      );
      if (t.isBlockStatement(handler.body)) {
        handler.body.body.unshift(traceCall);
      } else {
        handler.body = t.blockStatement([traceCall, t.returnStatement(handler.body)]);
      }
      instrumentedCount += 1;
    },
  });
  if (instrumentedCount === 0 && submitCount === 0) {
    return { code: source, map: null, instrumentedCount, skippedCount };
  }
  ast.program.body.unshift(runtimeDeclaration(helperName));
  const result = generate(
    ast,
    {
      sourceMaps: true,
      sourceFileName: fileName,
      retainLines: true,
    },
    source,
  );
  return { ...result, instrumentedCount, skippedCount, submitCount };
}
