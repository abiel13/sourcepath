import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const config = {
  poweredByHeader: false,
  devIndicators: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  outputFileTracingRoot: resolve(dirname(fileURLToPath(import.meta.url)), "../.."),
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Content-Security-Policy",
            value:
              "frame-ancestors 'none'; frame-src http://localhost:* http://127.0.0.1:* http://[::1]:*",
          },
        ],
      },
    ];
  },
};
export default config;
