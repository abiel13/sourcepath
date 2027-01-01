import { join } from "node:path";
import { fileURLToPath } from "node:url";

const loaderPath = fileURLToPath(new URL("./sourcepath-loader.cjs", import.meta.url));

export function withSourcepath(nextConfig, projectRoot) {
  return {
    ...nextConfig,
    webpack(config, options) {
      const configured = nextConfig.webpack ? nextConfig.webpack(config, options) : config;
      if (options.dev && (!options.isServer || options.nextRuntime === "nodejs")) {
        configured.module.rules.push({
          test: options.isServer ? /\.[jt]s$/ : /\.[jt]sx$/,
          include: join(projectRoot, "src"),
          exclude: /(?:node_modules|\.next|vendor|generated)/,
          enforce: "pre",
          use: [{ loader: loaderPath, options: { server: options.isServer } }],
        });
      }
      return configured;
    },
  };
}
