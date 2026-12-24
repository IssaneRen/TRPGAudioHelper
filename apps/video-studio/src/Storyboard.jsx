import React,{useEffect,useMemo,useRef,useState} from 'react'
import {ArrowLeft,ChevronLeft,ChevronRight,Download,FolderOpen,ImagePlus,Import,LockKeyhole,RefreshCw,Save,Search} from 'lucide-react'
import {endpoint,sendFile} from './library'
import {captionLinks,fileKey,imageExtensions,matchFiles,numberLabel,timecode,validImage,validateBoard} from './storyboard.js'
import './storyboard.css'

async function cloud(actor,id='',body){
  const r=await fetch(endpoint+'/storyboards'+(id?'/'+encodeURIComponent(id):''),{
    cache:'no-store',headers:{'x-video-account':actor.id,...(body?{'content-type':'application/json'}:{})},
    ...(body?{method:'POST',body:JSON.stringify(body)}:{})
  })
  if(r.status===401||r.status===403)throw Error('管理员登录已失效，请重新登录')
  if(r.status===413)throw Error('分镜稿不能超过 2 MB')
  const result=await r.json()
  if(!r.ok)throw Error(result.error||'无法读取分镜稿')
  return result
}

function Preview({file,shot,index}){
  const [view,set]=useState({})
  useEffect(()=>{
    if(!file)return
    let active=true,url
    Promise.resolve(file.getFile?file.getFile():file).then(blob=>{
      if(!active)return
      url=URL.createObjectURL(blob)
      set({file,url})
    }).catch(()=>{if(active)set({file,error:true})})
    return ()=>{active=false;if(url)URL.revokeObjectURL(url)}
  },[file])
  const current=view.file===file&&file
  return <div className="sb-frame">
    {current&&view.url?<img src={view.url} alt={shot.title} onError={()=>set({file,error:true})}/>:
      <div className="sb-slate">
        <b>{numberLabel(index)}</b>
        <span>{shot.title||'未命名镜头'}</span>
        <small>{current&&view.error?'图片读取失败，请刷新或换图':file?'正在读取…':file===null?'发现同名文件，请手动选图':shot.image||'未指定图片'}</small>
      </div>}
  </div>
}

function Field({label,value,change,rows,max=4000,hint,placeholder}){
  const props={value,maxLength:max,placeholder,onChange:e=>change(e.target.value)}
  return <label className="sb-field"><span>{label}{hint&&<small>{hint}</small>}</span>
    {rows?<textarea {...props} rows={rows}/>:<input {...props}/>}</label>
}

export default function Storyboard({actor}){
  const [list,setList]=useState([]),[doc,setDoc]=useState(),[base,setBase]=useState()
  const [index,select]=useState(0),[query,search]=useState(''),[missing,filter]=useState(false)
  const [busy,work]=useState('加载中…'),[error,fail]=useState('')
  const [files,setFiles]=useState(new Map()),[directory,setDirectory]=useState(null)
  const [scanning,scan]=useState(false)
  const folderInput=useRef(),photoInput=useRef(),jsonInput=useRef(),nav=useRef(),panel=useRef()
  const shots=doc?.shots||[],shot=shots[index],fps=doc?.fps
  const links=useMemo(()=>doc?captionLinks(doc):[],[doc?.shots,doc?.captions])
  const dirty=!!doc&&JSON.stringify(doc)!==JSON.stringify(base?.document)
  const revision=base?.revision||0
  const discard=()=>!dirty||confirm('当前分镜尚未保存，放弃本次修改？')
  function reset(data,remote){
    setDoc(data)
    setBase(remote)
    select(0);search('');filter(false)
    if(data.id!==doc?.id){setFiles(new Map());setDirectory(null)}
  }
  async function open(id){
    if(!discard())return
    work('加载中…');fail('')
    try{
      const items=await cloud(actor)
      setList(items)
      const key=id||items[0]?.id
      if(!key)return
      if(!items.some(row=>row.id===key))throw Error('找不到指定的分镜稿，请从目录选择')
      const data=await cloud(actor,key)
      reset(validateBoard(data.document),data)
    }catch(e){fail(e.message)}finally{work('')}
  }
  useEffect(()=>{open(new URLSearchParams(location.search).get('storyboard'))},[])
  async function save(){
    if(!dirty||busy)return
    work('保存中…');fail('')
    try{
      const meta=await cloud(actor,'',{document:validateBoard(doc),revision})
      setBase({...meta,document:doc})
      setList(old=>[meta,...old.filter(x=>x.id!==doc.id)])
    }catch(e){fail(e.message)}finally{work('')}
  }
  function download(){
    try{sendFile(validateBoard(doc));fail('')}catch(e){fail(e.message)}
  }
  async function importFile(file){
    if(!file||!discard())return
    work('导入中…');fail('')
    try{
      if(file.size>2*1024*1024)throw Error('请选择 2 MB 以内的分镜 JSON')
      const data=validateBoard(JSON.parse(await file.text()))
      if(data.id!==doc?.id&&list.some(x=>x.id===data.id))throw Error('请先切换到云端同一份稿件，再导入修改')
      reset(data,data.id===doc?.id?base:undefined)
    }catch(e){fail(e instanceof SyntaxError?'无法解析该 JSON':e.message)}finally{work('')}
  }
  useEffect(()=>{
    if(!dirty)return
    const guard=e=>{e.preventDefault();e.returnValue=''}
    window.addEventListener('beforeunload',guard)
    return ()=>window.removeEventListener('beforeunload',guard)
  },[dirty])
  useEffect(()=>{
    function key(e){
      if(e.isComposing)return
      if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='s'){e.preventDefault();save();return}
      if(!doc||e.altKey||e.ctrlKey||e.metaKey||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return
      if(e.key==='ArrowLeft'&&index>0)select(index-1)
      if(e.key==='ArrowRight'&&index+1<shots.length)select(index+1)
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  })
  useEffect(()=>{
    const current=nav.current?.querySelector('[aria-current=true]')
    if(current)current.scrollIntoView({block:'nearest',inline:'nearest'})
    if(panel.current)panel.current.scrollTop=0
  },[index])
  const update=(key,i,patch)=>setDoc(old=>({...old,[key]:old[key].map((v,n)=>n===i?{...v,...patch}:v)}))
  const field=(key,label,rows,max)=><Field {...{label,rows,max}} value={shot[key]} change={v=>update('shots',index,{[key]:v})}/>
  async function folder(refresh=false){
    if(!window.showDirectoryPicker)return folderInput.current.click()
    scan(true);fail('')
    try{
      const handle=refresh?directory:await window.showDirectoryPicker({mode:'read'})
      const entries=[]
      for await(const item of handle.values())if(item.kind==='file')entries.push(item)
      setFiles(matchFiles(entries))
      setDirectory(handle)
    }catch(e){if(e.name!=='AbortError')fail('读取目录失败，请重新选择图片所在的文件夹')}
    finally{scan(false)}
  }
  function bind(file){
    if(!file)return
    if(!validImage(file.name))return fail('请选择 JPG、PNG、WebP、GIF 或 AVIF 图片')
    setFiles(old=>new Map(old).set(fileKey(file.name),file));fail('')
    if(file.name!==shot.image)update('shots',index,{image:file.name})
  }
  const picture=s=>files.get(fileKey(s.image))
  const matched=shots.filter(picture).length
  const keyword=query.trim().toLowerCase()
  const visible=shots.map((s,i)=>i).filter(i=>{
    const s=shots[i]
    return (!missing||!picture(s))&&(!keyword||[numberLabel(i),s.title,s.image,s.kind,s.role,s.visual,s.notes,s.edit,
      ...links[i].flatMap(({index:n})=>[doc.captions[n].text,doc.captions[n].summary])].join(' ').toLowerCase().includes(keyword))
  })
  const timing=item=>timecode(item.start,fps)+' – '+timecode(item.end,fps)
  const disabled=!!busy||scanning
  return <main className="sb">
    <header>
      <a href="./"><ArrowLeft/>工作室</a>
      <h1>分镜编辑</h1><span className="sb-lock"><LockKeyhole/>仅管理员</span>
      <span className="grow"/>
      <small role="status">{busy||(dirty?'未保存':doc?'已保存 · v'+revision:'')}</small>
      <input hidden ref={jsonInput} type="file" accept=".json" onChange={e=>{importFile(e.target.files[0]);e.target.value=''}}/>
      <button disabled={disabled} onClick={()=>jsonInput.current.click()}><Import/>导入 JSON</button>
      <button disabled={!doc||!!busy} onClick={download}><Download/>导出 JSON</button>
      <button className="primary" title="⌘ / Ctrl + S" disabled={!dirty||!!busy} onClick={save}><Save/>保存分镜</button>
    </header>
    {error&&<div role="alert" className="sb-error">{error}<button onClick={()=>fail('')}>关闭</button></div>}
    <div className="sb-grid">
      <aside className="sb-index">
        <div className="sb-library">
          <div className="row">
            <select aria-label="云端分镜稿" disabled={disabled} value={doc?.id||''} onChange={e=>open(e.target.value)}>
              {!doc&&<option value="">选择云端稿件</option>}
              {doc&&!revision&&<option value={doc.id}>{doc.name} · 新稿</option>}
              {list.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
            <button title="重新载入云端稿件" aria-label="重新载入云端稿件" disabled={disabled} onClick={()=>open(revision?doc.id:'')}><RefreshCw/></button>
          </div>
          {doc&&<>
            <div className="row"><strong>镜头 {shots.length}</strong><span className="grow"/><small>{timecode(shots.at(-1).end,fps)} · {fps} fps</small></div>
            <div className="sb-search"><Search/><input aria-label="搜索镜头" type="search" placeholder="搜镜号、文字、文件名" value={query} onChange={e=>search(e.target.value)}/></div>
          </>}
        </div>
        {doc&&<div className="sb-shots" ref={nav}>
          {visible.map(i=><button key={i} aria-current={i===index} onClick={()=>select(i)}>
            <b>{numberLabel(i)}</b><span>{shots[i].title||'未命名'}<small>{timecode(shots[i].start,fps)}　{shots[i].kind}</small></span>
            <i title={picture(shots[i])?'已匹配':'未匹配'} className={picture(shots[i])?'linked':''}/>
          </button>)}
          {!visible.length&&<button onClick={()=>{search('');filter(false)}}>无匹配镜头 · 重置筛选</button>}
        </div>}
      </aside>
      {!doc?<div className="sb-empty">{busy||'选择云端分镜稿，或导入分镜 JSON 开始编辑。'}</div>:<>
        <section className="sb-focus">
          <div className="row sb-transport">
            <button aria-label="上一镜" disabled={!index} onClick={()=>select(index-1)}><ChevronLeft/></button>
            <strong>{numberLabel(index)}</strong><small>/ {shots.length}</small>
            <button aria-label="下一镜" disabled={index+1===shots.length} onClick={()=>select(index+1)}><ChevronRight/></button>
            <span className="grow"/><small>{timing(shot)}</small>
          </div>
          <Preview file={picture(shot)} shot={shot} index={index}/>
          <div className="sb-track" aria-label="分镜时间线">
            {shots.map((s,i)=><button key={i} style={{flex:s.end-s.start}} title={numberLabel(i)+' · '+s.title} aria-label={'跳至第 '+(i+1)+' 镜'} aria-current={i===index} onClick={()=>select(i)}/>)}
          </div>
          <div className="row sb-stats"><span>第 {shot.start} – {shot.end-1} 帧</span><span className="grow"/><span>{shot.end-shot.start} 帧 · {((shot.end-shot.start)/fps).toFixed(3)} 秒</span></div>
          <input type="file" hidden multiple webkitdirectory="" ref={folderInput} onChange={e=>{
            if(e.target.files.length){setDirectory(null);setFiles(matchFiles(e.target.files));fail('')}
            e.target.value=''
          }}/>
          <input type="file" hidden ref={photoInput} accept={imageExtensions} onChange={e=>{bind(e.target.files[0]);e.target.value=''}}/>
          <div className="sb-files">
            <div className="row">
              {field('image','图片文件名',0,255)}
              <button title="选择本机图片并填入文件名" disabled={disabled} onClick={()=>photoInput.current.click()}><ImagePlus/>换图</button>
            </div>
            {shot.image&&!validImage(shot.image)&&<small role="alert">请只写文件名和扩展名，例如 shot_001.jpg</small>}
            <div className="row wrap">
              <button disabled={disabled} onClick={()=>folder()}><FolderOpen/>{scanning?'正在读取…':directory||files.size?'更换图片目录':'关联图片目录'}</button>
              {directory&&<button disabled={disabled} onClick={()=>folder(true)} title="重新匹配目录中的文件"><RefreshCw/>刷新图片</button>}
              <span className="grow"/>
              <button aria-pressed={missing} onClick={()=>filter(!missing)}>{missing?'显示全部':'未匹配 '+(shots.length-matched)}</button>
            </div>
            <small>已匹配 {matched} / {shots.length} 镜。只保存文件名，图片留在本机。重新打开页面后需再次选择目录。</small>
          </div>
          <div className="sb-cues">
            <h3>字幕与台词 <small>{links[index].length} 段</small></h3>
            {!links[index].length&&<p>这一镜没有对应的字幕段。</p>}
            {links[index].map(({index:n,first,last})=>{
              const cue=doc.captions[n]
              return <article key={n}>
                <div className="row wrap"><strong>S{numberLabel(n,2)}</strong><small>{timing(cue)}</small>
                  {first!==last&&<small>第 {first+1} – {last+1} 镜共用</small>}</div>
                <Field label="字幕概括" max={1000} value={cue.summary} change={v=>update('captions',n,{summary:v})}/>
                <Field label="台词" rows={2} placeholder="填写自己的台词或字幕" value={cue.text} change={v=>update('captions',n,{text:v})}/>
              </article>
            })}
          </div>
        </section>
        <aside className="sb-text" ref={panel}>
          <div className="row"><h3>镜头文字</h3><span className="grow"/><small>SHOT　{numberLabel(index)}</small></div>
          {field('title','镜头标题',0,160)}
          <div className="sb-pair">{field('kind','画面类型',0,80)}{field('role','叙事功能',0,160)}</div>
          {field('visual','画面描述',4)}
          {field('notes','解读',3)}
          {field('edit','剪辑参考',3)}
          <Field label="稿件名称" max={120} value={doc.name} change={name=>setDoc({...doc,name})}/>
        </aside>
      </>}
    </div>
  </main>
}
