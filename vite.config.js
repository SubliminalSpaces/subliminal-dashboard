import { defineConfig } from "vite";
import submissions from "./api/submissions.js";

export default defineConfig({
  server: { host: "127.0.0.1" },
  esbuild: { jsx: "automatic" },
  plugins: [
    {
      name: "local-submissions",
      configureServer(server) {
        server.middlewares.use((request, response, next) => {
          const [path = ""] = request.url?.split("?", 1) ?? [];
          if (
            path === "/api/submissions" ||
            path.startsWith("/api/submissions/")
          ) {
            return submissions(request, response);
          }
          next();
        });
      },
    },
  ],
});
