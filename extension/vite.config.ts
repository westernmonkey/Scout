import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { crx } from "@crxjs/vite-plugin";
import manifest from "./manifest.config";

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react(), crx({ manifest })],
  build: {
    rollupOptions: {
      input: {
        popup: path.resolve(root, "src/popup/index.html"),
        options: path.resolve(root, "src/options/index.html"),
        queueResults: path.resolve(root, "src/queue-results/index.html"),
      },
    },
  },
  resolve: {
    alias: {
      "@shared": path.resolve(root, "../extension-shared/src"),
    },
  },
});
