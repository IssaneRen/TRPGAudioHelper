import {el,link,chapter} from './journal.js';
const stage=document.querySelector('#stage'), params=new URLSearchParams(location.search);
const all=params.get('scope')==='all', api='/site-api/api/story/';
function url(fields) {
  const q=new URLSearchParams(all ? {scope:'all'} : {});
  if(params.has('story'))q.set('story',params.get('story'));
  for(const [k,v] of Object.entries(fields)) q.set(k,v);
  return './records.html?'+q;
}
async function readRecords() {
  const response=await fetch(api+'records?'+params,{cache:'no-store'});
  if(response.status===401) throw Object.assign(Error('请先登录查看游玩记录。'),{login:true});
  if(response.status===403 && all) throw Object.assign(Error('需要管理员权限。'),{status:403});
  const data=await response.json();
  if(!response.ok) throw Object.assign(Error(data.error || '读取失败，请重试。'),{status:response.status});
  return data;
}
let generation=0;
async function load(){
  const version=++generation;
  stage.replaceChildren(el('p','正在读取……'));
  try {
    const detail=params.has('run') || params.has('revision');
    const data=await readRecords();
    if(version!==generation)return;
    const page=el('article',null,'reader'), index=Number(params.get('page')||1);
    page.append(el('h1',detail?data.title:data.storyTitle?data.storyTitle+' · 存档':all?'全部游玩记录':'我的存档'));
    if(detail){
      page.append(link('← 返回记录',url({page:index})),el('p',data.owner+' · 第 '+data.number+' 局 · '+(data.turns.at(-1)?.ending?'已完结':'进行中'),'meta'),el('p',data.opening,'prose'));
      data.turns.forEach((turn,i)=>page.append(chapter(turn,i,data.labels)));
      if(!all)page.append(link(data.turns.at(-1)?.ending ? '打开本局 · 重新生成回合' : '继续这一局','./#'+data.story+'/'+data.runId));
    }else{
      if(params.has('story') && !all)page.append(link('返回剧本','./#'+encodeURIComponent(params.get('story'))));
      if(!data.rows.length)page.append(el('p','暂无游玩记录。'),link('去剧本架','./'));
      for(const row of data.rows){
        const item=el('section',null,'entry'), state=row.ending?'已完结':row.rounds?'进行中':'待行动';
        item.append(link(row.title+' · 第 '+row.number+' 局',url({run:row.runId,page:data.page})),el('p',(all?row.owner+' · ':'')+row.rounds+' 回合 · '+state,'meta'));
        if(!all && !row.ending)item.append(link('继续这一局','./#'+row.story+'/'+row.runId));
        page.append(item);
      }
      const nav=el('nav',null,'story-actions');
      if(data.page>1)nav.append(link('上一页',url({page:data.page-1})));
      if(data.more)nav.append(link('下一页',url({page:data.page+1})));
      page.append(nav);
    }
    stage.replaceChildren(page);
  }catch(err){
    if(version!==generation)return;
    stage.replaceChildren(el('p',err.message),err.login?link('登录并返回','/account?next='+encodeURIComponent(location.pathname+location.search)):link('我的存档','./records.html'));
  }
}
window.addEventListener('pagehide',()=>{generation++;stage.replaceChildren();});
window.addEventListener('pageshow',load);
window.addEventListener('focus',load);
window.addEventListener('storage',event=>{
  if(!event.key || event.key==='ai-session-token'){void load();}
});
