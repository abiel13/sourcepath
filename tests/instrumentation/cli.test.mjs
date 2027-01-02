import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { test } from "node:test";

const cli = resolve(import.meta.dirname, "../../scripts/sourcepath-cli.mjs");

test("CLI setup is reversible and preserves edited or unsupported projects", (t) => {
  const project = mkdtempSync(join(tmpdir(), "sourcepath-cli-test-"));
  t.after(() => {
    if (
      dirname(project) === resolve(tmpdir()) &&
      basename(project).startsWith("sourcepath-cli-test-")
    ) {
      rmSync(project, { recursive: true, force: true });
    }
  });
  const run = (command) =>
    spawnSync(process.execPath, [cli, command], { cwd: project, encoding: "utf8" });
  const manifest = { scripts: { dev: "next dev --webpack" }, dependencies: { next: "16.5.3" } };
  writeFileSync(join(project, "package.json"), JSON.stringify(manifest));
  mkdirSync(join(project, "src/app"), { recursive: true });
  mkdirSync(join(project, "node_modules/next"), { recursive: true });
  writeFileSync(join(project, "node_modules/next/package.json"), '{"version":"16.5.3"}');
  for (const command of ["doctor", "setup", "setup"]) {
    const result = run(command);
    assert.equal(result.status, 0, result.stderr);
  }
  const config = join(project, "next.config.mjs");
  const generated = readFileSync(config, "utf8");
  assert.match(generated, /agentRules: false/);
  assert.match(generated, /agentUpgrade: false/);
  writeFileSync(config, generated + "// developer edit\n");
  assert.notEqual(run("remove").status, 0);
  assert.match(readFileSync(config, "utf8"), /developer edit/);
  writeFileSync(config, generated);
  assert.equal(run("remove").status, 0);
  assert.equal(run("remove").status, 0);
  writeFileSync(config, "export default { reactStrictMode: true };\n");
  assert.notEqual(run("setup").status, 0);
  assert.notEqual(run("remove").status, 0);
  assert.equal(readFileSync(config, "utf8"), "export default { reactStrictMode: true };\n");
  writeFileSync(
    join(project, "package.json"),
    JSON.stringify({ ...manifest, scripts: { dev: "next dev" } }),
  );
  assert.match(run("doctor").stdout, /turbopack/);
  assert.notEqual(run("setup").status, 0);
});
