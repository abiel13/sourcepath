import { readFileSync } from "node:fs";
import { join } from "node:path";

export function detectBuildSystem(projectRoot) {
  const pkg = JSON.parse(readFileSync(join(projectRoot, "package.json"), "utf8"));
  const devScript = pkg.scripts?.dev;
  const nextVersion = pkg.dependencies?.next ?? pkg.devDependencies?.next;
  if (
    typeof devScript === "string" &&
    typeof nextVersion === "string" &&
    /(?:^|\s)next\s+dev(?:\s|$)/.test(devScript) &&
    /(?:^|\s)--webpack(?:\s|$)/.test(devScript)
  ) {
    return "next-webpack";
  }
  return "unsupported";
}
