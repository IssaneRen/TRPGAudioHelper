import {el,link,chapter,meters} from "./journal.js";
import {thinkingPage} from './writing.js';
import {readTurn} from "./stream.js";
const stage = document.querySelector('#stage');
const endpoint = '/site-api/api/story';
let games = [], providers = [], owner, pending = false;
function showWriting(title) {
  const panel=el('aside',null,'writing-status');
  const paper=el('span',null,'writing-paper');
  paper.setAttribute('aria-hidden','true');
  paper.append(el('i'),el('i'),el('i'));
  const message=el('strong',title), time=el('span','已等待 0 秒','writing-time');
  message.setAttribute('role','status');
  time.setAttribute('aria-hidden','true');
  panel.append(paper,message,time);
  document.body.append(panel);
  const started=Date.now();
  const timer=setInterval(()=>{time.textContent='已等待 '+Math.floor((Date.now()-started)/1000)+' 秒';},1000);
  return ()=>{clearInterval(timer);panel.remove();};
}
function button(label, click, cls) {
  const node = el('button',label,cls);
  node.type = 'button';
  node.onclick = click;
  return node;
}
function gate(guest) {
  const panel = el('section',null,'gate');
  panel.append(el('h1','剧情·文游'),el('p',guest ? '登录玩家账号，挑一本剧本开始。你的每次选择都会记进自己的故事。' : '暂时无法打开剧本架，请稍后重试。'));
  if (guest) {
    const link = el('a','登录并返回剧本架','cta');
    link.href = '/account?next='+encodeURIComponent(location.pathname+location.hash);
    panel.append(link);
  } else panel.append(button('重新加载',load,'cta'));
  stage.replaceChildren(panel);
}
function route() {
  const [story,run]=location.hash.slice(1).split('/');
  return {story,run};
}
let loadVersion=0;
async function api(body,onPreview) {
  const {story,run}=route(), query=new URLSearchParams();
  if(!body && story) query.set('story',story);
  if(!body && run) query.set('run',run);
  const res=await fetch(endpoint+(query.size?'?'+query:''),{method:body?'POST':'GET',cache:'no-store',headers:body?{'Content-Type':'application/json','X-Story-Account':owner,...(onPreview?{Accept:'application/x-ndjson'}:{})}:{},body:body && JSON.stringify(body)});
  if(res.status===401) {games=[];owner=null;gate(true);return null;}
  if(onPreview && res.ok && res.headers.get('Content-Type')?.startsWith('application/x-ndjson')) {
    const event=await readTurn(res,onPreview);
    if(event.owner!==owner || event.game?.id!==body.story)throw Error('账号或剧本已改变，请刷新。');
    return {...event,games:games.map(item=>item.id===body.story?event.game:item)};
  }
  const data=await res.json().catch(()=>({error:'连接暂时中断，请刷新核对本回合进度。'}));
  if(!res.ok || !Array.isArray(data.games)) throw Object.assign(Error(data.error || '读取失败，请重试。'),{status:res.status});
  return data;
}
function apply(data,scroll=false,settled) {
  games=data.games;providers=data.providers;owner=data.owner;
  const game=games.find(item=>item.id===route().story);
  if(game?.runId) history.replaceState(null,'','#'+game.id+'/'+game.runId);
  render(scroll,settled);
}
async function load() {
  const version=++loadVersion,hash=location.hash;
  try { const data=await api();if(data && version===loadVersion && location.hash===hash)apply(data); }
  catch(err){if(version===loadVersion)stage.replaceChildren(el('p',err.message),link('返回剧本架','./'));}
}
let shelfFilter='全部剧本';
async function showRecentSaves(panel,account) {
  try {
    const res=await fetch(endpoint+'/records',{cache:'no-store'});
    if(!panel.isConnected || owner!==account)return;
    if(res.status===401){games=[];owner=null;gate(true);return;}
    if(!res.ok)throw Error();
    const {rows}=await res.json();
    if(!panel.isConnected || owner!==account)return;
    if(rows.some(row=>String(row.owner)!==account)){void load();return;}
    panel.replaceChildren();
    for(const row of rows.slice(0,3)){
      const item=el('div',null,'save-row');
      const info=el('div');
      info.append(el('strong',row.title),el('small','第 '+row.number+' 局 · '+row.rounds+' 回合 · '+(row.ending?'已完结':row.rounds?'进行中':'待行动')));
      const open=link(row.ending?'回看剧情':'继续游玩','./#'+encodeURIComponent(row.story)+'/'+encodeURIComponent(row.runId));
      item.append(info,open);panel.append(item);
    }
    if(!rows.length)panel.append(el('p','还没有存档。选择一个剧本就能开始第一局。'));
  }catch{
    if(panel.isConnected)panel.replaceChildren(el('p','最近存档暂时无法读取。'),button('重新读取',()=>showRecentSaves(panel,account),'quiet'));
  }
}
function shelf() {
  const list=el('div',null,'shelf');
  const filters=el('nav',null,'shelf-filters');
  filters.setAttribute('aria-label','按游玩状态筛选');
  for(const name of ['全部剧本','已开局','未游玩']){
    const tab=button(name,()=>{shelfFilter=name;shelf();stage.querySelector('button[aria-pressed="true"]')?.focus();});
    tab.setAttribute('aria-pressed',String(shelfFilter===name));filters.append(tab);
  }
  const mast=el('div',null,'shelf-mast');
  mast.append(el('h1','剧本架'));
  const saves=el('section',null,'saves-preview'),savedHead=el('div',null,'saves-heading');
  const recent=el('div');
  savedHead.append(el('h2','我的存档'),link('查看我的存档','./records.html'));
  recent.append(el('p','正在读取存档……'));
  saves.append(savedHead,recent);
  stage.replaceChildren(mast,saves,filters,list);
  void showRecentSaves(recent,owner);
  for (const game of games) {
    if((shelfFilter==='已开局' && !game.runCount) || (shelfFilter==='未游玩' && game.runCount))continue;
    const book=button('',()=>{location.hash=game.id},'book');
    book.dataset.id=game.id;
    const n=game.turns.length;
    book.append(el('span',game.genre,'genre'),el('strong',game.title),el('p',game.premise),el('small',game.runCount ? '已开 '+game.runCount+' 局 · 最近开局 '+n+' 回合 →' : '未游玩 · 翻开剧本 →'));
    list.append(book);
  }
  if(!list.childElementCount)list.append(el('p',shelfFilter==='已开局'?'还没有开始过游戏。':'你已经玩过全部剧本。'));
}
function render(scroll=false,settled) {
  if (!owner) return;
  const game=games.find(item=>item.id===route().story);
  if (!game) {shelf();return;}
  const n=game.turns.length;
  const page=settled?.page ?? el('article',null,'reader');
  const heading=el('div',null,'story-heading');
  heading.append(button('← 剧本架',()=>{location.hash=''},'quiet'),el('p',game.genre+' ／ '+game.role+(game.number?' · 第 '+game.number+' 局':''),'meta'),el('h1',game.title),el('p',game.opening,'prose'));
  if(game.runCount) heading.append(link('切换本剧存档（'+game.runCount+' 局）','./records.html?story='+game.id));
  const score = game.score;
  const total = score.progress + score.consequences + score.closure;
  const rules = el('details',null,'story-rules');
  const goal=game.goal;
  if(goal){
    const targets=Object.entries(goal.minimums).map(([key,min])=>game.labels[key]+' '+game.values[key]+'/'+min);
    if(goal.discovery)targets.push(goal.discovery+'（'+(goal.discovered?'已完成':'待完成')+'）');
    heading.append(el('p','本局目标 · '+targets.join('　'),'judgment'));
  }
  rules.append(el('summary',goal ? goal.title+' · 查看结局规则' : '剧情成熟度 '+total+' / 100 · 查看规则'),
    el('p','目标推进 '+score.progress+'/40　行动后果 '+score.consequences+'/30　伏笔回收 '+score.closure+'/30'),
    el('p',`${goal ? '' : '每回合每项加 0～3 分。'}第 ${game.earliestEndingRound} 回合起，${goal ? '全部目标达成就写目标结局' : '成熟度满 80 分就写结局'}。第 ${game.limit} 回合按实际进度收尾。玩家主动收尾或触发本剧雷点可以提前结束。`),
    el('p','本剧雷点：'+game.redLine));
  rules.append(el('p','状态范围 0～100，每项每回合最多加减 '+game.rules.stepLimit+' 分。达到 '+game.rules.softAt+' 再升或降至 '+(100-game.rules.softAt)+' 再降时，变化减半。状态影响后续剧情，单项到顶或到底都不会直接结束。'));
  heading.append(meters(game.labels,game.values),rules);
  if(!settled){
    const bar=el('div',null,'chapter-bar folio-line');
    bar.append(el('span',game.title),button('回看全篇',()=>{
      page.dataset.view='';
      page.querySelector('.current-chapter')?.scrollIntoView({block:'start'});
    },'quiet'));
    page.append(bar);
  }
  if(settled) {
    if(settled.rewriteIndex!==undefined){
      Array.from(page.querySelectorAll('.entry:not(.draft)')).slice(settled.rewriteIndex).forEach(item=>item.remove());
    }
    const previous=page.querySelector('.story-heading');
    rules.open=previous.querySelector('details').open;
    previous.replaceWith(heading);
    const final=chapter(game.turns[n-1],n-1,game.legacyLabels ?? game.labels);
    const prose=settled.draft.querySelector('.prose'),saved=final.querySelector('.prose');
    if(prose.textContent!==saved.textContent)prose.textContent=saved.textContent;
    saved.replaceWith(prose);settled.draft.replaceChildren(...final.childNodes);
    settled.draft.classList.remove('draft');
  } else {
    page.append(heading);
    game.turns.forEach((turn,i)=>page.append(chapter(turn,i,game.legacyLabels ?? game.labels)));
  }
  const entries=page.querySelectorAll('.entry');
  entries.forEach((entry,i)=>{
    let redo=entry.querySelector('.regenerate');
    if(i!==n-1){redo?.remove();return;}
    if(!redo){redo=button('重新生成此回合',()=>{},'regenerate');entry.append(redo);}
    redo.onclick=()=>play({regenerate:n});
  });
  const form=el('form',null,'panel'), notice=el('p','','notice');
  notice.setAttribute('role','status');
  let chosenProvider=game.provider;
  const requestId=crypto.randomUUID();
  async function play(fields) {
    if (pending) return;
    pending=true;
    page.classList.remove('turn-failed');
    const failed=page.querySelector('.failed-draft');
    if(failed){
      failed.remove();page.dataset.view=failed.dataset.returnView || '';
      page.querySelectorAll('.entry')[Number(failed.dataset.returnIndex)]?.classList.add('current-chapter');
    }
    page.querySelector('.retry-failed')?.remove();
    const hash=location.hash;
    ++loadVersion;
    start.disabled=true;
    for (const control of form.elements) control.disabled=true;
    notice.textContent='';
    form.setAttribute('aria-busy','true');
    const index=fields.regenerate ? fields.regenerate-1 : n;
    const oldTurn=game.turns[index];
    const action=oldTurn?.action || fields.action || '在这里为故事收尾';
    const previousView=page.dataset.view || '';
    const previousChapter=page.querySelector('.current-chapter');
    const previousScroll=window.scrollY;
    const stopWriting=fields.restart ? showWriting('正在打开新的一局') : undefined;
    const waiting=fields.restart ? undefined : thinkingPage(game,index+1,action,fields.finish || oldTurn?.ending==='玩家主动收尾');
    let draft,completed=false,keptFailure=false;
    function showWait(){
      page.dataset.view='thinking';
      window.scrollTo(0,0);
      waiting.title.focus({preventScroll:true});
    }
    if(waiting){page.prepend(waiting.panel);showWait();}
    const preview=fields.restart ? undefined : event=>{
      if(hash!==location.hash || !page.isConnected)return;
      if(event.type==='reset'){
        if(draft){draft.remove();draft=undefined;showWait();}
        return;
      }
      if(!event.text || (!draft && !event.text.trim()))return;
      if(!draft){
        previousChapter?.classList.remove('current-chapter');
        draft=chapter({action,text:''},index,game.labels);
        draft.classList.add('draft','current-chapter');
        form.before(draft);
        page.dataset.view='chapter';
        window.scrollTo(0,0);
        const label=draft.querySelector('small');
        label.tabIndex=-1;label.focus({preventScroll:true});
      }
      draft.querySelector('.prose').append(document.createTextNode(event.text));
    };
    try {
      const data=await api({story:game.id,runId:game.runId,revision:game.revision,provider:chosenProvider,...fields},preview);
      if(data && location.hash===hash) {
        if(waiting && !draft){
          const saved=data.games.find(item=>item.id===game.id)?.turns[index];
          if(saved)preview({type:'delta',text:saved.text});
        }
        apply(data,!fields.restart && !draft,draft ? {page,draft,rewriteIndex:fields.regenerate ? index : undefined} : undefined);
        completed=true;
      }
      else if(data) await load();
      if(data && fields.restart && route().story===game.id) window.scrollTo(0,0);
    }
    catch (err) {
      if(err.status===401 || err.status===403){stage.replaceChildren();await load();return;}
      notice.textContent=err.message;
      if(err.status===409){form.append(button('刷新进度',load,'quiet'));}
      else if(!fields.restart && page.isConnected && hash===location.hash){
        page.classList.add('turn-failed');
        const retry=button('重新生成本次对话',()=>play(fields),'retry-failed regenerate');
        if(draft){
          keptFailure=true;
          draft.dataset.returnView=previousView;
          draft.dataset.returnIndex=String(Array.from(page.querySelectorAll('.entry')).indexOf(previousChapter));
          draft.classList.remove('draft');draft.classList.add('failed-draft');
          draft.append(el('p','本次生成未完成，以上文字未计入存档。','failure-note'),retry);
        }else{form.append(retry);}
      }
    } finally {
      stopWriting?.();waiting?.stop();
      if(!completed && !keptFailure && page.isConnected && hash===location.hash){
        draft?.remove();previousChapter?.classList.add('current-chapter');
        page.dataset.view=previousView;window.scrollTo(0,previousScroll);
      }
      form.removeAttribute('aria-busy');
      pending=false;start.disabled=false;
      for (const control of form.elements) control.disabled=false;
    }
  }
  const start=button(game.runCount?'新开一局':'开始第一局',()=>play({restart:true,requestId}),'cta');
  const nav=el('nav',null,'run-tools');
  nav.setAttribute('aria-label','存档与开局');
  nav.append(link('我的存档','./records.html'),start);
  if(settled)page.querySelector('.run-tools').replaceWith(nav);
  else page.prepend(nav);
  if (game.ending) {
    form.append(el('h2','全剧终'),el('p',game.ending));
  } else {
    const choices=el('div',null,'choices'),input=el('textarea'),label=el('label','第四个选项 · 自定义行动');
    const options=n ? game.turns[n-1].choices : game.choices;
    const suggestions=[...new Set([...options,'先观察周围人的反应','追问刚才提到的细节','暂缓决定，核实手头的信息'])].slice(0,3);
    for (const [i,choice] of suggestions.entries()) choices.append(button((i+1)+' · '+choice,()=>play({action:choice})));
    input.id='action';input.maxLength=360;input.rows=2;input.required=true;input.placeholder='写下自己的行动……';label.htmlFor=input.id;
    const submit=el('button','提交自定义行动','cta');
    const modelLabel=el('label','续写作者'), models=el('select');
    models.id='story-model';modelLabel.htmlFor=models.id;
    for (const provider of providers) {
      const option=el('option',provider.label+(provider.enabled ? '' : '（未配置）'));
      option.value=provider.id;option.disabled=!provider.enabled;models.append(option);
    }
    models.value=providers.some(p=>p.id===chosenProvider && p.enabled) ? chosenProvider : 'deepseek';
    chosenProvider=models.value;models.onchange=()=>{chosenProvider=models.value};
    const modelRow=el('div',null,'model-row');modelRow.append(modelLabel,models);
    const end=button('提前结束本局',()=>{
      if(confirm(`现在结束本局，由「${models.selectedOptions[0].textContent}」写结局？`)) void play({finish:true});
    },'quiet');
    const actions=el('div',null,'story-actions');actions.append(submit,end);
    if (n && !game.turns[n-1].score && !game.turns[n-1].choices.length)
      form.append(el('p','上一章已经完结。写下接下来想做的事，就能接着玩。'));
    form.append(modelRow,choices,label,input,actions);
    form.onsubmit=e=>{e.preventDefault();if(input.value.trim()) void play({action:input.value.trim()});};
  }
  form.append(notice);
  if(settled)page.querySelector('form').replaceWith(form);
  else {page.append(form);stage.replaceChildren(page);}
  if(scroll) (page.querySelector('.entry:last-of-type') || page).scrollIntoView({block:'start'});
}
window.addEventListener('hashchange',()=>{void load();window.scrollTo(0,0)});
window.addEventListener('pageshow',e=>{if(e.persisted) void load()});
window.addEventListener('focus',()=>{if(!pending) void refreshIdentity()});
async function refreshIdentity(){
  try {
    const hash=location.hash,version=loadVersion;
    const data=await api();
    if(data && data.owner!==owner && hash===location.hash && version===loadVersion)apply(data);
  } catch {void load();}
}
void load();
