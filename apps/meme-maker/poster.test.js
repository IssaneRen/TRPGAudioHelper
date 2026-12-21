import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { validateCatalog, localImage, slotFor } from './web/materials.js'
import { formFragment, readForm, draw, modes, templateIds, templatePage, example, examples, layout, move, findTarget, tile } from './web/poster.js'

test('素材 ID 唯一，每个预设都可离线出图，点击中心可选中对应格子', () => {
  const index = JSON.parse(execFileSync('unzip', ['-p', 'library.zip', 'index.json']))
  const ids = validateCatalog(index)
  assert.equal(modes.length,6)
  assert.deepEqual(examples.map(items => items.length),templateIds.map(list => list.length))
  assert.equal(ids.size, index.length)
  const paths = new Set(execFileSync('unzip', ['-Z1', 'library.zip'], {encoding:'utf8'}).split('\n'))
  for (const id of ids.keys()) assert(paths.has(id+'.jpg'), id)
  examples.forEach((presets,mode) => presets.forEach((_,i) => {
    const state = example(mode,i)
    const plan = layout(state)
    for (const {x,y,w,h,text,index} of plan.boxes) {
      const m = state.items[index]
      assert(ids.has(m.id))
      if (m.line) assert(slotFor(ids,m.id), '模板使用了不能加字的图片 '+m.id)
      assert(x >= 0 && x+w <= plan.width && y+h+text <= plan.height)
      assert.equal(findTarget(plan, x+w/2, y+h/2).index,index)
    }
  }))
})

test('印象模板每页四张，翻页后点击的模板与原直链一致', () => {
  const first = templatePage(0), second = templatePage(0,1)
  assert.equal(first.total,2)
  assert.deepEqual(first.cards.map(c => c.name),['克莱恩的印象','正义小姐的印象','跑团','打工人'])
  assert.deepEqual(second.cards.map(c => c.name),['群聊','养猫'])
  const cards = first.cards.concat(second.cards)
  assert.deepEqual(cards.map(c => templateIds[0][c.index]),['klein','audrey','trpg','office','chat','cat'])
  assert.equal(example(0,second.cards[0].index).title,'我在群里的人设一览')
  assert.equal(templatePage(0,2).current,1)
  assert.equal(templatePage(2).total,1)
})

test('诡秘素材排在前面，两个模板有固定中心图和可编辑台词', () => {
  const list = JSON.parse(execFileSync('unzip',['-p','library.zip','index.json']))
  const assets = validateCatalog(list)
  const lotm = list.filter(m => m.group === '诡秘之主')
  assert(lotm.length > 0)
  assert.deepEqual(list.slice(0,lotm.length),lotm)
  for (const [i,name] of ['克莱恩','奥黛丽'].entries()) {
    const state = example(0,i)
    const center = state.items[4]
    assert.equal(center.caption,'这是'+name+'↑')
    assert.equal(assets.get(center.id).type,'fixed')
    const images = new Map(), texts = []
    for (const m of state.items) images.set(m.id,{width:200,height:200})
    const ctx = new Proxy({measureText:()=>({width:100}),fillText:t=>texts.push(t)},
      {get:(obj,key)=>obj[key] || (()=>{})})
    draw(ctx,state,layout(state),images,assets)
    for (const m of state.items.filter(item => item !== center)) {
      assert(m.line)
      for (const line of m.line.split('\n')) assert(texts.includes(line))
    }
    state.items[0].line = '测试'
    assert.notEqual(example(0,i).items[0].line,'测试')
  }
})

test('九宫格拖动仅交换图片和裁剪设置', () => {
  const state = example(0)
  const captions = state.items.map(m => m.caption)
  const id = state.items[1].id
  state.items[1].zoom = 2
  move(state,1,{index:4})
  assert.equal(state.items[4].id,id)
  assert.equal(state.items[4].zoom,2)
  assert.deepEqual(state.items.map(m => m.caption),captions)
})

test('榜单拖到空处保留配文，超过四张换行，空档仍可拖入', () => {
  const state = example(1)
  const plan = layout(state)
  const card = state.items[4]
  move(state,4,findTarget(plan,1100,plan.bands[4].y+20))
  assert.equal(card.row,4)
  assert.equal(state.items.at(-1),card)
  state.items.push(tile('test','',4))
  const next = layout(state)
  assert(next.height > plan.height)
  assert.equal(next.bands.length,5)
  move(state,0,findTarget(next,400,next.bands[2].y+20))
  assert.equal(state.items.at(-1).row,2)
})

test('单图清空标题和配文会释放图片空间', () => {
  const state = example(2)
  const height = layout(state).boxes[0].h
  state.title = state.items[0].caption = ''
  assert(layout(state).boxes[0].h > height)
})

test('入库拒绝未分类、越界、缺少改字区域和伪装本地图', () => {
  const fixed = {id:'s1',group:'猫',name:'好'}
  for (const item of [fixed,{...fixed,type:'editable'}, {...fixed,type:'fixed',slot:{}},
    {...fixed,type:'editable',slot:{x:90,y:1,w:30,h:20,original:'',color:'#fff',fill:'#fff'}},
    {...fixed,id:'local-0',type:'fixed'}]) assert.throws(() => validateCatalog([item]))
  assert.equal(localImage('blob:1').type,'fixed')
})

test('只有可改字图片绘制图内文字，图内文字跟图走，配文留在原格', () => {
  const assets = validateCatalog(JSON.parse(execFileSync('unzip',['-p','library.zip','index.json'])))
  const state = example(3)
  const fixed = [...assets.values()].find(item => item.type==='fixed')
  const images = new Map(), texts = []
  const ctx = new Proxy({ measureText: () => ({width:10}), fillText: t => texts.push(t) },
    { get: (obj,key) => obj[key] || (() => {}) })
  const local = localImage('blob:1')
  for (const [i,id] of ['s1',fixed.id,'local-0'].entries()) {
    images.set(id,{width:100,height:100})
    state.items[i] = {...tile(id,'格'+i),line:'改字'+i}
  }
  assert.equal(slotFor(assets,'local-0'),null)
  assert.equal(local.type,'fixed')
  move(state,0,{index:2})
  assert.equal(state.items[2].line,'改字0')
  assert.equal(state.items[2].caption,'格2')
  draw(ctx,state,layout(state),images,assets)
  assert.deepEqual(texts.filter(t=>t.startsWith('改字')),['改字0'])
})

test('标题、左右栏、配文与档名可点选，互填空表仍有六个落点', () => {
  const plan = layout(example(4))
  assert.equal(findTarget(plan,300,96).field,'title')
  assert.equal(findTarget(plan,300,220).field,'left')
  assert.equal(findTarget(plan,900,220).field,'right')
  assert.equal(findTarget(layout(example(1)),100,250).field,'row')
  assert.deepEqual(findTarget(layout(example(5)),700,400),{index:0,field:'caption'})
  const blank = example(3)
  blank.items = blank.items.map(item=>tile('',item.caption))
  assert.equal(layout(blank).boxes.length,6)
})

test('空表链接只含标题和题目，接收方不会载入本地图片或图内文字', () => {
  const state = example(3)
  state.items[0] = {...tile('local-0','见面时\n像什么？'),line:'私密'}
  const fragment = formFragment(state)
  assert(!decodeURIComponent(fragment).includes('私密'))
  assert(!fragment.includes('local-0'))
  const parsed = readForm(new URL('https://example.org/'+fragment).hash)
  assert.deepEqual(parsed.items.map(m=>m.caption),state.items.map(m=>m.caption))
  assert(parsed.items.every(m=>!m.id))
  assert.equal(readForm('#form=%ZZ'),null)
  assert.equal(readForm('#form=[]'),null)
})
