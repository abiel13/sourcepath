import { spawn } from "node:child_process";
const commands = [
  [process.execPath, ["apps/inspector/scripts/next.mjs", "dev"]],
  [
    "uv",
    [
      "run",
      "--project",
      "services/retrieval",
      "uvicorn",
      "sourcepath_retrieval.app:app",
      "--app-dir",
      "services/retrieval/src",
      "--host",
      "127.0.0.1",
      "--port",
      "8100",
      "--no-access-log",
    ],
  ],
];
const children = commands.map(([command, args]) => spawn(command, args, { stdio: "inherit" }));
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (!child.pid || child.exitCode !== null || child.signalCode !== null) continue;
    if (process.platform === "win32") {
      spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      child.kill();
    }
  }
  process.exitCode = code;
}
for (const child of children) {
  child.on("error", () => stop(1));
  child.on("exit", (code) => stop(code ?? 1));
}
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
