import { fileURLToPath } from "node:url";
import { instrumentSource } from "./transform.mjs";

const bridge = fileURLToPath(
  new URL("../apps/inspector/public/sourcepath-click-bridge.js", import.meta.url),
);
const submits = fileURLToPath(new URL("./submit-runtime.mjs", import.meta.url));

export function instrumentClient(source, fileName, runtimePackage) {
  const result = instrumentSource(source, fileName);
  if (!result.map) return result;
  const clientBridge = runtimePackage
    ? `${runtimePackage}/apps/inspector/public/sourcepath-click-bridge.js`
    : bridge;
  const submitRuntime = runtimePackage
    ? `${runtimePackage}/instrumentation/submit-runtime.mjs`
    : submits;
  const bootstrap = [clientBridge, ...(result.submitCount ? [submitRuntime] : [])];
  return {
    ...result,
    code:
      result.code +
      bootstrap.map((file) => `\nimport ${JSON.stringify(file.replaceAll("\\", "/"))};`).join(""),
  };
}
