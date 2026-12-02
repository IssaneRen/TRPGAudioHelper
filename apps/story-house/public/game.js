import {el,link,chapter,meters} from "./journal.js";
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
function shelf() {
  const list=el('div',null,'shelf');
  const filters=el('nav',null,'shelf-filters');
  filters.setAttribute('aria-label','按游玩状态筛选');
  for(const name of ['全部剧本','已开局','未游玩']){
    const tab=button(name,()=>{shelfFilter=name;shelf();stage.querySelector('button[aria-pressed="true"]')?.focus();});
    tab.setAttribute('aria-pressed',String(shelfFilter===name));filters.append(tab);
  }
  stage.replaceChildren(el('h1','剧本架'),link('我的游玩记录','./records.html'),el('p','选一本，成为故事里的人。随时回来续写，也可请 DeepSeek 为本局写下结局。'),filters,list);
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
  rules.append(el('summary','剧情成熟度 '+total+' / 100 · 查看规则'),
    el('p','目标推进 '+score.progress+'/40　行动后果 '+score.consequences+'/30　伏笔回收 '+score.closure+'/30'),
    el('p','每回合每项加 0～3 分。第 30 回合起，满 80 分写结局；到第 50 回合一定收尾。主动收尾或实际触发本剧雷点可以提前结束。'),
    el('p','本剧雷点：'+game.redLine));
  rules.append(el('p','状态范围 0～100，每项每回合最多加减 '+game.rules.stepLimit+' 分。达到 '+game.rules.softAt+' 再升或降至 '+(100-game.rules.softAt)+' 再降时，变化减半。状态影响后续剧情，单项到顶或到底都不会直接结束。'));
  heading.append(meters(game.labels,game.values),rules);
  if(settled) {
    const previous=page.querySelector('.story-heading');
    rules.open=previous.querySelector('details').open;
    previous.replaceWith(heading);
    const final=chapter(game.turns[n-1],n-1,game.labels);
    const prose=settled.draft.querySelector('.prose'),saved=final.querySelector('.prose');
    if(prose.textContent!==saved.textContent)prose.textContent=saved.textContent;
    saved.replaceWith(prose);settled.draft.replaceChildren(...final.childNodes);
    settled.draft.classList.remove('draft');
  } else {
    page.append(heading);
    game.turns.forEach((turn,i)=>page.append(chapter(turn,i,game.labels)));
  }
  const form=el('form',null,'panel'), notice=el('p','','notice');
  notice.setAttribute('role','status');
  let chosenProvider=game.provider;
  const requestId=crypto.randomUUID();
  async function play(fields) {
    if (pending) return;
    pending=true;
    const hash=location.hash;
    ++loadVersion;
    for (const control of form.elements) control.disabled=true;
    notice.textContent='';
    form.setAttribute('aria-busy','true');
    const stopWriting=showWriting(fields.restart ? '正在打开新的一局' : fields.finish ? '正在写下故事结局' : '正在续写第 '+(n+1)+' 回合');
    let draft;
    const preview=fields.restart ? undefined : event=>{
      if(hash!==location.hash || !page.isConnected)return;
      if(!draft){
        draft=chapter({action:fields.action || '在这里为故事收尾',text:''},n,game.labels);
        draft.classList.add('draft');form.before(draft);draft.scrollIntoView({block:'start'});
      }
      const text=draft.querySelector('.prose');
      if(event.type==='reset')text.replaceChildren();
      else if(typeof event.text==='string')text.append(document.createTextNode(event.text));
    };
    try {
      const data=await api({story:game.id,runId:game.runId,revision:game.revision,provider:chosenProvider,...fields},preview);
      if(data && location.hash===hash) apply(data,!fields.restart && !draft,draft ? {page,draft} : undefined);
      else if(data) await load();
      if(data && fields.restart && route().story===game.id) window.scrollTo(0,0);
    }
    catch (err) {
      draft?.remove();
      if(err.status===401 || err.status===403){stage.replaceChildren();await load();return;}
      notice.textContent=err.message;
      if ([403,409].includes(err.status)) form.append(button('刷新进度',load,'quiet'));
    } finally {
      stopWriting();form.removeAttribute('aria-busy');
      pending=false;
      for (const control of form.elements) control.disabled=false;
    }
  }
  const start=button(game.runCount?'新开一局':'开始第一局',()=>play({restart:true,requestId}),'quiet');
  if (game.ending) {
    form.append(el('h2','全剧终'),el('p','DeepSeek 结局 · '+game.ending),start);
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
    const end=button('请 DeepSeek 写结局',()=>{
      if(confirm('现在结束本局，由 DeepSeek 根据已有经历写结局？')) void play({finish:true});
    },'quiet');
    const actions=el('div',null,'story-actions');actions.append(submit,end,start);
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
