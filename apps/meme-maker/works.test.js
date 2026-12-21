import test from 'node:test'
import assert from 'node:assert/strict'
import { blank, workStore, newWork, serializeWork } from './web/works.js'
import { example, modes, layout, findTarget, draw } from './web/poster.js'

function memory() {
  const data = new Map()
  return () => ({
    get length() { return data.size },
    key: i => [...data.keys()][i],
    getItem: k => data.get(k),
    setItem: (k,v) => data.set(k,v),
    removeItem: k => data.delete(k)
  })
}

test('每个版式可直接从空白开始，生成时不带编辑提示', () => {
  modes.forEach((_,i) => {
    const state = blank(i)
    assert(!state.title && state.items.every(m => !m.caption && !m.id))
    const plan = layout(state,true)
    assert.equal(findTarget(plan,100,100).field,'title')
    assert.equal(plan.boxes.length,[9,5,1,6,6,3][i])
    const printed = []
    const ctx = new Proxy({measureText:()=>({width:20}),fillText:t=>printed.push(t)},
      {get:(obj,k)=>obj[k] || (()=>{})})
    draw(ctx,state,layout(state),new Map())
    assert(!printed.some(t=>/添加|填写|重选/.test(t)))
  })
})

test('同一模板生成两份，修改原件、复制、重载和删除互不干扰', () => {
  const storage = memory(), store = workStore(storage)
  const source = example(3), original = newWork(source), second = newWork(source)
  original.state.items[0].caption = '我的第一题'
  const copy = newWork(original.state)
  original.state.items[0].caption = '只改第一份'
  assert.equal(source.items[0].caption,example(3).items[0].caption)
  for(const work of [original,second,copy]) store.save(work)
  const loaded = workStore(storage)
  assert.equal(loaded.list().length,3)
  assert.equal(loaded.get(copy.id).state.items[0].caption,'我的第一题')
  assert.equal(loaded.get(original.id).state.items[0].caption,'只改第一份')
  assert.equal(loaded.get(second.id).state.items[0].caption,source.items[0].caption)
  loaded.remove(original.id)
  assert.equal(workStore(storage).list().length,2)
})

test('本地图只留空位，草稿保留配文，不保存临时编号、对象地址或撤销历史', () => {
  const work = newWork(example(0))
  Object.assign(work.state.items[0],{id:'local-0',url:'blob:secret',line:'私有字幕'})
  work.past.push({uri:'data:image/png,secret'})
  const raw = serializeWork(work)
  assert(!/local-0|secret|私有字幕/.test(raw))
  const entry = JSON.parse(raw).state.items[0]
  assert.equal(entry.id,'')
  assert.equal(entry.missing,true)
  assert.equal(entry.caption,work.state.items[0].caption)
  assert.equal(work.state.items[0].id,'local-0')
})

test('存储不可用时可继续在本页编辑', () => {
  const store = workStore(() => {throw Error('denied')})
  const work = newWork(blank(1))
  store.save(work)
  assert(store.get(work.id).temporary)
  assert(store.remove(work.id))
})
