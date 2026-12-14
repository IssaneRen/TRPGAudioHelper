import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

type Rank = {key:string; pv:number; uv:number};
type VisitsData = {
  visitors:number; accounts:number; views:number; actions:number; partial:boolean;
  daily:{date:string; visitors:number; views:number; actions:number}[];
  pages:Rank[]; clicks:Rank[];
  recent:{time:string; user:string; event:string; page:string}[];
};
const pages:Record<string,string> = {
  "/":"主页", "/apps":"工具目录", "/create":"创作目录", "/account":"账号中心",
  "/portfolio":"作品集", "/trpg":"跑团主页", "/trpg/blog":"跑团故事与战报",
  "/trpg/tools/world-wiki":"世界 Wiki", "/trpg/tools/world-wiki/modules":"模组目录",
  "/trpg/tools/module-diary":"模组手记", "/trpg/tools/soundboard":"音效键盘",
  "/trpg/tools/battle":"模拟战斗", "/trpg/tools/module-clue":"模组线索", "/trpg/tools/ai-chat":"AI 对话",
  "/apps/xinzhi-reader":"阅读·书", "/apps/gallery":"美学·画", "/apps/music-listen":"音乐·听",
  "/apps/music-listen/studio":"四轨编曲", "/apps/video-studio":"视频·创作",
  "/apps/story-house":"剧情·文游", "/apps/story-house/records.html":"文游记录",
  "/apps/clocktower-quiz":"血染·多邻国", "/apps/writing-pen":"写作·笔",
  "/apps/writing-pen/desk":"设定共写桌", "/apps/reading-analysis":"阅读·分析",
};
const actions:Record<string,string> = {
  register:"点击注册", registered:"完成注册", cover:"打开封面作品", tools:"查看工具目录",
  studio:"查看创作目录", creation:"选择创作或作品", tool:"选择工具", chat:"提交对话", diary:"提交模组手记",
  art:"切换画作", turn:"选择文游行动", end:"点击提前结束", answer:"提交答题",
  read:"打开阅读", highlights:"查看批注", mark:"标记选段", vote:"点击评价",
  export:"点击导出", import:"点击导入", play:"点击播放", song:"切歌", wav:"点击导出音频",
  share:"点击分享", environment:"检查渲染环境", save:"点击本机保存", render:"点击开始渲染",
};
const pageName = (key:string) => pages[key.replace(/\/$/, "") || "/"] || "其他页面";
function actionName(key:string) {
  const code = key.replace(/^click_/,"");
  return Object.prototype.hasOwnProperty.call(actions,code) ? actions[code] : "其他操作";
}

function Ranking({title,items,label}:{title:string; items:Rank[]; label:(key:string)=>string}) {
  return <section>
    <h3 className="mb-2 font-medium">{title}</h3>
    {!items.length && <p className="text-muted-foreground">这段时间没有记录</p>}
    {items.map(row=><div className="relative flex justify-between gap-3 py-1.5 px-2" key={row.key}>
      <span className="absolute inset-y-1 left-0 bg-primary/10" style={{width:(row.pv/items[0].pv)*100+"%"}}/>
      <span>{label(row.key)}</span><span className="tabular-nums">{row.uv} 位 · {row.pv} 次</span>
    </div>)}
  </section>;
}

export default function Visits({refresh}:{refresh:unknown}) {
  const [days,setDays] = useState(7);
  const [data,setData] = useState<VisitsData>();
  const [error,setError] = useState(false);
  useEffect(()=>{
    const controller = new AbortController();
    setData(undefined);
    setError(false);
    fetch("/site-api/api/admin/audit?view=visits&days="+days, {signal:controller.signal,cache:"no-store"})
      .then(r=>{ if (!r.ok) throw Error(); return r.json(); })
      .then(result=>{ if (!controller.signal.aborted) setData(result); })
      .catch(()=>{ if (!controller.signal.aborted) setError(true); });
    return ()=>controller.abort();
  },[days,refresh]);
  return <section className="space-y-5 rounded-lg border bg-card p-4 text-sm md:p-6">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-xl font-semibold">访问与操作</h2>
      <div className="flex gap-1">{[1,7,30].map(d=><Button key={d} size="sm" aria-pressed={d===days}
        variant={d===days ? "default" : "outline"} onClick={()=>setDays(d)}>{d===1?"今日":"近 "+d+" 天"}</Button>)}</div>
    </div>
    {!data ? <p role="status">{error?"统计加载失败，请刷新重试。":"读取统计中…"}</p> : <>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {([["访客浏览器", data.visitors],["活跃账号",data.accounts],["页面浏览",data.views],["关键操作",data.actions]] as const).map(([name,value])=>
          <div key={name}><p className="text-muted-foreground">{name}</p><strong className="text-3xl tabular-nums">{value}</strong></div>)}
      </div>
      <p className="text-xs text-muted-foreground">北京时间，含今天，排除 KP。访客按浏览器标识去重，活跃账号按登录 ID 去重。关键操作仅统计指定按钮与表单，不代表任务成功。{data.partial && "所选时段可能仅有部分记录。"}</p>
      {days>1 && <div className="flex h-28 gap-1" aria-label="每日访客趋势">
        {data.daily.map(d=><div className="flex min-w-0 flex-1 flex-col justify-end text-center text-xs" key={d.date}
          title={d.date+"　"+d.visitors+" 位访客，"+d.views+" 次浏览，"+d.actions+" 次操作"}>
          <span className={days>7?"hidden md:block":""}>{d.visitors}</span>
          <div className="mx-auto w-3/4 rounded-t-sm bg-primary/70" style={{height:Math.max(1,72*d.visitors/Math.max(1,...data.daily.map(r=>r.visitors)))}}/>
          <span className={days>7?"hidden md:block":""}>{d.date.slice(days>7?8:5)}</span>
        </div>)}
      </div>}
      <div className="grid gap-6 md:grid-cols-2">
        <Ranking title="大家去了哪里" items={data.pages} label={pageName}/>
        <Ranking title="大家做了什么" items={data.clicks} label={actionName}/>
      </div>
      <details><summary className="cursor-pointer">最近访问与操作（最多 60 条）</summary>
        <div className="max-h-96 overflow-auto"><table className="w-full text-left whitespace-nowrap">
          <thead><tr>{["时间","账号","页面","行为"].map(v=><th className="py-2 pr-5" key={v}>{v}</th>)}</tr></thead>
          <tbody>{data.recent.map((e,i)=><tr key={i} className="border-t">
            <td className="py-2 pr-5">{new Date(e.time).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai"})}</td>
            <td className="pr-5">{e.user}</td><td className="pr-5">{pageName(e.page)}</td>
            <td>{e.event==="page_view"?"浏览":actionName(e.event)}</td>
          </tr>)}</tbody>
        </table></div>
      </details>
    </>}
  </section>;
}
