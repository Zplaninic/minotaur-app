import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Same-origin API calls in development, so the backend needs no CORS.
      "/api": {
        target: "http://127.0.0.1:3000",
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
  },
  build: {
    rolldownOptions: {
      output: {
        // A page loads as its own file plus its feature's, instead of dozens of
        // tiny ones that queue on a slow connection. Libraries stay apart, so a
        // release does not make browsers download them again.
        codeSplitting: {
          groups: [
            { name: "vendor", test: /node_modules/, priority: 3 },
            // The router itself reads the routes list's address, so that file is common too.
            {
              name: "common",
              test: /\/src\/(api|components|lib)\/|\/packages\/shared\/|\/routeListSearch\./,
              priority: 2,
            },
            { debugName: "features", name: (id) => /\/src\/features\/([^/]+)\//.exec(id)?.[1] ?? null, priority: 1 },
          ],
        },
      },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/setupTests.ts"],
  },
});
