import { validateCatalog } from './web/materials.js'
import { cpSync, rmSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'

rmSync('dist', { recursive: true, force: true })
cpSync('web', 'dist', { recursive: true })
execFileSync('unzip', ['-q', 'library.zip', '-d', 'dist/library'])
const files = readFileSync('dist/library/checksums.txt', 'utf8').trim().split('\n')
for (const line of files) {
  const [hash, name] = line.split('  ')
  const actual = createHash('sha256').update(readFileSync('dist/library/' + name)).digest('hex')
  if (actual !== hash) throw Error('素材校验失败 ' + name)
}
const assets = validateCatalog(JSON.parse(readFileSync('dist/library/index.json')))
const checked = new Set(files.map(line => line.split('  ')[1]))
if (checked.size !== assets.size + 1 || !checked.has('index.json')) throw Error('索引和校验清单不匹配')
for (const id of assets.keys()) if (!checked.has(id+'.jpg')) throw Error('缺少素材 '+id)
console.log('已校验 ' + (files.length - 1) + ' 张素材及索引')
