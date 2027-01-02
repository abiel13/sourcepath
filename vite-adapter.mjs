import { existsSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { join, relative, sep } from "node:path";
import { instrumentClient } from "./instrumentation/client-transform.mjs";

const root = realpathSync(process.cwd());
const { createServer, searchForWorkspaceRoot } = createRequire(join(root, "package.json"))("vite");

const server = await createServer({
  server: { host: "127.0.0.1", port: 3000, strictPort: true },
  plugins: [
    {
      name: "sourcepath",
      apply: "serve",
      enforce: "pre",
      config(config) {
        const defaults = config.server?.fs?.allow ? [] : [searchForWorkspaceRoot(root)];
        const runtimeDirs = ["instrumentation", "apps/inspector/public"];
        return {
          server: {
            fs: {
              allow: [...defaults, ...runtimeDirs.map((dir) => join(import.meta.dirname, dir))],
            },
          },
        };
      },
      configResolved(config) {
        if (realpathSync(config.root) !== root)
          throw new Error(
            "Sourcepath requires the Vite root to match the target package directory.",
          );
        if (config.server.middlewareMode)
          throw new Error("Sourcepath requires Vite's standalone development server.");
      },
      transform(source, id, options) {
        if (options?.ssr || !/\.[jt]sx$/.test(id) || id.includes("\0") || !existsSync(id)) return;
        const file = relative(root, realpathSync(id)).split(sep).join("/");
        if (
          !/^src\/(?:[\w-]+\/)*[\w-]+\.[jt]sx$/.test(file) ||
          /(?:^|\/)(?:node_modules|vendor|generated|dist)(?:\/|$)/.test(file)
        )
          return;
        const { code, map } = instrumentClient(source, file);
        if (map) return { code, map };
      },
    },
  ],
});
await server.listen();
server.printUrls();
for (const signal of ["SIGTERM", "SIGINT"])
  process.on(signal, async () => {
    await server.close();
    process.exitCode = 0;
  });
