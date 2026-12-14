import { defineConfig } from 'vite'
export default defineConfig({
  base: '/apps/video-studio/',
  server: { proxy: { '/site-api/': {target:'http://127.0.0.1:3001', rewrite:path=>path.slice(9)} } }
})
