import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Call = { at:string; provider:string; model:string; result:string };
type Row = { id:number; session:string; label:string; action:string; at:string; ip:string|null;
  kind:string; account:string|null; status:number|null; legacy:number; operations:number; calls:Call[] };
type Page = { snapshot:number; page:number; pages:number; count:number; rows:Row[] };

const clock = new Intl.DateTimeFormat("sv-SE", { timeZone:"Asia/Shanghai", year:"numeric",month:"2-digit",day:"2-digit",
  hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23" });

function timestamp(value:string) {
  const date=new Date(value);
  return clock.format(date)+"."+String(date.getUTCMilliseconds()).padStart(3,"0");
}
function actor(row:Row) { return row.account || (row.legacy ? "未记录账号" : "未认证"); }

export default function AuditLog() {
  const [kind,setKind]=useState("all");
  const [listPage,setListPage]=useState(1);
  const [session,setSession]=useState<Row|null>(null);
  const [detailPage,setDetailPage]=useState(1);
  const [snapshot,setSnapshot]=useState<number>();
  const [refresh,setRefresh]=useState(0);
  const [data,setData]=useState<Page|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  const page=session ? detailPage : listPage;
  useEffect(()=>{
    const ctrl=new AbortController();
    const query=new URLSearchParams({kind,page:String(page)});
    if(snapshot!==undefined) query.set("snapshot",String(snapshot));
    if(session) query.set("session",session.session);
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
  },[kind,page,session,snapshot,refresh]);
  function reset(filter:string) {
    setKind(filter);setSnapshot(undefined);setSession(null);setListPage(1);setDetailPage(1);setRefresh(v=>v+1);
  }
  function move(n:number) {
    if(data) setSnapshot(data.snapshot);
    if(session) setDetailPage(n); else setListPage(n);
  }
  return <Card id="logs" className="rounded-lg">
    <CardHeader><CardTitle>日志管理</CardTitle></CardHeader>
    <CardContent className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {session ? <Button variant="outline" onClick={()=>setSession(null)}>← 返回日志列表</Button> :
          <label>记录范围　<select value={kind} onChange={e=>reset(e.target.value)} className="rounded-md border p-1">
            <option value="all">全部记录</option><option value="ai">AI 操作与登录</option></select></label>}
        <Button variant="outline" onClick={()=>reset(kind)}>刷新最新记录</Button>
      </div>
      {session && <p className="break-all font-medium">{session.label} · {actor(session)} · 会话 {session.session}</p>}
      {error ? <p role="alert">{error}</p> : loading || !data ? <p role="status">正在读取日志…</p> : <>
        <p className="text-sm text-muted-foreground">{session ? '共 '+data.count+' 条操作' : '共 '+data.count+' 组记录，同一局文游合并展示'} · 北京时间</p>
        {data.rows.map(row=><div className="space-y-1 break-words rounded-md border px-3 py-2 text-sm" key={row.id}>
          <div className="flex flex-wrap items-baseline justify-between gap-1">
            <strong>{session ? row.action : row.label}</strong>
            <time className="font-mono" dateTime={row.at}>{timestamp(row.at)}</time>
          </div>
          <p>账号 {actor(row)}　IP <span className="font-mono">{row.ip || "未记录"}</span>　{row.status===null ? "未收到完成状态" : "HTTP "+row.status}</p>
          {row.legacy ? <p className="text-muted-foreground">历史事件 · 时间来自客户端上报</p> : null}
          {!session && <button className="underline" onClick={()=>{setSnapshot(data.snapshot);setDetailPage(1);setSession(row);}}>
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
    </CardContent>
  </Card>;
}
