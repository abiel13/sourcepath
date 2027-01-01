import { parse } from "@babel/parser";
import * as t from "@babel/types";
import generatorModule from "@babel/generator";

const generate = generatorModule.default ?? generatorModule;
const methods = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);

export function instrumentRoute(source, fileName, runtimePath) {
  const ast = parse(source, {
    sourceType: "module",
    sourceFilename: fileName,
    plugins: ["typescript"],
  });
  let instrumented = false;
  for (const statement of ast.program.body) {
    if (!t.isExportNamedDeclaration(statement)) continue;
    const handler = statement.declaration;
    if (
      !t.isFunctionDeclaration(handler) ||
      !handler.id ||
      !handler.loc ||
      !methods.has(handler.id.name) ||
      !t.isIdentifier(handler.params[0])
    )
      continue;
    const request = handler.params[0].name;
    const location = {
      path: fileName,
      line: handler.loc.start.line,
      column: handler.loc.start.column + 1,
    };
    const wrapper = parse(
      `
      const marker = ${request}.headers.get("x-sourcepath-correlation");
      const response = await ${runtimePath ? "__sourcepathRequestSpans(marker, " + JSON.stringify({ ...location, name: handler.id.name }) + ", async () => {})" : "(async () => {})()"};
      if (/^[0-9a-f-]{36}:[0-9a-f-]{36}$/.test(marker ?? "") && response instanceof Response) {
        try {
          response.headers.set("x-sourcepath-route-entry", JSON.stringify({
            marker, ...${JSON.stringify(location)},
          }));
        } catch {
          // Responses with immutable headers cannot carry route evidence.
        }
      }
      return response;
    `,
      { sourceType: "module", allowReturnOutsideFunction: true },
    ).program.body;
    // Keep the original function body and its lexical bindings inside the invocation.
    const invocation = wrapper[1].declarations[0].init.argument;
    const body = runtimePath ? invocation.arguments[2] : invocation.callee;
    body.body = handler.body;
    handler.async = true;
    handler.body = t.blockStatement(wrapper);
    instrumented = true;
  }
  if (instrumented && runtimePath) {
    ast.program.body.unshift(
      t.importDeclaration(
        [
          t.importSpecifier(
            t.identifier("__sourcepathRequestSpans"),
            t.identifier("withRequestSpans"),
          ),
        ],
        t.stringLiteral(runtimePath),
      ),
    );
  }
  return instrumented
    ? generate(ast, { sourceMaps: true, sourceFileName: fileName, retainLines: true }, source)
    : { code: source, map: null };
}
