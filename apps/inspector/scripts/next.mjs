import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const command = process.argv[2];
if (!["dev", "build", "start"].includes(command)) {
  throw new Error("Expected dev, build or start.");
}
const args = [require.resolve("next/dist/bin/next"), command];
if (command !== "start") args.push("--webpack");
if (command !== "build") args.push("--hostname", "127.0.0.1", "--port", "3100");
const child = spawn(process.execPath, args, {
  cwd: fileURLToPath(new URL("../", import.meta.url)),
  stdio: "inherit",
  env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
});
child.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
child.on("error", () => {
  process.exitCode = 1;
});
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}
