import { useEffect, useState } from "react";
import "./audit-chart.css";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Call = { at:string; provider:string; model:string; result:string };
type Row = { id:number; session:string; label:string; action:string; at:string; ip:string|null;
  kind:string; account:string|null; status:number|null; legacy:number; operations:number; calls:Call[] };
type Metric = "operations" | "calls" | "stories";
type Day = {day:string} & Record<Metric,number>;
type Daily = {days:Day[];snapshot:number;today:string;earliest:string|null};
const metrics: Record<Metric,string> = {operations:"操作次数",calls:"模型调用",stories:"文游活跃局数"};

type Page = { snapshot:number; page:number; pages:number; count:number; rows:Row[] };

const clock = new Intl.DateTimeFormat("sv-SE", { timeZone:"Asia/Shanghai", year:"numeric",month:"2-digit",day:"2-digit",
  hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23" });

function timestamp(value:string) {
  const date=new Date(value);
  return clock.format(date)+"."+String(date.getUTCMilliseconds()).padStart(3,"0");
}
function actor(row:Row) { return row.account || (row.legacy ? "未记录账号" : "未认证"); }

function shiftDay(day:string, offset:number) {
  return new Date(Date.parse(day+"T00:00:00Z")+offset*86400000).toISOString().slice(0,10);
}

function showLatestBars(chart:HTMLDivElement | null) {
  if (chart) chart.scrollLeft=chart.scrollWidth;
}

export default function AuditLog() {
  const [end,setEnd]=useState("");
  const [daily,setDaily]=useState<Daily|null>(null);
  const [metric,setMetric]=useState<Metric>("operations");
  const [selected,setSelected]=useState("");
  const [refresh,setRefresh]=useState(0);
  const [error,setError]=useState("");
  useEffect(()=>{
    const ctrl=new AbortController();
    setDaily(null);setError("");
    void (async()=>{
      try {
        const query=new URLSearchParams({view:"daily"});
        if(end) query.set("end",end);
        const res=await fetch("/site-api/api/admin/audit?"+query,{cache:"no-store",signal:ctrl.signal});
        if(!res.ok) throw Error(res.status===403 ? "仅管理员可以查看。" : "每日统计读取失败。");
        const value:Daily=await res.json();
        if(!ctrl.signal.aborted) setDaily(value);
      } catch(e) {if(!ctrl.signal.aborted) setError(e instanceof Error ? e.message : "读取失败");}
    })();
    return ()=>ctrl.abort();
  },[end,refresh]);
  const days=daily?.days ?? [];
  const last=days[days.length-1]?.day ?? "";
  const peak=Math.max(1,...days.map(d=>d[metric]));
  return <Card id="logs" className="rounded-lg">
    <CardHeader><CardTitle>{selected ? selected+" 日志明细" : "每日日志"}</CardTitle></CardHeader>
    <CardContent className="space-y-4">
      {selected && daily ? <>
        <Button variant="outline" onClick={()=>setSelected("")}>← 返回每日图表</Button>
        <DayDetails key={selected+metric} day={selected} metric={metric} snapshot={daily.snapshot}/>
      </> : <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div role="group" aria-label="统计指标" className="flex flex-wrap gap-1">
            {(Object.keys(metrics) as Metric[]).map(key=><Button key={key} size="sm" variant={metric===key ? "default":"outline"}
              aria-pressed={metric===key} onClick={()=>setMetric(key)}>{metrics[key]}</Button>)}
          </div>
          <Button variant="ghost" onClick={()=>setRefresh(n=>n+1)}>刷新统计</Button>
        </div>
        {error ? <p role="alert">{error}</p> : !daily ? <p role="status">正在读取每日统计…</p> : <>
          <p className="text-sm text-muted-foreground">{days[0].day} 至 {last} · 北京时间</p>
          <div className="audit-bars" ref={showLatestBars} role="group" aria-label={metrics[metric]+"每日柱状图"}>
            {days.map(d=><button key={d.day} type="button" disabled={!d[metric]}
              aria-label={d.day+" "+metrics[metric]+" "+d[metric]+"，查看明细"}
              onClick={()=>setSelected(d.day)}>
              <span className="audit-plot"><span className="audit-column" style={{height:(d[metric]/peak*100)+"%"}}>
                <b>{d[metric].toLocaleString("zh-CN")}</b>
              </span></span>
              <span className="audit-day">{d.day.slice(5).replace("-","/")}</span>
            </button>)}
          </div>
          <p className="text-sm text-muted-foreground">{metric==="stories" ? "同一局每天计一次，点击柱子查看当天活跃的剧本会话。" :
            metric==="calls" ? "调用归入发起该操作的日期，点击柱子查看触发调用的操作。" : "点击柱子查看当天操作，文游按局合并。"} </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" disabled={!daily.earliest || days[0].day<=daily.earliest} onClick={()=>setEnd(shiftDay(last,-days.length))}>前 {days.length} 天</Button>
            <Button variant="outline" disabled={last>=daily.today} onClick={()=>setEnd(shiftDay(last,days.length)>daily.today ? "" : shiftDay(last,days.length))}>后 {days.length} 天</Button>
            <label className="text-sm">截至　<input type="date" value={last} max={daily.today} min={daily.earliest ?? undefined}
              onChange={e=>{if(e.target.value && e.target.validity.valid) setEnd(e.target.value)}}/></label>
          </div>
        </>}
      </>}
    </CardContent>
  </Card>;
}

function DayDetails({day,metric,snapshot}:{day:string;metric:Metric;snapshot:number}) {
  const [kind,setKind]=useState("all");
  const [listPage,setListPage]=useState(1);
  const [session,setSession]=useState<Row|null>(null);
  const [detailPage,setDetailPage]=useState(1);
  const [wholeRun,setWholeRun]=useState(false);
  const [refresh,setRefresh]=useState(0);
  const [data,setData]=useState<Page|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  const page=session ? detailPage : listPage;
  useEffect(()=>{
    const ctrl=new AbortController();
    const query=new URLSearchParams({kind,page:String(page),day,metric});
    if(snapshot!==undefined) query.set("snapshot",String(snapshot));
    if(session) {
      query.set("session",session.session);
      if(wholeRun) {query.delete("day");query.delete("metric");}
    }
    setLoading(true);setError("");
    void (async()=>{
      try {
        const res=await fetch("/site-api/api/admin/audit?"+query,{cache:"no-store",signal:ctrl.signal});
        if(!res.ok) throw Error(res.status===403 ? "仅管理员可以查看。" : res.status===401 ? "请重新登录。" : "日志读取失败。");
        const payload:Page=await res.json();
        if(!ctrl.signal.aborted) setData(payload);
      } catch(e) {if(!ctrl.signal.aborted) {setData(null);setError(e instanceof Error ? e.message : "日志读取失败。");}}
      finally {if(!ctrl.signal.aborted) setLoading(false);}
    })();
    return ()=>ctrl.abort();
  },[kind,page,session,snapshot,refresh,day,metric,wholeRun]);
  function reset(filter:string) {
    setKind(filter);setSession(null);setListPage(1);setDetailPage(1);setRefresh(v=>v+1);
  }
  function move(n:number) {
    if(session) setDetailPage(n); else setListPage(n);
  }
  return <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {session ? <Button variant="outline" onClick={()=>{setSession(null);setWholeRun(false)}}>← 返回日志列表</Button> :
          metric==="operations" ? <label>记录范围　<select value={kind} onChange={e=>reset(e.target.value)} className="rounded-md border p-1">
            <option value="all">全部记录</option><option value="ai">AI 操作与登录</option></select></label> : <strong>{metrics[metric]}</strong>}
        {session?.kind==="story" && session.label!=="文游" && <Button variant="outline" onClick={()=>{setWholeRun(!wholeRun);setDetailPage(1)}}>
          {wholeRun ? "只看当日" : "查看整局"}
        </Button>}
        {error && <Button variant="outline" onClick={()=>setRefresh(n=>n+1)}>重试</Button>}
      </div>
      {session && <p className="break-all font-medium">{session.label} · {actor(session)} · {wholeRun ? "整局操作" : "当日操作"}</p>}
      {error ? <p role="alert">{error}</p> : loading || !data ? <p role="status">正在读取日志…</p> : <>
        <p className="text-sm text-muted-foreground">{session ? '共 '+data.count+' 条操作' : '共 '+data.count+' 组记录，同一局文游合并展示'} · 北京时间</p>
        {data.rows.map(row=><div className="space-y-1 break-words rounded-md border px-3 py-2 text-sm" key={row.id}>
          <div className="flex flex-wrap items-baseline justify-between gap-1">
            <strong>{session ? row.action : row.label}</strong>
            <time className="font-mono" dateTime={row.at}>{timestamp(row.at)}</time>
          </div>
          <p>账号 {actor(row)}　IP <span className="font-mono">{row.ip || "未记录"}</span>　{row.status===null ? "未收到完成状态" : "HTTP "+row.status}</p>
          {row.legacy ? <p className="text-muted-foreground">历史事件 · 时间来自客户端上报</p> : null}
          {!session && <button className="underline" onClick={()=>{setDetailPage(1);setSession(row);}}>
            {row.action} · 查看 {row.operations} 条操作
          </button>}
          {session && row.calls.map((call,i)=><p key={i} className="border-l-2 pl-2 text-muted-foreground">
            {timestamp(call.at)} · {call.provider} / {call.model} · {call.result}
          </p>)}
        </div>)}
        {!data.count && <p>暂无记录</p>}
        <nav aria-label="日志翻页" className="flex flex-wrap items-center gap-3">
          <Button variant="outline" disabled={data.page<=1} onClick={()=>move(data.page-1)}>上一页</Button>
          <span>第 {data.page} / {data.pages} 页</span>
          <Button variant="outline" disabled={data.page>=data.pages} onClick={()=>move(data.page+1)}>下一页</Button>
        </nav>
      </>}
  </section>;
}
