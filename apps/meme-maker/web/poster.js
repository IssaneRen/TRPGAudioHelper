import { slotFor } from './materials.js'

export const modes = ['印象九宫格', '从夯到拉', '单图配字', '好友印象收集', '初见 VS 熟后', '反应三连']
export const templateIds = [['klein','audrey','trpg','office','chat','cat'],['boss','cats'],['slow','monday','oops','wish'],['friends','pet'],['before','roommate'],['reply','payday']]
const tiers = ['夯', '顶级', '人上人', 'NPC', '拉完了']
const colors = ['#ff5548','#ffa64a','#ffdf47','#fff0be','#ffffff']
export const examples = [
  [
    ['克莱恩的印象', '克莱恩的印象', [
      ['s1216','误闯灰雾时↑',0,'别慌，先装个神'],['s1198','遇到危险时↑',0,'阿兹克 papa！'],['s1074','读大帝日记时↑',0,'绷住，我是愚者'],
      ['s1080','正义小姐有困难时↑',0,'这次就不收报酬了'],['s4000','这是克莱恩↑'],['s1090','小太阳有危险时↑',0,'别急，慢慢说，我在听'],
      ['s2073','对伦纳德↑',0,'诗人同学，手下留坟！'],['s1075','对威尔↑',0,'两支冰淇淋，能重启吗？'],['s1000','对信使小姐↑',0,'这封信……能到付吗？']]],
    ['正义小姐的印象', '正义小姐的印象', [
      ['s1185','对世界先生↑',0,'他真的好温柔啊！'],['s1183','对苏茜↑',0,'我最好的伙伴！'],['s3003','对愚者先生↑',0,'赞美愚者先生！'],
      ['s1181','对哥哥↑',0,'（苏茜的序列\n都比你高了……）'],['s1001','这是奥黛丽↑'],['s102','对A先生↑',0,'像吃了只苍蝇'],
      ['s3002','对休↑',0,'原来你是用三棱刺\n说服人的？！'],['s1090','对佛尔思↑',0,'原来这么痛苦……\n抱抱你'],['s3004','对小太阳↑',0,'真是诚实质朴啊……']]],
    ['跑团', '我的跑团人设一览', [
      ['010-043','听规则时↑'],['010-014','轮到我时↑'],['010-080','队友大成功↑'],
      ['010-099','队友大失败↑'],['010-033','这是本团军师↑'],['015-040','团灭复盘↑'],
      ['109-001','看见线索↑'],['109-002','写团报↑'],['010-101','约周末早团↑']]],
    ['打工人', '我的职场人设一览', [
      ['s162','在工位上↑'],['s85','接到电话↑'],['s131','对甲方↑'],
      ['s182','发工资那天↑'],['s14','这是我本人↑'],['s6','看到实发↑'],
      ['s169','周五 18:00↑'],['s78','周日 23:59↑'],['s75','周一 08:00↑']]],
    ['群聊', '我在群里的人设一览', [
      ['010-058','有人借钱↑'],['015-029','有人拼单↑'],['010-014','有人喊我↑'],
      ['015-027','有人发广告↑'],['010-033','这是群主↑'],['010-109','有人退群↑'],
      ['010-019','有人发瓜↑'],['010-043','没听懂时↑'],['010-035','群里要聚餐↑']]],
    ['养猫', '我家猫的人设一览', [
      ['010-024','对送罐头的↑'],['010-014','对新猫窝↑'],['010-166','对纸箱↑'],
      ['010-119','对我伸出的手↑'],['010-077','这是我祖宗↑'],['010-058','对宠物医生↑'],
      ['010-035','白天的它↑'],['010-041','凌晨三点↑'],['010-109','饭晚了一分钟↑']]],
  ], [
    ['老板语录','老板的话，从夯到拉', [
      ['s15','提前放假',0],['s182','奖金到账',0],['s176','今天居家',1],
      ['s126','我请奶茶',1],['s187','按你说的办',2],['s28','在吗',3],
      ['s47','简单开个会',4],['s134','还是第一版',4],['s128','周末辛苦下',4]]],
    ['猫咪','猫的营业态度评级', [
      ['010-024','蹭头咪',0],['010-166','比心咪',0],['010-080','击掌咪',1],
      ['010-033','工地咪',1],['010-014','问号咪',2],['010-057','鸭力咪',2],
      ['010-077','路过咪',3],['010-035','瘫倒咪',3],['010-119','咬人咪',4]]],
  ], [
    ['已读','领导说这事不急', [['s1','于是我也没做']]],
    ['周一','周一早上进入公司', [['010-058','已切换为省电模式']]],
    ['嘴硬','被同事看到我吐槽他', [['015-040','下次建个新群']]],
    ['许愿','青天大老爷', [['s78','我想回到周五下午']]],
  ], [
    ['互填印象','在你眼里，我像什么？', [
      ['s181','一种动物'],['s145','一种食物'],['s75','一种姿势'],
      ['s14','一个眼神'],['s85','一项爱好'],['s182','一种精神状态']]],
    ['我家毛孩','用六张图形容我家小猫', [
      ['s195','体型'],['s47','脾气'],['s174','绝技'],
      ['s6','饭量'],['s78','最爱的玩具'],['s127','对我的态度']]],
  ], [
    ['交朋友','我朋友说我变了', [
      ['s35','话很少'],['s85','发了 17 条语音'],
      ['s132','很有礼貌'],['s134','开门，我在你家楼下'],
      ['s21','看着挺正常'],['s145','不敢给别人看']]],
    ['室友','我的室友观察日记', [
      ['s126','你好呀'],['s127','带饭了吗'],
      ['s72','我睡得很早'],['s17','五点了还不困'],
      ['s32','我不太会打扰人'],['s90','你睡了吗？']]],
  ], [
    ['回消息','你为什么不回消息', [
      ['s6','看到了'],['s167','脑子里回了'],['s75','以为你收到了']]],
    ['发工资','工资的完整生命周期', [
      ['s187','已到账'],['s180','已自动还款'],['s165','已期待下个月']]],
  ],
]

export function templatePage(mode, page = 0) {
  const size = 4, total = Math.ceil(examples[mode].length / size)
  const current = Math.max(0,Math.min(page,total - 1))
  const offset = current * size
  const cards = examples[mode].slice(offset,offset+size).map(([name],i) => ({name,index:offset+i}))
  return {current,total,cards}
}

export function tile(id, caption = '', row = 0, line) {
  return { id, caption, row, zoom: 1, x: 0, y: 0, fit: true, ...(line ? {line} : {}) }
}
export function example(mode, index = 0) {
  const [, title, items] = examples[mode][index]
  return { mode, title, columns:['初见','熟后'], rows: [...tiers], items: items.map(args => tile(...args)) }
}

// 只分享题目，图片、图片编号和图内文字都留在发起人的页面。
export function formFragment(state) {
  return '#form=' + encodeURIComponent(JSON.stringify([state.title,...state.items.map(m => m.caption)]))
}
export function readForm(fragment) {
  if (!fragment.startsWith('#form=') || fragment.length > 5000) return null
  try {
    const fields = JSON.parse(decodeURIComponent(fragment.slice(6)))
    if (!Array.isArray(fields) || fields.length !== 7 ||
        fields.some((t,i) => typeof t !== 'string' || t.length > (i ? 40 : 32) || t.split('\n').length > (i ? 2 : 1))) return null
    return { ...example(3), title:fields[0], items:fields.slice(1).map(t => tile('',t)) }
  } catch { return null }
}

export function layout({ mode, title, items, rows }, editing = false) {
  const margin = title || editing ? 190 : 36
  const boxes = [], bands = []
  let height = 1600
  if (mode === 0) {
    items.forEach((_, i) => boxes.push({
      x: 57 + i % 3 * 390, y: margin + Math.floor(i / 3) * 464,
      w: 306, h: 306, text: 132, index: i
    }))
  } else if (mode === 1) {
    height = margin
    rows.forEach((name, row) => {
      const start = height
      const indexes = []
      items.forEach((m, index) => { if (m.row === row) indexes.push(index) })
      indexes.forEach((index, i) => boxes.push({
        x: 204 + (i % 4) * 244, y: start + 14 + 278 * Math.floor(i / 4),
        w: 228, h: 222, text: 48, index
      }))
      height += Math.max(1, Math.ceil(indexes.length / 4)) * 278 + 16
      bands.push({ y: start, h: height - start, row, name })
    })
    height += 32
  } else if (mode === 3) {
    height = margin + 1060
    items.forEach((_,i) => boxes.push({
      x:54 + i%3 * 376, y:margin + 20 + Math.floor(i/3)*510,
      w:340, h:340, text:130, index:i
    }))
  } else if (mode === 4) {
    height = margin + 1510
    items.forEach((_,i) => boxes.push({
      x:138 + i%2 * 584, y:margin + 122 + Math.floor(i/2)*456,
      w:340, h:340, text:106, index:i
    }))
  } else if (mode === 5) {
    height = margin + 1260
    items.forEach((_,i) => boxes.push({
      x:60, y:margin + i*412, w:376, h:376, text:0, index:i
    }))
  } else {
    height = 1200
    boxes.push({ x: 40, y: margin, w: 1120, h: 1150 - margin - (items[0].caption || editing ? 175 : 0), text: items[0].caption || editing ? 175 : 0, index: 0 })
  }
  return { width: 1200, height, boxes, bands, mode, margin, editing }
}

export function findTarget(plan, x, y) {
  const box = plan.boxes.find(b => x >= b.x - 8 && x < b.x + b.w + 8 && y >= b.y && y < b.y + b.h + b.text)
  const band = plan.bands.find(b => y >= b.y && y < b.y + b.h)
  const target = { index: box?.index, row: band?.row }
  if (plan.margin === 190 && y < 180) target.field = 'title'
  else if (plan.mode === 4 && y >= plan.margin && y < plan.margin+100) target.field = x < 600 ? 'left' : 'right'
  else if (band && x < 188) target.field = 'row'
  else if (box && y >= box.y + box.h) target.field = 'caption'
  else if (plan.mode === 5 && x > 436) {
    const side = plan.boxes.find(b => y >= b.y && y < b.y+b.h)
    if (side) return { index:side.index, field:'caption' }
  }
  return target
}

export function move(state, from, { index, row }) {
  const items = state.items
  if (index === from) return
  if (state.mode === 1 && row != null) {
    const [moved] = items.splice(from, 1)
    moved.row = row
    items.splice(index ?? items.length, 0, moved)
  } else if (index != null) {
    const a = items[from], b = items[index]
    items[from] = { ...b, caption: a.caption }
    items[index] = { ...a, caption: b.caption }
  }
}

function label(ctx, text, x, y, w, size, color = '#101010', outline = false) {
  const lines = text.split('\n').slice(0, 2)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = color
  const setFont = () => { ctx.font = 'bold ' + size + 'px "PingFang SC","Microsoft YaHei",sans-serif' }
  setFont()
  const widest = Math.max(...lines.map(line => ctx.measureText(line).width))
  if (widest > w) { size = Math.floor(size * w / widest); setFont() }
  lines.forEach((line, i) => {
    const baseline = y + (i - (lines.length - 1) / 2) * size * 1.14
    if (outline) {
      ctx.strokeStyle = '#121212'
      ctx.lineWidth = size * .12
      ctx.lineJoin = 'round'
      ctx.strokeText(line,x,baseline,w)
    }
    ctx.fillText(line,x,baseline,w)
  })
}

function lettering(ctx, slot, value, x, y, w, h) {
  if (!slot || value == null || value === slot.original) return
  const left = x + w * slot.x / 100, top = y + h * slot.y / 100
  const width = w * slot.w / 100, height = h * slot.h / 100
  ctx.fillStyle = slot.fill
  ctx.fillRect(left,top,width,height)
  const size = Math.min(w * .15, height * (value.includes('\n') ? .38 : .74))
  label(ctx,value,left+width/2,top+height/2,width*.94,size,slot.color,slot.fill==='transparent')
}

export function draw(ctx, state, plan, images, assets = new Map()) {
  const { mode, items, title } = state
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, plan.width, plan.height)
  if (title) label(ctx, title, 600, 100, 1110, 95)
  else if (plan.editing) label(ctx,'点击添加标题',600,100,1110,72,'#969d91')
  if (mode === 4) {
    state.columns.forEach((name,i) => {
      ctx.fillStyle = i ? '#ffc6af' : '#cde8ff'
      ctx.fillRect(32+584*i,plan.margin,552,98)
      label(ctx,name,308+584*i,plan.margin+49,518,58)
    })
  }
  for (const { y, h, row, name } of plan.bands) {
    ctx.fillStyle = '#e2e4e8'
    ctx.fillRect(32, y, 1136, h)
    ctx.fillStyle = colors[row]
    ctx.fillRect(32, y, 156, h)
    ctx.strokeStyle = '#161616'
    ctx.lineWidth = 3
    ctx.strokeRect(32, y, 1136, h)
    ctx.strokeRect(32, y, 156, h)
    label(ctx, name, 110, y + h / 2, 136, 44)
  }
  for (const { x, y, w, h, text, index } of plan.boxes) {
    const m = items[index], image = images.get(m.id)
    ctx.fillStyle = image ? '#fff' : '#eee'
    ctx.fillRect(x,y,w,h + text)
    if (image) {
      const slot = slotFor(assets,m.id)
      // 单独给台词留白，缩放图片时不会裁掉台词或遮住表情。
      const below = slot?.position === 'below'
      const footer = below && m.line ? h * (m.line.includes('\n') ? .31 : .18) : 0
      const photoH = h - footer
      const scale = (m.fit ? Math.min : Math.max)(w / image.width, photoH / image.height) * m.zoom
      const iw = image.width * scale, ih = image.height * scale
      ctx.save()
      ctx.beginPath()
      ctx.rect(x,y,w,photoH)
      ctx.clip()
      const left = x + (w - iw) / 2 + m.x * Math.max(0, iw - w) / 2
      const top = y + (photoH - ih) / 2 + m.y * Math.max(0, ih - photoH) / 2
      ctx.drawImage(image,left,top,iw,ih)
      if (!below) lettering(ctx,slot,m.line,left,top,iw,ih)
      ctx.restore()
      if (footer) lettering(ctx,slot,m.line,x,y+photoH,w,footer)
    }
    if (!m.id && plan.editing) {
      label(ctx,m.missing ? '重新选图' : '＋',x+w/2,y+h/2,w*.9,m.missing ? 50 : Math.min(122,w*.32),'#989d95')
    }
    const caption = m.caption || (plan.editing ? (mode === 3 ? '填写题目' : '添加配文') : '')
    const ink = !m.caption ? '#868c82' : mode === 0 && index === 4 ? '#e44329' : '#101010'
    if (mode === 3) {
      ctx.strokeStyle = '#151515'
      ctx.lineWidth = 4
      ctx.strokeRect(x-10,y-10,w+20,h+text)
      ctx.fillStyle = ['#ffee88','#ddf5b8','#ffceac','#c5e3ff','#efd6ff','#ffd2dc'][index]
      ctx.fillRect(x-8,y+h+8,w+16,text-20)
      label(ctx,caption,x+w/2,y+h+text/2,w-4,m.caption.includes('\n') ? 40 : 49,ink)
      if (!m.id && !plan.editing) label(ctx,'＋',x+w/2,y+h/2,w,100,'#bdbdbd')
      continue
    }
    if (mode === 4) {
      label(ctx,caption,x+w/2,y+h+text/2,536,m.caption.includes('\n') ? 38 : 53,ink)
      continue
    }
    if (mode === 5) {
      ctx.fillStyle = ['#f5f5ef','#f5f5ef','#e1faaf'][index]
      ctx.fillRect(x+w,y,700,h)
      label(ctx,caption,x+w+350,y+h/2,646,81,ink)
      continue
    }
    const size = mode === 0 ? (m.caption.includes('\n') ? 43 : 58) : mode === 1 ? 31 : (m.caption.includes('\n') ? 70 : 90)
    label(ctx, caption, x + w / 2, y + h + text / 2, mode === 0 ? 370 : w - 6,
      size, ink)
  }
}
