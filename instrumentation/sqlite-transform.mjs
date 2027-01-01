import * as t from "@babel/types";

function staticSql(node) {
  if (t.isStringLiteral(node)) return node.value;
  if (t.isTemplateLiteral(node) && node.expressions.length === 0)
    return node.quasis[0].value.cooked;
  return null;
}

function memberCall(node, name) {
  return (
    t.isCallExpression(node) &&
    t.isMemberExpression(node.callee) &&
    !node.callee.computed &&
    t.isIdentifier(node.callee.property, { name })
  );
}

export function instrumentWrite(path, helper, fileName) {
  const run = path.node;
  if (!memberCall(run, "run") || !run.loc) return false;
  const prepare = run.callee.object;
  if (!memberCall(prepare, "prepare") || prepare.arguments.length !== 1) return false;
  const sql = staticSql(prepare.arguments[0]);
  // Only a fixed, single-statement shape. The SQL itself stays in the application.
  if (!sql || sql.trim().replace(/;$/, "").includes(";")) return false;
  const match =
    /^\s*(INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+([A-Za-z_][A-Za-z0-9_]{0,62})(?=\s|\()/i.exec(sql);
  if (!match) return false;
  let suspended = false;
  t.traverseFast(run, (node) => {
    if (t.isAwaitExpression(node) || t.isYieldExpression(node) || t.isSuper(node)) suspended = true;
  });
  if (suspended) return false;
  const db = path.scope.generateUidIdentifier("sourcepathDatabase");
  const statement = path.scope.generateUidIdentifier("sourcepathStatement");
  const receiver = prepare.callee.object;
  prepare.callee.object = db;
  run.callee.object = t.callExpression(statement, [prepare]);
  path.replaceWith(
    t.callExpression(helper, [
      t.valueToNode({
        operation: match[1].split(/\s/)[0].toLowerCase(),
        entity: match[2],
        path: fileName,
        line: run.loc.start.line,
        column: run.loc.start.column + 1,
      }),
      receiver,
      t.arrowFunctionExpression([db, statement], run),
    ]),
  );
  path.skip();
  return true;
}
