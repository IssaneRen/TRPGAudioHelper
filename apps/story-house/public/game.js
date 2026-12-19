import {artwork} from './covers.js';
import {el,link} from './journal.js';
import {button,icon,toolbar} from './controls.js';
import {readTurn} from './stream.js';
import {sound} from './sound.js';
import {openStory} from './stage.js';

const stage=document.querySelector('#stage');
const endpoint='/site-api/api/story';
let owner, data, version=0, pending=false, reader, filter='全部剧本';
const route=()=>location.hash.slice(1).split('/');

function clear(){
  document.querySelectorAll('dialog').forEach(panel=>panel.close());
  reader?.dispose();
  reader=null;
}
function gate(guest,message){
  clear();
  sound.scene('','');
  owner=data=null;
  toolbar();
  const panel=el('section',null,'gate');
  panel.append(el('h1','剧情 · 文游'),el('p',guest?'登录玩家账号，挑一本剧本开始。每次选择都会保存在你的账号里。':message));
  if(guest){
    const login=link('登录并返回剧本架','/account?next='+encodeURIComponent(location.pathname+location.hash));
    login.className='primary';
    panel.append(login);
  }else panel.append(button('重新加载',load,'primary'),link('返回剧本架','./'));
  stage.replaceChildren(panel);
}
async function api(body,onPreview,signal){
  const [story,run]=route(), query=new URLSearchParams();
  if(!body && story)query.set('story',story);
  if(!body && run)query.set('run',run);
  const account=owner;
  const res=await fetch(endpoint+(query.size?'?'+query:''),{
    method:body?'POST':'GET',cache:'no-store',signal,
    headers:body?{'Content-Type':'application/json','X-Story-Account':account,...(onPreview?{Accept:'application/x-ndjson'}:{})}:{},
    body:body && JSON.stringify(body)
  });
  if(onPreview && res.ok && res.headers.get('Content-Type')?.startsWith('application/x-ndjson')){
    const event=await readTurn(res,onPreview);
    if(event.owner!==account || event.game?.id!==body.story)throw Error('账号或剧本已改变，请刷新。');
    return {...event,games:data.games.map(item=>item.id===body.story?event.game:item)};
  }
  const result=await res.json().catch(()=>({error:'连接暂时中断，请刷新核对本回合进度。'}));
  if(!res.ok || !Array.isArray(result.games))throw Object.assign(Error(result.error || '读取失败，请重试。'),{status:res.status});
  return result;
}
function apply(result,settled=false){
  data=result;
  owner=data.owner;
  const game=data.games.find(item=>item.id===route()[0]);
  if(!game){shelf();return;}
  if(game.runId)history.replaceState(null,'','#'+game.id+'/'+game.runId);
  if(!settled || !reader){
    clear();
    reader=openStory(stage,play,load);
  }
  reader.render(game,data.providers,settled);
}
async function load(){
  const id=++version,hash=location.hash;
  try{
    const result=await api();
    if(id===version && location.hash===hash)apply(result);
  }catch(err){
    if(id===version && location.hash===hash)gate(err.status===401,err.message);
  }
}
let active;
async function play(game,provider,fields){
  if(pending || !reader)return;
  pending=true;
  const id=++version,hash=location.hash;
  const current=reader;
  active=new AbortController();
  try{
    const onPreview=current.begin(fields);
    const result=await api({story:game.id,runId:game.runId,revision:game.revision,provider,...fields},onPreview,active.signal);
    if(id!==version || location.hash!==hash)return;
    if(result.owner!==owner){leave();await load();return;}
    apply(result,true);
  }catch(err){
    if(id!==version || location.hash!==hash)return;
    if(err.status===401 || err.status===403){leave();await load();return;}
    current.failed(err,()=>play(game,current.author(),fields));
  }finally{
    if(id===version){pending=false;active=null;}
  }
}
async function recents(panel,account){
  try{
    const res=await fetch(endpoint+'/records',{cache:'no-store'});
    if(res.status===401 && panel.isConnected){gate(true);return;}
    if(!res.ok)throw Error();
    const {rows}=await res.json();
    if(!panel.isConnected || account!==owner)return;
    if(rows.some(row=>String(row.owner)!==account)){void load();return;}
    panel.replaceChildren();
    for(const row of rows.slice(0,3)){
      const item=link('','./#'+encodeURIComponent(row.story)+'/'+encodeURIComponent(row.runId));
      item.append(icon(row.ending?'book':'play'),el('span',row.title),el('small','第 '+row.number+' 局 · '+(row.ending?'已完结':row.rounds+' 回合')));
      panel.append(item);
    }
    panel.hidden=!rows.length;
  }catch{
    panel.replaceChildren(button('最近存档读取失败，点此重试',()=>recents(panel,account)));
  }
}
function shelf(){
  clear();
  sound.scene('','');
  toolbar();
  const home=el('div',null,'home');
  const ferry=data.games.find(item=>item.id==='ferry-clock');
  if(ferry){
    const hero=el('section',null,'feature');
    const caption=el('div');
    const tag=el('small',ferry.genre+'   /   '+ferry.role);
    tag.prepend(icon('clock'));
    const title=el('h1');
    const [first,second]=ferry.title.split('早走了');
    title.append(first);
    if(second)title.append(el('br'),'早走了',el('em',second));
    const open=link(!ferry.runCount?'进入剧本':ferry.ending?'回看结局':'继续调查','#'+ferry.id);
    open.className='primary';open.append(icon('next'));
    caption.append(tag,title,el('p',ferry.premise),open);
    hero.append(caption);
    home.append(hero);
  }
  const saves=el('aside',null,'recent');
  saves.setAttribute('aria-label','最近存档');
  const list=el('div',null,'shelf'),filters=el('nav'),heading=el('div',null,'library');
  filters.setAttribute('aria-label','按游玩状态筛选');
  heading.append(el('h2','剧本架'),filters);
  function select(){
    list.replaceChildren();
    for(const tab of filters.children)tab.setAttribute('aria-pressed',String(tab.textContent===filter));
    for(const [index,game] of data.games.entries()){
      if((filter==='已开局' && !game.runCount) || (filter==='未游玩' && game.runCount))continue;
      const book=link('','#'+game.id);
      book.className='book';
      book.style.setProperty('--tone',String((index*37+155)%360));
      const cover=game.id==='ferry-clock'?'./cg/ferry-clock/pier.webp':artwork(game.id)?.small;
      if(cover){
        const img=el('img');
        img.loading='lazy';img.decoding='async';img.alt='';img.src=cover;
        book.append(img);
      }
      const meta=el('small',game.genre);
      meta.prepend(el('b',String(index+1).padStart(2,'0')));
      const state=el('span',game.runCount?'第 '+game.number+' 局 · '+(game.ending?'已完结':game.turns.length+' 回合'):'翻开剧本');
      state.append(icon('next'));
      book.append(meta,el('strong',game.title),el('p',game.premise),state);
      list.append(book);
    }
    if(!list.childElementCount)list.append(el('p',filter==='已开局'?'还没有开始过游戏。':'你已经玩过全部剧本。'));
  }
  for(const name of ['全部剧本','已开局','未游玩'])filters.append(button(name,()=>{filter=name;select();}));
  select();
  home.append(saves,heading,list);
  stage.replaceChildren(home);
  void recents(saves,owner);
}
function leave(){
  ++version;
  active?.abort();active=null;
  pending=false;
  clear();
}
window.addEventListener('hashchange',()=>{
  leave();window.scrollTo(0,0);
  stage.replaceChildren(el('p','正在翻开剧本……','loading'));
  void load();
});
window.addEventListener('pagehide',leave);
window.addEventListener('pageshow',e=>{if(e.persisted)void load();});
window.addEventListener('focus',async()=>{
  if(pending || !owner)return;
  const id=version;
  try{
    const result=await api();
    if(id===version && result.owner!==owner)apply(result);
  }catch{if(id===version)void load();}
});
window.addEventListener('storage',event=>{
  if(!event.key || event.key==='ai-session-token'){leave();stage.replaceChildren();void load();}
});
void load();
