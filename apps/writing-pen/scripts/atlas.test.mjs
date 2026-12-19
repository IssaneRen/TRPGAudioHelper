import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as Y from 'yjs'
import { distanceKm, mapScale, parseCoordinates, savePin, scaleBar } from '../src/lib/atlas.ts'
import { appendPlace, atlasDiff, coordinates, mapPoint, parseRegions, placeLabel, readAtlas, storyPoints } from '../src/lib/atlas.ts'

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
  assert.deepEqual(atlasDiff(readAtlas(doc), saved), ['修改图层　A', '移除地标　B（108.00°W，36.00°N）', 'isle　C → C2'])
})

test('full map extent, equator and signed directions are stable', () => {
  assert.deepEqual(mapPoint(-180, 90), {x: 0, y: 0})
  assert.deepEqual(mapPoint(180, -90), {x: 1, y: 1})
  assert.equal(coordinates({x: .5, y: .5}), '0.00°，0.00°')
  assert.equal(coordinates({x: .75, y: .75}), '90.00°E，45.00°S')
  for (const [lon, lat] of [[181, 0], [0, -91], [NaN, 0], [0, Infinity]]) assert.equal(mapPoint(lon, lat), undefined)
  for (const lon of [-180, -12.34, 0, 67.89, 180]) for (const lat of [-90, -5.12, 0, 23.45, 90]) {
    const pin = { name: '岛', ...mapPoint(lon, lat) }
    assert.deepEqual(storyPoints(placeLabel(pin)), [pin])
  }
})

test('coordinates copied from the atlas and manually typed pairs resolve to the same point', () => {
  for (const lon of [-180, -13.05, 0, 13.05, 180]) for (const lat of [-90, -24.42, 0, 24.42, 90]) {
    const point = mapPoint(lon, lat)
    assert.deepEqual(parseCoordinates(coordinates(point)), point)
    assert.deepEqual(parseCoordinates(lon + ', ' + lat), point)
  }
  assert.deepEqual(parseCoordinates(' 13.05° w，24.42° S '), mapPoint(-13.05, -24.42))
  assert.deepEqual(parseCoordinates('−13.05 24.42'), mapPoint(-13.05, 24.42))
  for (const s of ['', '1,', '1,2,3', '12°3°', '10N,20W', '-10E,20N', '181,15', '0,91', '23,NaN']) {
    assert.equal(parseCoordinates(s), undefined)
  }
})

test('saved pins persist with their precise positions and never edit the story or duplicate on re-entry', () => {
  const draft = new Y.Doc()
  const pin = { name: '入口', x: .536251, y: .364334 }
  savePin(draft, pin)
  savePin(draft, { name: pin.name, ...parseCoordinates(coordinates(pin)) })
  const copy = new Y.Doc()
  Y.applyUpdate(copy, Y.encodeStateAsUpdate(draft))
  assert.deepEqual(Object.values(readAtlas(copy).pins), [pin])
  assert.equal(copy.getText('sessionPlaces').length, 0)
  draft.getMap('atlasPins').clear()
  assert.deepEqual(atlasDiff(readAtlas(draft), readAtlas(copy)), ['移除地标　' + placeLabel(pin)])
})

test('story locations survive snapshots, edits and revisits independently of permanent pins', () => {
  const doc = new Y.Doc()
  const places = doc.getText('sessionPlaces')
  places.insert(0, '已有记录')
  const a = { name: '北门', ...mapPoint(-120, 30) }
  const b = { name: '北门', ...mapPoint(15, -45) }
  appendPlace(doc, a)
  places.insert(places.length, ' 发现脚印')
  appendPlace(doc, a)
  appendPlace(doc, b)
  assert.equal(places.toString(), '已有记录\n北门（120.00°W，30.00°N） 发现脚印\n北门（15.00°E，45.00°S）')
  const archive = new Y.Doc()
  Y.applyUpdate(archive, Y.encodeStateAsUpdate(doc))
  places.delete(0, places.length)
  assert.deepEqual(storyPoints(places.toString()), [])
  assert.deepEqual(storyPoints(archive.getText('sessionPlaces').toString()), [a, b])
  assert.deepEqual(readAtlas(archive).pins, {})
  assert.deepEqual(storyPoints('错（190°E，0°）\n错（1°，0°）\n错（0°，91°N）'), [])
  const atlas = readAtlas(doc)
  assert.deepEqual(atlasDiff({...atlas, pins: {id: b}}, {...atlas, pins: {id: a}}),
    ['修改地标　' + placeLabel(a) + ' → ' + placeLabel(b)])
})

test('identically named territories retain their distinct descriptions', () => {
  const atlas = readAtlas(new Y.Doc())
  atlas.regions = { mainland: { name: 'A', kind: '本土' }, coast: { name: 'A', kind: '东岸' } }
  atlas.notes.coast = 'B'
  assert.deepEqual(atlasDiff(atlas), ['新增区域　A · 本土', '新增区域　A · 东岸', 'A · 东岸　— → B'])
})

test('the four aligned base maps share one flat distance scale', () => {
  const scale = mapScale(1080, 2644, 1940)
  assert.deepEqual(scale, { widthKm: 1080, heightKm: 792 })
  assert.deepEqual(mapScale(1080, 1744, 1279), scale)
  assert.equal(mapScale(1080, 0, 0), undefined)
  assert.equal(mapScale(-1, 100, 100), undefined)
  assert.equal(distanceKm(scale, mapPoint(-180, 90), mapPoint(180, 90)), 1080)
  assert.equal(distanceKm(scale, mapPoint(0, 90), mapPoint(0, -90)), 792)
  assert.equal(distanceKm(scale, {x: 0, y: 0}, {x: 3 / 1080, y: 4 / 792}), 5)
  for (const width of [320, 933, 1866, 3732]) {
    const {km, pixels} = scaleBar(scale, width)
    assert.ok(pixels <= 128 && pixels >= 50)
    assert.ok(Math.abs(km - pixels * 1080 / width) < 1e-9)
  }
})

test('scale revisions are scoped to each snapshot and leave existing coordinates untouched', () => {
  const doc = new Y.Doc()
  const empty = readAtlas(doc)
  assert.equal(empty.scale, undefined)
  const pin = {name: 'A', x: .2, y: .3}
  doc.getMap('atlasPins').set('a', pin)
  doc.getMap('sessionConfig').set('atlasScale', mapScale(1080, 1322, 970))
  const archive = new Y.Doc()
  Y.applyUpdate(archive, Y.encodeStateAsUpdate(doc))
  doc.getMap('sessionConfig').set('atlasScale', mapScale(2160, 1080, 792))
  assert.deepEqual(atlasDiff(readAtlas(doc), readAtlas(archive)), ['地图比例尺　1080 × 792 公里 → 2160 × 1584 公里'])
  assert.deepEqual(readAtlas(doc).pins.a, pin)
  assert.equal(readAtlas(archive).scale.widthKm, 1080)
})
