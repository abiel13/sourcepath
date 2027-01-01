import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import {
  observeSync,
  observeWrite,
  withRequestSpans,
} from "../../instrumentation/server-spans.mjs";
import { instrumentServerFunctions } from "../../instrumentation/server-transform.mjs";

test("instrumented SQLite statements report autocommitted results, failures, and unknown transactions", async () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("CREATE TABLE sample (id INTEGER PRIMARY KEY, detail TEXT NOT NULL)");
    const source = `
      function insert(db, value) { return db.prepare("INSERT INTO sample (id, detail) VALUES (1, ?)").run(value); }
      function update(db, value) { return db.prepare("UPDATE sample SET detail = ? WHERE id = 1").run(value); }
      function noop(db) { return db.prepare("DELETE FROM sample WHERE id = 99").run(); }
    `;
    const path = "src/server/sample.ts";
    const { code } = instrumentServerFunctions(source, path, "./runtime.mjs");
    const functions = new Function(
      "_sourcepathSync",
      "_sourcepathWrite",
      code.replace(/import[^;]+;/, "") + "\nreturn { insert, update, noop };",
    )(observeSync, observeWrite);
    const marker = `${crypto.randomUUID()}:${crypto.randomUUID()}`;
    const response = await withRequestSpans(
      marker,
      { path, line: 1, column: 1, name: "POST" },
      () => {
        assert.equal(functions.insert(db, "private fixture").changes, 1);
        assert.throws(() => functions.insert(db, "never logged"), /UNIQUE/);
        assert.equal(functions.noop(db).changes, 0);
        db.exec("BEGIN");
        try {
          assert.equal(functions.update(db, "rolled back").changes, 1);
        } finally {
          db.exec("ROLLBACK");
        }
        assert.equal(functions.update(db, "second private fixture").changes, 1);
        return new Response();
      },
    );
    const raw = response.headers.get("x-sourcepath-changes");
    assert.ok(raw && !raw.includes("private fixture") && !raw.includes("never logged"));
    const batch = JSON.parse(raw);
    assert.equal(batch.marker, marker);
    const spans = JSON.parse(response.headers.get("x-sourcepath-spans")).events;
    assert.deepEqual(
      batch.changes.map(({ operation, outcome }) => [operation, outcome]),
      [
        ["insert", "confirmed"],
        ["insert", "failed"],
        ["delete", "no-change"],
        ["update", "unknown"],
        ["update", "confirmed"],
      ],
    );
    assert.ok(
      batch.changes.every((event) =>
        spans.some((span) => span.id === event.span && span.path === event.path),
      ),
    );
    assert.equal(db.prepare("SELECT detail FROM sample").get().detail, "second private fixture");
  } finally {
    db.close();
  }
});
