import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { detectBuildSystem } from "../detect-build-system.mjs";

const projectRoot = resolve(process.argv[2] ?? "");
if (!process.argv[2]) {
  throw new Error("Usage: node scripts/launch-instrumented.mjs <local Next.js project>");
}
const buildSystem = detectBuildSystem(projectRoot);
if (buildSystem !== "next-webpack") {
  throw new Error(
    "Unsupported development build. Sourcepath currently requires a Next.js dev script with --webpack and an explicit adapter in next.config.",
  );
}
const adapterPath = resolve(import.meta.dirname, "..", "next-webpack-adapter.mjs");
const command = process.platform === "win32" ? "npm.cmd" : "npm";
const child = spawn(command, ["run", "dev", "--", "--hostname", "127.0.0.1"], {
  cwd: projectRoot,
  stdio: "inherit",
  env: {
    ...process.env,
    SOURCEPATH_INSTRUMENT: "1",
    SOURCEPATH_ADAPTER_PATH: adapterPath,
  },
  shell: process.platform === "win32",
});
child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exitCode = code ?? 1;
});
