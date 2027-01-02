import { existsSync, readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

export function detectProject(directory, { installed = true } = {}) {
  const root = realpathSync(directory);
  const manifest = join(root, "package.json");
  if (!existsSync(manifest)) throw new Error("Run Sourcepath from the target package directory.");
  const pkg = JSON.parse(readFileSync(manifest, "utf8"));
  const dependencies = { ...pkg.devDependencies, ...pkg.dependencies };
  const script = pkg.scripts?.dev?.trim() ?? "";
  const [command, ...args] = script.split(/\s+/);
  if (pkg.scripts?.predev || pkg.scripts?.postdev)
    throw new Error("The dev script has npm lifecycle hooks. Use a direct, standalone dev script.");
  if (command !== "next" && command !== "vite")
    throw new Error("Set scripts.dev to a direct next dev or vite command in the target package.");
  if (!dependencies[command])
    throw new Error(`Declare ${command} in the target package and install its dependencies.`);
  if (command === "next" && args.shift() !== "dev")
    throw new Error("Expected next dev in scripts.dev.");
  if (command === "vite" && ["dev", "serve"].includes(args[0])) args.shift();

  const bundlers = new Set();
  for (let index = 0; index < args.length; index++) {
    const flag = args[index];
    if (command === "next" && ["--webpack", "--turbo", "--turbopack"].includes(flag)) {
      bundlers.add(flag === "--webpack" ? "webpack" : "turbopack");
      continue;
    }
    if (["--port", "-p", "--hostname", "-H", "--host"].includes(flag)) {
      const value = args[++index];
      const valid = flag === "--port" || flag === "-p" ? /^\d+$/ : /^[\w.:[\]-]+$/;
      if (value && valid.test(value)) continue;
    }
    throw new Error(
      `Unsupported dev argument "${flag}". Use the package default root and config with a direct dev command.`,
    );
  }
  if (bundlers.size > 1) throw new Error("Select only one Next.js bundler in scripts.dev.");
  const require = createRequire(manifest);
  let version = dependencies[command];
  if (installed) {
    try {
      version = require(`${command}/package.json`).version;
      if (command === "vite") require.resolve("react/package.json");
    } catch (error) {
      if (error.code !== "MODULE_NOT_FOUND") throw error;
      throw new Error("Install the target project's dependencies first.");
    }
  }
  const major = /^(\d+)\./.exec(version)?.[1];
  if (command === "next" && !major && bundlers.size === 0)
    throw new Error("Install Next.js so Sourcepath can determine its default bundler.");
  const bundler =
    command === "vite"
      ? "vite"
      : ([...bundlers][0] ?? (Number(major) >= 16 ? "turbopack" : "webpack"));
  if (command === "vite" && (!dependencies.react || !dependencies["react-dom"]))
    throw new Error("The Vite adapter requires React and React DOM in the target package.");
  const configNames = (
    command === "next"
      ? ["js", "cjs", "mjs", "ts", "mts"]
      : ["js", "mjs", "ts", "cjs", "mts", "cts"]
  ).map((extension) => `${command}.config.${extension}`);
  const configs = configNames.filter((name) => existsSync(join(root, name)));
  if (configs.length > 1)
    throw new Error(
      `Multiple config files found: ${configs.join(", ")}. Keep the active config only.`,
    );
  return {
    root,
    framework: command === "next" ? "next" : "react",
    bundler,
    version,
    script,
    configs,
    require,
  };
}

export function detectBuildSystem(projectRoot) {
  try {
    const { framework, bundler } = detectProject(projectRoot, { installed: false });
    return `${framework}-${bundler}`;
  } catch {
    return "unsupported";
  }
}
