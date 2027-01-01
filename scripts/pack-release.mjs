import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const stage = mkdtempSync(join(tmpdir(), "sourcepath-release-"));
const stageReal = realpathSync(stage);
process.on("exit", () => {
  if (
    dirname(stageReal) === realpathSync(tmpdir()) &&
    basename(stageReal).startsWith("sourcepath-release-") &&
    realpathSync(stage) === stageReal
  ) {
    rmSync(stageReal, { recursive: true, force: true });
  }
});
const out = resolve(process.argv[2] || join(root, "docs", "release"));
const inspector = JSON.parse(readFileSync(join(root, "apps/inspector/package.json"), "utf8"));
const source = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const alpha = process.env.SOURCEPATH_PACK_ALPHA === "1";
const repository = process.env.SOURCEPATH_RELEASE_REPOSITORY;
if (alpha && !/^https:\/\/github\.com\/[\w-]+\/[\w.-]+$/.test(repository || "")) {
  throw new Error("Set SOURCEPATH_RELEASE_REPOSITORY to the approved GitHub repository URL.");
}
const runtime = [
  "tailwindcss",
  "postcss",
  "autoprefixer",
  "typescript",
  "@types/node",
  "@types/react",
  "@types/react-dom",
];
const babel = ["@babel/generator", "@babel/traverse", "@babel/types"];
const manifest = {
  name: "sourcepath-local",
  version: alpha ? "0.1.0-alpha.1" : "0.1.0-rc.3",
  private: !alpha,
  license: "MIT",
  ...(alpha
    ? {
        repository: { type: "git", url: `git+${repository}.git` },
        publishConfig: { tag: "alpha", access: "public", registry: "https://registry.npmjs.org/" },
      }
    : source.repository
      ? { repository: source.repository }
      : {}),
  description: "Local-first execution inspector for opted-in Next.js Webpack development",
  bin: { sourcepath: "scripts/sourcepath-cli.mjs" },
  engines: source.engines,
  dependencies: {
    ...source.dependencies,
    ...inspector.dependencies,
    ...Object.fromEntries(runtime.map((name) => [name, inspector.devDependencies[name]])),
    ...Object.fromEntries(babel.map((name) => [name, source.devDependencies[name]])),
  },
};
const files = [
  "LICENSE",
  "THIRD_PARTY_NOTICES.md",
  "README.md",
  "CONTRIBUTING.md",
  "SECURITY.md",
  ".env.example",
  "docs/release-candidate.md",
  ...(alpha ? ["docs/alpha-release.md", "docs/engineering-walkthrough.md"] : []),
  "docs/rc3-verification.md",
  "docs/release/npm-audit-rc3-full.json",
  "docs/release/npm-audit-rc3-production.json",
  "docs/release/python-audit-rc3.json",
  "docs/release/rc3-installed-audit-runtime.json",
  "docs/release/rc3-installed-audit-full.json",
  "docs/release/rc3-name-check.json",
  "docs/release/rc3-license-inventory.json",
  "docs/release/rc3-archive-audit.json",
  "docs/release/rc3-repository-scan.json",
  "docs/release/rc3-browser/installed-candidate-verification.json",
  "docs/release/rc3-branches-overlap-verification.json",
  "docs/release/rc3-branches-production-verification.json",
  "docs/architecture.md",
  "docs/branch-evidence.md",
  "docs/nested-tracing.md",
  "docs/data-changes.md",
  "scripts/sourcepath-cli.mjs",
  "detect-build-system.mjs",
  "next-webpack-adapter.mjs",
  "sourcepath-loader.cjs",
  "instrumentation",
  "apps/inspector/src",
  "apps/inspector/public/sourcepath-click-bridge.js",
  "apps/inspector/package.json",
  "apps/inspector/next.config.mjs",
  "apps/inspector/tsconfig.json",
  "apps/inspector/tsconfig.check.json",
  "apps/inspector/postcss.config.cjs",
  "apps/inspector/tailwind.config.cjs",
  "services/retrieval/src",
  "services/retrieval/pyproject.toml",
  "services/retrieval/uv.lock",
];
for (const item of files) {
  const destination = join(stage, item);
  mkdirSync(resolve(destination, ".."), { recursive: true });
  cpSync(join(root, item), destination, {
    recursive: true,
    filter: (file) =>
      file === join(root, item) ||
      !/(?:^\.|^__pycache__$|^evaluate\.py$|^eval\.md$|\.pyc$|\.json$|\.sqlite(?:-.*)?$)/.test(
        basename(file),
      ) ||
      [".env.example", "package.json", "tsconfig.json"].includes(basename(file)),
  });
}
mkdirSync(out, { recursive: true });
writeFileSync(join(stage, "package.json"), JSON.stringify(manifest, null, 2) + "\n");
const windows = process.platform === "win32";
const args = ["pack", "--ignore-scripts", "--json", "--pack-destination", out];
const result = spawnSync(
  windows ? process.execPath : "npm",
  windows
    ? [join(dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js"), ...args]
    : args,
  {
    cwd: stage,
    encoding: "utf8",
  },
);
if (result.status !== 0) {
  throw new Error(result.error?.message || result.stderr || "npm pack failed");
}
const [pack] = JSON.parse(result.stdout);
writeFileSync(join(out, "package-contents.json"), JSON.stringify(pack, null, 2) + "\n");
console.log(join(out, pack.filename));
