import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

// --color-beige from tokens.css; the manifest needs a literal color.
const BEIGE = "#E7DED3";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // The app asks before switching to a new version, so a form being filled in is not lost.
      registerType: "prompt",
      injectRegister: false,
      manifest: {
        name: "Minotaur",
        short_name: "Minotaur",
        lang: "en",
        start_url: "/",
        scope: "/",
        display: "standalone",
        theme_color: BEIGE,
        background_color: BEIGE,
        icons: [
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          { src: "maskable-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // Only the app shell is cached. API responses carry personal data, so
        // /api always goes to the network and is never stored.
        globPatterns: ["**/*.{js,css,html,woff2,png,svg}"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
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
