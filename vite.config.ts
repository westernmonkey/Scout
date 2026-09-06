import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { crx } from "@crxjs/vite-plugin";
import manifest from "./manifest.config";

const root = path.dirname(fileURLToPath(import.meta.url));

function copyPdfWorker(): Plugin {
  return {
    name: "copy-pdf-worker",
    writeBundle() {
      const src = path.resolve(root, "node_modules/pdfjs-dist/build/pdf.worker.min.mjs");
      const dest = path.resolve(root, "dist/pdf.worker.min.mjs");
      if (fs.existsSync(src)) fs.copyFileSync(src, dest);
    },
  };
}

export default defineConfig({
  plugins: [react(), crx({ manifest }), copyPdfWorker()],
  build: {
    rollupOptions: {
      input: {
        popup: path.resolve(root, "src/ui/popup/index.html"),
        options: path.resolve(root, "src/ui/options/index.html"),
        queue: path.resolve(root, "src/ui/queue/index.html"),
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(root, "src"),
    },
  },
});
