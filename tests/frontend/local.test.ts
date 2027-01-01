import { test } from "node:test";
import assert from "node:assert/strict";
import { localUrl, projectPath } from "../../apps/inspector/src/lib/local.ts";

test("only accepts loopback HTTP URLs", () => {
  assert.equal(localUrl("http://localhost:3000"), "http://localhost:3000/");
  for (const value of [
    "https://example.com",
    "http://localhost.evil.test",
    "file:///tmp/x",
    "http://user@localhost",
    "http://localhost/?x=1",
  ]) {
    assert.throws(() => localUrl(value));
  }
});
test("requires absolute paths without traversal", () => {
  assert.equal(projectPath("/home/dev/app"), "/home/dev/app");
  assert.equal(projectPath("C:\\dev\\app"), "C:\\dev\\app");
  for (const value of ["../app", "/tmp/../secret", "//server/share", "C:\\a\\..\\b", ""]) {
    assert.throws(() => projectPath(value));
  }
});
