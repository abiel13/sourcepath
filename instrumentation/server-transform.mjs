import generatorModule from "@babel/generator";
import { parse } from "@babel/parser";
import traverseModule from "@babel/traverse";
import * as t from "@babel/types";
import { instrumentWrite } from "./sqlite-transform.mjs";

const generate = generatorModule.default ?? generatorModule;
const traverse = traverseModule.default ?? traverseModule;

export function instrumentServerFunctions(source, fileName, runtimePath) {
  if (source.includes("sourcepath:server-spans")) return { code: source, map: null };
  const ast = parse(source, { sourceType: "module", plugins: ["typescript"] });
  let names;
  let count = 0;
  let writes = 0;
  let branches = 0;
  traverse(ast, {
    Program(path) {
      names = {
        sync: path.scope.generateUidIdentifier("sourcepathSync"),
        async: path.scope.generateUidIdentifier("sourcepathAsync"),
        write: path.scope.generateUidIdentifier("sourcepathWrite"),
        branch: path.scope.generateUidIdentifier("sourcepathBranch"),
      };
    },
    FunctionDeclaration(path) {
      const node = path.node;
      if (
        path.getFunctionParent() ||
        !node.id ||
        !node.loc ||
        node.generator ||
        !/^[A-Za-z_$][\w$]{0,79}$/.test(node.id.name)
      )
        return;
      const location = t.valueToNode({
        path: fileName,
        name: node.id.name,
        line: node.loc.start.line,
        column: node.loc.start.column + 1,
      });
      path.traverse({
        TryStatement(branch) {
          const { node } = branch;
          if (!node.loc || !node.block.loc || !node.handler?.body.loc) return;
          const point = (location) => ({
            line: location.start.line,
            column: location.start.column + 1,
          });
          const location = {
            path: fileName,
            ...point(node.loc),
            kind: "try",
            yes: point(node.block.loc),
            no: point(node.handler.body.loc),
          };
          for (const [body, enteredTry] of [
            [node.block, true],
            [node.handler.body, false],
          ]) {
            body.body.unshift(
              t.expressionStatement(
                t.callExpression(names.branch, [
                  t.valueToNode(location),
                  t.booleanLiteral(enteredTry),
                ]),
              ),
            );
          }
          branches++;
        },
        IfStatement(branch) {
          const { node: conditional } = branch;
          if (!conditional.loc || !conditional.consequent.loc) return;
          const point = (location) => ({
            line: location.start.line,
            column: location.start.column + 1,
          });
          conditional.test = t.callExpression(names.branch, [
            t.valueToNode({
              path: fileName,
              ...point(conditional.loc),
              yes: point(conditional.consequent.loc),
              no: conditional.alternate?.loc ? point(conditional.alternate.loc) : null,
            }),
            conditional.test,
          ]);
          branches++;
        },
        Function(inner) {
          inner.skip();
        },
        CallExpression: {
          exit(call) {
            if (instrumentWrite(call, names.write, fileName)) writes++;
          },
        },
      });
      const invocation = t.callExpression(node.async ? names.async : names.sync, [
        location,
        t.arrowFunctionExpression([], node.body, node.async),
      ]);
      node.body = t.blockStatement([t.returnStatement(invocation)]);
      count++;
      path.skip();
    },
  });
  if (!count) return { code: source, map: null };
  const imports = t.importDeclaration(
    [
      t.importSpecifier(names.sync, t.identifier("observeSync")),
      t.importSpecifier(names.async, t.identifier("observeAsync")),
      ...(writes ? [t.importSpecifier(names.write, t.identifier("observeWrite"))] : []),
      ...(branches ? [t.importSpecifier(names.branch, t.identifier("observeBranch"))] : []),
    ],
    t.stringLiteral(runtimePath),
  );
  t.addComment(imports, "leading", " sourcepath:server-spans ");
  ast.program.body.unshift(imports);
  return generate(ast, { sourceMaps: true, sourceFileName: fileName, retainLines: true }, source);
}
