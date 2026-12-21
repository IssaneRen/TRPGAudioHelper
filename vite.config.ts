import { cpSync, existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "url";
import { createWikiAdminPlugin } from "./scripts/wiki-admin-plugin";

export default defineConfig({
  build: { copyPublicDir: false },
  plugins: [react(), tailwindcss(), createWikiAdminPlugin(), {
    name: "live2d-player",
    buildStart() {
      // 保留独立播放器的原始 ES 模块、内嵌源码的 source map 和许可。
      const pkg = resolve("node_modules/banana-live2d-player");
      const engine = resolve("public/live2d/engine");
      cpSync(resolve(pkg, "LICENSE.md"), resolve(engine, "LICENSE.md"));
      for (const name of readdirSync(resolve(pkg, "dist"))) {
        if (/^(index|live2d-[\w-]+|tongue-[\w-]+)\.js(\.map)?$/.test(name)) {
          cpSync(resolve(pkg, "dist", name), resolve(engine, name));
        }
      }
    },
  }, {
    name: "public-shell",
    apply: "build",
    writeBundle({ dir }) {
      if (!dir) throw new Error("Missing build output");
      for (const name of ["config", "live2d", "sound-effects", "vite.svg"]) {
        cpSync(resolve("public", name), resolve(dir, name), { recursive: true });
      }
      const social = "content-assets/social";
      if (existsSync(resolve("public", social))) {
        cpSync(resolve("public", social), resolve(dir, social), { recursive: true });
      }
      cpSync(resolve(dir, "index.html"), resolve(dir, "apps/index.html"));
    },
  }],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    proxy: { "/wiki/entities/entries/": "http://127.0.0.1:3001", "/blog/images/report-": "http://127.0.0.1:3001", "/site-api": { target:"http://127.0.0.1:3001", rewrite:path=>path.replace(/^\/site-api/, "") } },
    port: 8291,
    strictPort: true,
  },
});
