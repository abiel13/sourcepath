import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, delimiter, dirname, join, resolve } from "node:path";

const root = process.cwd();
const temporary = mkdtempSync(join(tmpdir(), "sourcepath-hooks-"));
const env = {
  ...process.env,
  PATH: join(root, "node_modules", ".bin") + delimiter + process.env.PATH,
  HUSKY: "1",
};
function git(args) {
  return spawnSync("git", args, { cwd: temporary, env, encoding: "utf8" });
}
function success(args) {
  const result = git(args);
  assert.equal(result.status, 0, result.stderr + result.stdout);
}
try {
  success(["init", "--quiet"]);
  copyFileSync(join(root, ".lintstagedrc.cjs"), join(temporary, ".lintstagedrc.cjs"));
  copyFileSync(join(root, "commitlint.config.cjs"), join(temporary, "commitlint.config.cjs"));
  symlinkSync(join(root, "node_modules"), join(temporary, "node_modules"), "junction");
  writeFileSync(join(temporary, "sample.md"), "#   Hook check\n");
  success(["add", "sample.md"]);
  const options = [
    "-c",
    "core.hooksPath=" + resolve(root, ".husky/_"),
    "-c",
    "user.name=Sourcepath hook check",
    "-c",
    "user.email=hooks@example.invalid",
    "commit",
    "-m",
  ];
  const bad = git([...options, "bad message"]);
  assert.notEqual(bad.status, 0, "Invalid commit must fail");
  assert.match(bad.stderr + bad.stdout, /subject may not be empty|type may not be empty/);
  assert.equal(readFileSync(join(temporary, "sample.md"), "utf8"), "# Hook check\n");
  success([...options, "test(hooks): exercise local checks"]);
  console.log("Husky, lint-staged and commitlint accepted and rejected as expected.");
} finally {
  const actual = realpathSync(temporary);
  if (
    dirname(actual) === realpathSync(tmpdir()) &&
    basename(actual).startsWith("sourcepath-hooks-")
  ) {
    rmSync(temporary, { recursive: true, force: true });
  }
}
