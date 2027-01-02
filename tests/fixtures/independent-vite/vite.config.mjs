import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    react(),
    {
      name: "synthetic-notes-endpoint",
      configureServer(server) {
        server.middlewares.use("/api/notes", (request, response) => {
          if (request.method !== "POST") {
            response.writeHead(405).end();
            return;
          }
          const first =
            new URL(request.url, "http://127.0.0.1").searchParams.get("attempt") === "1";
          request.resume();
          setTimeout(() => response.writeHead(first ? 201 : 422).end(), first ? 1500 : 0);
        });
      },
    },
  ],
});
