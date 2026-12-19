import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as Y from 'yjs'
import { fuLabels, portraitSrc } from '../src/lib/fu-character.ts'

test('FU cards cover the existing keys and keep private thumbnails out of URLs', () => {
  for (const key of ['name','敏捷 DEX','洞察 INS','力量 MIG','意志 WLP','角色等级','职业／职业等级','经验 XP',
    'HP','MP','物资点 IP','Fabula 点','羁绊','装备','portrait','player','skills','companion','transformation'])
    assert.ok(fuLabels.has(key), key)
  assert.equal(portraitSrc('https://example.com/photo.jpg'), undefined)
  assert.equal(portraitSrc('data:image/svg+xml;base64,Zm9v'), undefined)
  assert.equal(portraitSrc('data:image/jpeg;base64,' + 'A'.repeat(48000)), undefined)
  assert.ok(portraitSrc('data:image/jpeg;base64,/9j/2Q=='))
})

test('FU character updates merge alongside independent map edits without changing the prior stage', () => {
  const draft = new Y.Doc()
  const actor = new Y.Map()
  draft.getMap('sessionActors').set('pc', actor)
  actor.set('system', 'FU')
  actor.set('HP', '20/35')
  const snapshot = Y.encodeStateAsUpdate(draft)
  const other = new Y.Doc()
  Y.applyUpdate(other, snapshot)
  other.getMap('atlasNotes').set('town', new Y.Text('Town'))
  for (const key of fuLabels.keys()) if (!actor.has(key)) actor.set(key, key)
  Y.applyUpdate(other, Y.encodeStateAsUpdate(draft, Y.encodeStateVector(other)))
  assert.deepEqual(other.getMap('sessionActors').get('pc').toJSON(), actor.toJSON())
  assert.equal(other.getMap('atlasNotes').get('town').toString(), 'Town')
  const archive = new Y.Doc()
  Y.applyUpdate(archive, snapshot)
  assert.deepEqual(archive.getMap('sessionActors').get('pc').toJSON(), { system: 'FU', HP: '20/35' })
})
