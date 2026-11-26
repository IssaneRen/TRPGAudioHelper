import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "url";
import { createWikiAdminPlugin } from "./scripts/wiki-admin-plugin";

export default defineConfig({
  plugins: [react(), tailwindcss(), createWikiAdminPlugin()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    proxy: { "/wiki/entities/entries/report.": "http://127.0.0.1:3001", "/blog/images/report-": "http://127.0.0.1:3001", "/site-api": { target:"http://127.0.0.1:3001", rewrite:path=>path.replace(/^\/site-api/, "") } },
    port: 8291,
    strictPort: true,
  },
});
