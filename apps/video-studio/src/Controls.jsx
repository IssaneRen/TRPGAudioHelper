import React,{useEffect,useState,useRef} from 'react'
import {ArrowUp,ArrowDown,Trash2,Plus,Upload,Copy,MapPin,Pentagon,Undo2} from 'lucide-react'
import {tracks} from './audio'
import {drawMap,prepare} from './visual'
import {effects,fileData,categoryOf,categories} from './library'
import {stickers,motions} from './visual/stickers'
import {LiveFields} from './LiveFields'
import {FxPanel} from './FxPanel'
import {tier} from './timing'

export function FileButton({children,accept='application/json,.json',read,notify}) {
  const input=useRef()
  return <><button onClick={()=>input.current.click()}><Upload/>{children}</button>
    <input hidden ref={input} type="file" accept={accept} onChange={async e=>{
      const file=e.target.files[0]
      e.target.value=''
      if(file) try {await read(file)} catch(err){notify(err.message)}
    }}/></>
}
function NumberBox({value,onChange,min=-1e15,max=1e15,...rest}) {
  const [raw,set]=useState(String(value))
  useEffect(()=>{if(Number(raw)!==value||raw==='')set(String(value))},[value])
  return <input type="number" step="any" min={min} max={max} value={raw}
    onChange={e=>{const v=e.target.value;set(v);if(v!==''&&+v>=min&&+v<=max)onChange(+v)}}
    onBlur={()=>set(String(value))} {...rest}/>
}
function Fx({value,edit,map=false}){
  return <select aria-label="特效" value={value} onChange={e=>edit(e.target.value)}>
    {Object.entries(effects).map(([k,v])=><option key={k} value={k}>{map&&k==='none'?'跟随档位':v}</option>)}
  </select>
}
function Music({id,edit,graded,notify}) {
  const custom=id.startsWith('data:')
  return <div className="row music"><select aria-label="配乐" value={custom?'custom':id} onChange={e=>edit(e.target.value)}>
    {custom&&<option value="custom">本机音频</option>}
    {tracks.filter(t=>graded||t.id!=='tier').map(t=><option key={t.id} value={t.id}>{t.label}</option>)}
  </select><FileButton accept="audio/*" notify={notify} read={async f=>edit(await fileData(f,'audio'))}>选曲</FileButton></div>
}
function MusicFields({value,edit,map,notify}) {
  return <>
    <div>背景音乐<Music id={value.music} edit={music=>edit({music,bpm:tracks.find(t=>t.id===music)?.bpm??value.bpm})} graded={map} notify={notify}/></div>
    <label>节奏频率 · BPM<NumberBox min={30} max={300} value={value.bpm} onChange={bpm=>edit({bpm})}/></label>
  </>
}

export function Settings({c,edit,notify,script,playback,original,setScore}) {
  const map=c.format==='map'
  function patch(i,data){edit({tiers:c.tiers.map((t,j)=>j===i?{...t,...data}:t)})}
  return <>
    <section className="fields">
      <label>配置名称<input value={c.name} maxLength={120} onChange={e=>edit({name:e.target.value})}/></label>
      {map?<MusicFields value={c} edit={edit} map notify={notify}/>:<>
        <fieldset className="fields score" disabled={!!script.lock}>
          <div className="row"><strong>{script.lock?'锁版配乐':script.score?'本脚本自选':original?'自动匹配原配乐':'使用配置默认'}</strong>
            <span className="grow"/>
            {script.score&&!script.lock&&<button onClick={()=>setScore(undefined)}>{original?'恢复原配乐':'恢复配置默认'}</button>}
          </div>
          <MusicFields value={playback} notify={notify} edit={patch=>setScore({
            ...(patch.music===undefined?script.score:{}),music:playback.music,bpm:playback.bpm,...patch
          })}/>
          {tracks.some(t=>t.id===playback.music&&t.bpm)&&<label>配乐开头跳过拍数
            <NumberBox min={0} value={script.score?.skipBeats??0} onChange={skipBeats=>setScore({music:playback.music,bpm:playback.bpm,skipBeats})}/>
          </label>}
          {!script.lock&&<small>选曲和调速只影响当前脚本。</small>}
        </fieldset>
        <details><summary>配置默认配乐</summary>
          <p>新脚本和没有原配乐的脚本沿用这里的设置。</p>
          <div className="fields"><MusicFields value={c} edit={edit} notify={notify}/></div>
        </details>
      </>}
      <label>顶部文案<input value={c.header} maxLength={200} onChange={e=>edit({header:e.target.value})}/></label>
      <label>底部文案<textarea value={c.footer} maxLength={400} rows="2" onChange={e=>edit({footer:e.target.value})}/></label>
    </section>
    {map&&<><div className="row"><h3>分值档位</h3><button onClick={()=>edit({tiers:[{...c.tiers[0],min:Math.max(...c.tiers.map(t=>t.min))+1},...c.tiers]})}><Plus/>加一档</button></div>
      <p>按分值下限匹配，低于全部下限时取最低档。选择「跟随分值档位」启用分段配乐。</p>
      {c.tiers.map((t,i)=><div className="band" style={{borderColor:t.color}} key={i}>
        <div className="row">
          <label>下限<NumberBox value={t.min} onChange={min=>patch(i,{min})}/></label>
          <label>图标<input value={t.icon} maxLength={40} onChange={e=>patch(i,{icon:e.target.value})}/></label>
          <label className="wide">名称<input value={t.label} maxLength={80} onChange={e=>patch(i,{label:e.target.value})}/></label>
          <button title="删除档位" disabled={c.tiers.length===1} onClick={()=>edit({tiers:c.tiers.filter((_,j)=>i!==j)})}><Trash2/></button>
        </div>
        <div className="row"><input aria-label="分区颜色" type="color" value={t.color} onChange={e=>patch(i,{color:e.target.value})}/>
          <Fx value={t.effect} edit={effect=>patch(i,{effect})}/></div>
        <Music id={t.music} edit={music=>patch(i,{music})} notify={notify}/>
      </div>)}</>}
  </>
}
function MapEditor({c,s,i,change,patch,notify}){
  const ref=useRef()
  const [polygon,mode]=useState(false)
  const segment=s.segments[i], points=segment.polygon||[]
  useEffect(()=>{
    let active=true
    prepare(c,s).then(()=>{if(active)drawMap(ref.current.getContext('2d'),c,s,i)}).catch(e=>notify(e.message))
    return ()=>{active=false}
  },[c,s,i])
  function point(e){
    const rect=ref.current.getBoundingClientRect()
    const x=Math.round((e.clientX-rect.left)*1000/rect.width),y=Math.round((e.clientY-rect.top)*1000/rect.height)
    if(polygon) patch({polygon:[...points,[x,y]],shapes:[]})
    else patch({x,y})
  }
  return <div className="geo">
    <div className="row"><select aria-label="底图" value={s.geo} onChange={e=>change({geo:e.target.value,background:undefined})}>
      <option value="1921">新英格兰</option><option value="1925">世界地图</option><option value="custom">自绘地图</option>
    </select><FileButton accept="image/png,image/jpeg,image/webp" notify={notify} read={async file=>change({background:await fileData(file,'image'),geo:'custom'})}>底图</FileButton></div>
    <canvas aria-label="点击设置地图坐标" ref={ref} width="900" height="900" onClick={point}/>
    <div className="row">
      <button className={!polygon?'active':''} onClick={()=>mode(false)}><MapPin/>定位</button>
      <button className={polygon?'active':''} onClick={()=>mode(true)}><Pentagon/>描边 {points.length}</button>
      <button disabled={!points.length} onClick={()=>patch({polygon:points.slice(0,-1)})} title="撤销描点"><Undo2/></button>
      <button title="清空分区" onClick={()=>patch({polygon:[],shapes:[]})}><Trash2/></button>
    </div>
    <p>{polygon?'依次点击边界，满三点自动闭合。':'点击地图移动本段地标。'}　{segment.x} / {segment.y}</p>
  </div>
}
function AuctionFields({s,change}){
  const auction=s.introAuction
  const update=patch=>change({introAuction:{...auction,...patch}})
  return <div className="sticker-field">
    <label className="cue-toggle"><input type="checkbox" checked={!!auction} onChange={ev=>{
      if (!ev.target.checked) return change({introAuction:undefined})
      change({introAuction:{biddingBeats:8,holdBeats:4},introBeats:s.introBeats||14})
    }}/>集合竞价片头</label>
    {auction&&<>
      <div className="split">
        <label>撮合拍数<NumberBox min={.001} max={128} value={auction.biddingBeats} onChange={biddingBeats=>update({biddingBeats})}/></label>
        <label>开盘停留拍数<NumberBox min={.001} max={128} value={auction.holdBeats} onChange={holdBeats=>update({holdBeats})}/></label>
      </div>
      <label className="cue-toggle"><input type="checkbox" checked={auction.chartScale==='log'} onChange={ev=>update({chartScale:ev.target.checked?'log':undefined})}/>片头对数走势</label>
      <label>片头贴纸<select value={auction.sticker??''} onChange={ev=>update({sticker:ev.target.value||undefined})}>
        <option value="">无贴纸</option>
        {Object.entries(stickers).map(([id,name])=><option key={id} value={id}>小乌鸦 · {name}</option>)}
      </select></label>
      <label className="cue-toggle"><input type="checkbox" checked={!!auction.spectators} onChange={ev=>update({spectators:ev.target.checked})}/>小乌鸦围观</label>
      <small>{!s.introBeats?'片头已关闭，请增加片头拍数。':s.introBeats<=auction.biddingBeats+auction.holdBeats?
        '当前片头没有标题时间，超出总拍数的部分从开头截去。':'从第一根 K 线倒推，调整撮合和停留拍数不改变片头总长。'}</small>
    </>}
  </div>
}

function TickerFields({s,i,patch}){
  const segment=s.segments[i],cue=segment.ticker||{}
  function update(key,value) {
    const ticker={...cue}
    if(value) ticker[key]=value
    else delete ticker[key]
    patch({ticker:Object.keys(ticker).length?ticker:undefined})
  }
  function field(key,title,limit,placeholder=''){
    return <label>{title}<input maxLength={limit} placeholder={placeholder} value={cue[key]??''}
      onChange={ev=>update(key,ev.target.value)} /></label>
  }
  return <details>
    <summary>位格、状态与关键词{segment.ticker?' · 已设置':''}</summary>
    <div className="fields">
      <small>启用时第 1 段需填位格与状态，后续段落留空即沿用。徽章最多保留四枚。</small>
      <div className="split">
        {field('rank','位格',5,i?'沿用':'如 天使之王')}
        {field('status','状态',7,i?'沿用':'如 时天使')}
      </div>
      <div className="split">
        {field('badge','徽章（单字或两位数字）',2)}
        {field('keyword','关键词',10)}
      </div>
      {field('sub','关键词副标题',64,'选填，仅当前段显示')}
      <label className="cue-toggle"><input type="checkbox" checked={!!cue.reset} onChange={ev=>update('reset',ev.target.checked)}/>先清空此前徽章</label>
      {segment.ticker&&<button onClick={()=>patch({ticker:undefined})}>清除本段状态与关键词</button>}
    </div>
    {cue.sub&&!cue.keyword&&<small className="cue-warning">请补上关键词或清空副标题。</small>}
    {cue.keyword&&segment.sticker&&<small className="cue-warning">关键词与表情贴纸需错开，请移除其中一项。</small>}
  </details>
}

function StickerField({segment,patch,notify}) {
  const alive=useRef(false)
  useEffect(()=>{alive.current=true;return ()=>{alive.current=false}},[])
  const s=segment.sticker
  const settings={motion:s?.motion??'pop',beats:s?.beats??2,caption:s?.caption??''}
  const update=delta=>patch({sticker:{...s,...delta}})
  async function upload(file) {
    if (!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>6*1024*1024)
      throw Error('请选择 6 MB 以内的 PNG、JPG 或 WebP 图片')
    const image=await createImageBitmap(file)
    try {
      const k=Math.min(1,512/Math.max(image.width,image.height))
      const canvas=document.createElement('canvas')
      canvas.width=Math.max(1,Math.round(image.width*k))
      canvas.height=Math.max(1,Math.round(image.height*k))
      canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height)
      if (alive.current) patch({sticker:{...settings,id:'image',src:canvas.toDataURL('image/png')}})
    } finally { image.close() }
  }
  return <div className="sticker-field">
    <div className="row">
      <label className="grow">表情贴纸
        <select value={s?.id??''} onChange={ev=>{
          const id=ev.target.value
          patch({sticker:id?{...settings,id}:undefined})
        }}>
          <option value="">无贴纸</option>
          {s?.id==='image'&&<option value="image">自选图片</option>}
          {Object.entries(stickers).map(([id,name])=><option key={id} value={id}>小乌鸦 · {name}</option>)}
        </select>
      </label>
      <FileButton accept="image/png,image/jpeg,image/webp" read={upload} notify={notify}>选图</FileButton>
    </div>
    {s&&<>
      <div className="split">
        <label>贴纸动效<select value={s.motion} onChange={ev=>update({motion:ev.target.value})}>
          {Object.entries(motions).map(([id,name])=><option key={id} value={id}>{name}</option>)}
        </select></label>
        <label>贴纸拍数<NumberBox min={.125} max={128} value={s.beats} onChange={beats=>update({beats})}/></label>
      </div>
      <label>贴纸短句<input maxLength={12} value={s.caption??''} placeholder="可留空，最多 12 字" onChange={ev=>update({caption:ev.target.value})}/></label>
      <small>从本段第一拍出现，最多持续 {segment.beats} 拍。</small>
    </>}
  </div>
}

export function Segment({c,s,i,change,patch,notify,move,insert,remove}) {
  const e=s.segments[i],map=c.format==='map', prev=s.segments[i-1]?.value??s.opening
  return <fieldset disabled={!!s.lock} className="fields">
    <label>脚本名称<input value={s.name} maxLength={160} onChange={e=>change({name:e.target.value})}/></label>
    {!map&&<label>脚本分类<select value={categoryOf(s)} onChange={ev=>change({category:ev.target.value})}>
      {[...new Set([...categories,...(c.scripts??[s]).map(categoryOf)])].map(x=><option key={x}>{x}</option>)}
    </select></label>}
    {!map&&<label>起始开盘值<NumberBox min={0} value={s.opening} onChange={opening=>change({opening})}/></label>}
    <details>
      <summary>片头与片尾</summary>
      {['intro','outro'].map((key,j)=><div className="fields" key={key}>
        <label>{j?'片尾':'片头'}拍数 · 0 关闭<NumberBox min={0} max={128} value={s[key+'Beats']||0} onChange={n=>change({[key+'Beats']:n})}/></label>
        {!map&&!j&&<AuctionFields s={s} change={change}/>}
        {!map&&!j&&<LiveFields opening {...{s,c,i,change,patch,notify}}/>}
        <label>{j?'片尾':'片头'}文案<textarea rows="3" value={s[key+'Text']||''} maxLength={4000} onChange={e=>change({[key+'Text']:e.target.value})}/></label>
      </div>)}
    </details>
    <div className="row tools"><strong>第 {i+1} 段</strong><span className="grow"/>
      <button disabled={!i} title="上移" onClick={()=>move(i,i-1)}><ArrowUp/></button>
      <button disabled={i+1===s.segments.length} title="下移" onClick={()=>move(i,i+1)}><ArrowDown/></button>
      <button title="复制段落" onClick={()=>insert({...e})}><Copy/></button>
      <button title="删除段落" disabled={s.segments.length===1} onClick={remove}><Trash2/></button>
    </div>
    <label>{map?'地区':'事件'}标题<input value={e.title} maxLength={200} onChange={ev=>patch({title:ev.target.value})}/></label>
    <div className="split">
      <label>{map?'分值':'收盘值'}<NumberBox value={e.value} onChange={value=>patch({value})}/></label>
      <label>持续拍数<NumberBox min={.125} max={128} value={e.beats} onChange={beats=>patch({beats})}/></label>
    </div>
    <div className="split">
      {map?<label>匹配档位<strong>{tier(c,e.value).icon} {tier(c,e.value).label}</strong></label>:
      <label>涨跌幅 %<NumberBox disabled={!prev} value={prev?Number(((e.value/prev-1)*100).toFixed(4)):0} onChange={n=>patch({value:+(prev*(1+n/100)).toFixed(6)})}/></label>}
      <label>入场特效<Fx map={map} value={e.effect} edit={effect=>patch({effect})}/></label>
    </div>
    {!map&&<TickerFields s={s} i={i} patch={patch}/>}
    {!map&&s.segments.some(item=>item.ticker)&&(!s.segments[0].ticker?.rank?.trim()||!s.segments[0].ticker?.status?.trim())&&
      <small className="cue-warning">请在第 1 段补齐位格与状态，或清除所有段落的状态设置。</small>}
    {!map&&<LiveFields {...{s,c,i,change,patch,notify}}/>}
    <FxPanel {...{s,i,change,notify}}/>
    {!map&&<StickerField segment={e} patch={patch} notify={notify}/>}
    <label>故事正文<textarea rows={map?6:4} maxLength={8000} value={e.text} onChange={ev=>patch({text:ev.target.value})}/></label>
    <label>原文出处与备注<textarea rows="3" maxLength={4000} value={e.source} onChange={ev=>patch({source:ev.target.value})}/></label>
    {map&&<MapEditor {...{c,s,i,change,patch,notify}}/>}
  </fieldset>
}
