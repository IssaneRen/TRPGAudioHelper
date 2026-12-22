import { defineConfig } from 'vite'
import { copyFileSync, mkdirSync, readdirSync, createReadStream } from 'node:fs'
import { resolve } from 'node:path'

const base = '/apps/christmas-tree/'
const wasm = resolve('node_modules/@mediapipe/tasks-vision/wasm')
// FilesetResolver.forVisionTasks uses the classic loader, with a no-SIMD fallback.
const files = readdirSync(wasm).filter(name => /^vision_wasm_(nosimd_)?internal\.(js|wasm)$/.test(name))
const proxy = { '/site-api/': {target:process.env.CHRISTMAS_GATEWAY || 'http://127.0.0.1:3001', rewrite:path=>path.slice(9)} }
export default defineConfig({
  base, server: { proxy }, preview: { proxy },
  plugins: [{
    name:'local-gesture-runtime',
    configureServer(server) {
      server.middlewares.use(base+'wasm', (req,res,next) => {
        const name = req.url.split('?')[0].slice(1)
        if (!files.includes(name)) return next()
        res.setHeader('Content-Type',name.endsWith('.wasm')?'application/wasm':'text/javascript')
        createReadStream(resolve(wasm,name)).pipe(res)
      })
    },
    writeBundle({dir}) {
      mkdirSync(resolve(dir,'wasm'),{recursive:true})
      for (const file of files) copyFileSync(resolve(wasm,file),resolve(dir,'wasm',file))
    },
  }],
})
