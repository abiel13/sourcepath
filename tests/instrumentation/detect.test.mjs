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

test("distinguishes explicit and default Next.js bundlers", () => {
  assert.equal(
    detect({ scripts: { dev: "next dev --webpack -p 3000" }, dependencies: { next: "16.2.6" } }),
    "next-webpack",
  );
  assert.equal(
    detect({ scripts: { dev: "next dev" }, dependencies: { next: "16.2.6" } }),
    "next-turbopack",
  );
  assert.equal(
    detect({ scripts: { dev: "next dev" }, dependencies: { next: "15.5.0" } }),
    "next-webpack",
  );
  assert.equal(
    detect({ scripts: { dev: "next dev --turbo" }, dependencies: { next: "15.5.0" } }),
    "next-turbopack",
  );
  assert.equal(
    detect({ scripts: { dev: "next dev --turbo --webpack" }, dependencies: { next: "16.5.3" } }),
    "unsupported",
  );
  assert.equal(
    detect({ scripts: { dev: "vite --webpack" }, dependencies: { next: "16.2.6" } }),
    "unsupported",
  );
  assert.equal(detect({ scripts: { dev: "next dev --webpack" } }), "unsupported");
});

test("requires a direct React Vite app command", () => {
  const dependencies = { react: "19.2.8", "react-dom": "19.2.8", vite: "7.3.8" };
  assert.equal(detect({ scripts: { dev: "vite --port 5173" }, dependencies }), "react-vite");
  assert.equal(detect({ scripts: { dev: "vite --config other.ts" }, dependencies }), "unsupported");
  assert.equal(detect({ scripts: { dev: "vite && echo done" }, dependencies }), "unsupported");
});
