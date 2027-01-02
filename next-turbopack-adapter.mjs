import { fileURLToPath } from "node:url";

const loader = fileURLToPath(new URL("./sourcepath-loader.cjs", import.meta.url));

export function withSourcepath(config, projectRoot) {
  const rules = { ...config.turbopack?.rules };
  for (const [pattern, runtime, server] of [
    ["*.{jsx,tsx}", "browser", false],
    ["*.{js,ts}", "node", true],
  ]) {
    const previous = rules[pattern];
    rules[pattern] = [
      ...(Array.isArray(previous) ? previous : previous ? [previous] : []),
      {
        condition: { all: ["development", runtime, { not: "foreign" }] },
        loaders: [{ loader, options: { server, projectRoot, runtimePackage: "sourcepath-local" } }],
      },
    ];
  }
  return { ...config, turbopack: { ...config.turbopack, rules } };
}
