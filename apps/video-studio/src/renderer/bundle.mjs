// The checked bundle is installed on demand. Neither the main page nor the previews load the encoder.
import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const dist = 'src/renderer/build'
mkdirSync(dist, { recursive: true })
const aac = 'node_modules/@mediabunny/aac-encoder'
const licenses = [
  'Mediabunny and @mediabunny/aac-encoder (MPL 2.0) https://github.com/Vanilagy/mediabunny',
  readFileSync('node_modules/mediabunny/LICENSE', 'utf8'),
  readFileSync(aac + '/README.md', 'utf8'),
  readFileSync(aac + '/licenses/ffmpeg/COPYING.LGPLv2.1', 'utf8'),
].join('\n').replaceAll('*/', '* /')
const { outputFiles: [bundle] } = await build({
  entryPoints: ['src/renderer/encode.js'],
  platform: 'browser', target: 'es2022', format: 'esm', bundle: true, minify: true,
  write: false, banner: { js: '/*!\n' + licenses + '\n*/' },
})
const id = createHash('sha256').update(bundle.contents).digest('hex')
writeFileSync(dist + '/encoder.bin', bundle.contents)
writeFileSync(dist + '/manifest.js', `export {default as url} from './encoder.bin?url'
export const sha256 = '${id}'
export const bytes = ${bundle.contents.byteLength}
`)
