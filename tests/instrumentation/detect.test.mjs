import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { detectBuildSystem } from "../../detect-build-system.mjs";

function detect(pkg) {
  const directory = mkdtempSync(join(tmpdir(), "sourcepath-detect-"));
  try {
    writeFileSync(join(directory, "package.json"), JSON.stringify(pkg));
    return detectBuildSystem(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

test("detects explicit Next.js Webpack development builds", () => {
  assert.equal(
    detect({ scripts: { dev: "next dev --webpack -p 3000" }, dependencies: { next: "16.2.6" } }),
    "next-webpack",
  );
  assert.equal(
    detect({ scripts: { dev: "next dev" }, dependencies: { next: "16.2.6" } }),
    "unsupported",
  );
  assert.equal(
    detect({ scripts: { dev: "vite --webpack" }, dependencies: { next: "16.2.6" } }),
    "unsupported",
  );
  assert.equal(detect({ scripts: { dev: "next dev --webpack" } }), "unsupported");
});
