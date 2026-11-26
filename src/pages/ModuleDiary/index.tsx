import { useEffect, useState, type CSSProperties } from "react";
import { Link, useSearchParams } from "react-router";
import { useSiteAccount } from "@/features/account/SiteAccount";
import type { WikiModule } from "@/types/wiki";
import { ink, poster } from "./poster";
import "./style.css";

interface Entry { owner:string; module:string; nickname:string; rating:number|null; review:string; updated:string }
interface Snapshot { version:number; exportedAt:string; modules:WikiModule[]; records:Entry[] }
async function api(method="GET", id="", payload?:object):Promise<Snapshot> {
  const res=await fetch("/site-api/api/module-diary?id="+encodeURIComponent(id),{
    method,cache:"no-store",headers:payload?{"Content-Type":"application/json"}:{},body:payload?JSON.stringify(payload):undefined
  });
  if(!res.ok)throw Error((await res.json().catch(()=>({}))).error || "读取失败，请重试");
  return res.json();
}
function download(blob:Blob, name:string) {
  const url=URL.createObjectURL(blob), link=document.createElement("a");
  link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function Score({rows}:{rows:Entry[]}) {
  const ratings=rows.flatMap(r=>r.rating===null?[]:[r.rating]);
  return <span>{ratings.length?"★ "+(ratings.reduce((a,b)=>a+b,0)/ratings.length).toFixed(1)+" / 5":"暂无评分"} · {rows.length} 人跑过</span>;
}
function Detail({module,rows,owner,nickname,update}:{module:WikiModule;rows:Entry[];owner:string;nickname:string;update:(data:Snapshot)=>void}) {
  const mine=rows.find(r=>r.owner===owner);
  const [stars,rate]=useState<number|null>(mine?.rating??null),[review,write]=useState(mine?.review??"");
  const [busy,setBusy]=useState(false),[message,say]=useState("");
  async function save(remove=false) {
    if(remove&&!confirm("移除自己的跑团记录和短评？"))return;
    setBusy(true);
    try{update(await api(remove?"DELETE":"PUT",module.id,{rating:stars,review}));if(remove){rate(null);write("")}say(remove?"记录已移除":"已记录跑过，登录账号可查看你的短评。")}
    catch(e){say((e as Error).message)}finally{setBusy(false)}
  }
  async function share() {
    setBusy(true);
    try{download(await poster(module,nickname,stars,review),"模组手记-"+module.displayName+".png");say("分享图已生成")}
    catch(e){say((e as Error).message)}finally{setBusy(false)}
  }
  return <><Link className="diary-back" to="/trpg/tools/module-diary">← 全部模组</Link>
    <div className="diary-detail"><div className="diary-jacket" style={{backgroundColor:ink(module.id)}}>
      {module.cover&&<img src={module.cover} alt="" onError={e=>e.currentTarget.hidden=true}/>}<span>{module.ruleSystem}</span><h2>{module.displayName}</h2><small>{module.collection||module.campaign||"跑团模组"}</small></div>
    <section><p>{[module.author,module.ruleSystem,module.playerCount&&module.playerCount+" 人",module.duration].filter(Boolean).join(" · ")}</p>
      <h1>{module.displayName}</h1><strong><Score rows={rows}/></strong><p>{module.summary}</p>
      <div className="diary-actions"><Link to={"/trpg/tools/world-wiki/modules/"+module.id}>Wiki 档案 ↗</Link>{module.sourceUrl&&<a href={module.sourceUrl} target="_blank" rel="noreferrer">模组出处 ↗</a>}</div>
      <form onSubmit={e=>{e.preventDefault();void save()}}><h3>我的跑团记录</h3><label>评分 <select value={stars??""} onChange={e=>rate(e.target.value?Number(e.target.value):null)}><option value="">暂不评分</option>{[1,2,3,4,5].map(n=><option key={n} value={n}>{"★".repeat(n)}　{n} 星</option>)}</select></label>
      <textarea aria-label="我的短评" placeholder="留下无剧透短评（选填）" value={review} maxLength={2000} onChange={e=>write(e.target.value)}/>
      <div className="diary-actions"><button className="diary-solid" disabled={busy}>{mine?"保存修改":"标记跑过"}</button><button type="button" disabled={busy} onClick={()=>void share()}>下载分享图</button>{mine&&<button type="button" disabled={busy} onClick={()=>void save(true)}>移除记录</button>}</div></form>
      <p role="status">{message}</p></section></div>
    <section className="diary-reviews"><h2>团友短评</h2>{rows.filter(r=>r.review).map(r=><article key={r.owner}><b>{r.nickname}</b>　{r.rating&&"★".repeat(r.rating)}<p>{r.review}</p><small>{new Date(r.updated).toLocaleDateString("zh-CN")}</small></article>)}{rows.every(r=>!r.review)&&<p>还没有短评。</p>}</section></>;
}
export default function ModuleDiary() {
  const account=useSiteAccount(),[params,setParams]=useSearchParams(),[data,setData]=useState<Snapshot>(),[error,setError]=useState(""),[search,setSearch]=useState(""),[mine,onlyMine]=useState(false);
  useEffect(()=>{let live=true;setData(undefined);setError("");api().then(x=>live&&setData(x)).catch(e=>live&&setError(e.message));return()=>{live=false}},[account?.id]);
  const id=params.get("id"),selected=data?.modules.find(m=>m.id===id);
  const list=data?.modules.filter(m=>(!mine||data.records.some(r=>r.module===m.id&&r.owner===account?.id))&&[m.displayName,m.ruleSystem,...(m.aliases||[])].join(" ").toLowerCase().includes(search.toLowerCase().trim()))||[];
  return <main className="diary">{error?<p role="alert">{error}</p>:!data||!account?<p>正在读取模组…</p>:selected?<Detail key={account.id+selected.id} module={selected} rows={data.records.filter(r=>r.module===selected.id)} owner={account.id} nickname={account.nickname} update={setData}/>:<>
  <header className="diary-intro"><div><h1>模组手记</h1><p>{data.modules.length} 部模组 · {data.records.filter(r=>r.owner===account.id).length} 部跑过</p></div><button onClick={async()=>{try{const latest=await api();download(new Blob([JSON.stringify(latest,null,2)],{type:"application/json"}),"模组与团友评价.json")}catch(e){setError((e as Error).message)}}}>导出备份 ↓</button></header>
  <div className="diary-filters"><button aria-pressed={!mine} onClick={()=>onlyMine(false)}>全部</button><button aria-pressed={mine} onClick={()=>onlyMine(true)}>我跑过的</button><input aria-label="搜索模组" placeholder="搜索模组、别名或规则" value={search} onChange={e=>setSearch(e.target.value)}/></div>
  <div className="diary-grid">{list.map(m=><button key={m.id} className="diary-item" onClick={()=>setParams({id:m.id})} style={{"--ink":ink(m.id)} as CSSProperties}>
   <div className="diary-mini">{m.cover&&<img loading="lazy" src={m.cover} alt="" onError={e=>e.currentTarget.hidden=true}/>}<small>{m.ruleSystem}</small><b>{m.displayName}</b></div>
   <div><h2>{m.displayName}</h2><p><Score rows={data.records.filter(r=>r.module===m.id)}/></p></div></button>)}</div>{!list.length&&<p>没有匹配的模组。</p>}</>}</main>;
}
