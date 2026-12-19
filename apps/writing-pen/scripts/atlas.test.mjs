import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as Y from 'yjs'
import { atlasDiff, parseRegions, readAtlas } from '../src/lib/atlas.ts'

test('only reads the JSON and compatible region polygons', () => {
  const html = '<svg viewBox="26 60 1322 970"><path class="region" data-id="isle" d="M10 20 L40 50 L30 40 Z"/></svg>' +
    '<script>throw Error();const data={"isle":{"name":"A","kind":"B","desc":"C","color":"#123456"}};const svg=null</script>'
  assert.equal(parseRegions(html).isle.desc, 'C')
  assert.throws(() => parseRegions(html.replace('data-id="isle"', 'data-id="none"')))
  assert.throws(() => parseRegions(html.replace('M10', '<script>')))
})

test('old stages, notes, pins, and layer changes survive round trips', () => {
  const doc = new Y.Doc()
  const before = readAtlas(doc)
  doc.getMap('atlasLayers').set('terrain', { name: 'A', asset: 'a' })
  doc.getMap('atlasPins').set('pin', { name: 'B', x: .2, y: .3 })
  doc.getMap('atlasNotes').set('isle', new Y.Text('C'))
  const copy = new Y.Doc()
  Y.applyUpdate(copy, Y.encodeStateAsUpdate(doc))
  const saved = readAtlas(copy)
  assert.deepEqual(atlasDiff(saved, readAtlas(doc)), [])
  assert.equal(atlasDiff(saved, before).length, 3)
  doc.getMap('atlasNotes').get('isle').insert(1, '2')
  doc.getMap('atlasPins').delete('pin')
  doc.getMap('atlasLayers').set('terrain', { name: 'A', asset: 'b' })
  assert.deepEqual(atlasDiff(readAtlas(doc), saved), ['修改图层　A', '移除地标　B', 'isle　C → C2'])
})

test('identically named territories retain their distinct descriptions', () => {
  const atlas = readAtlas(new Y.Doc())
  atlas.regions = { mainland: { name: 'A', kind: '本土' }, coast: { name: 'A', kind: '东岸' } }
  atlas.notes.coast = 'B'
  assert.deepEqual(atlasDiff(atlas), ['新增区域　A · 本土', '新增区域　A · 东岸', 'A · 东岸　— → B'])
})
