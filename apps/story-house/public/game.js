import {el,link,chapter,meters} from "./journal.js";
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
async function api(body, openedStory) {
  const url = openedStory ? endpoint+'?story='+encodeURIComponent(openedStory) : endpoint;
  const res = await fetch(url,{method:body ? 'POST':'GET',cache:'no-store',headers:body ? {'Content-Type':'application/json','X-Story-Account':owner} : {},body:body && JSON.stringify(body)});
  if (res.status === 401) { games=[]; owner=null; gate(true); return false; }
  const data = await res.json().catch(()=>({error:'连接暂时中断，请刷新核对本回合进度。'}));
  if(res.ok && !Array.isArray(data.games)) throw Error(data.error || '读取进度失败，请刷新。');
  if (!res.ok) throw Object.assign(new Error(data.error || '读取失败，请重试。'),{status:res.status});
  games=data.games; providers=data.providers; owner=data.owner; return true;
}
async function load() {
  try { if (await api(undefined,location.hash.slice(1))) render(); } catch { gate(false); }
}
function shelf() {
  const list=el('div',null,'shelf');
  stage.replaceChildren(el('h1','剧本架'),link('我的游玩记录','./records.html'),el('p','选一本，成为故事里的人。随时回来续写，也可请 DeepSeek 为本局写下结局。'),list);
  for (const game of games) {
    const book=button('',()=>{location.hash=game.id},'book');
    book.dataset.id=game.id;
    const n=game.turns.length;
    book.append(el('span',game.genre,'genre'),el('strong',game.title),el('p',game.premise),el('small',game.ending ? '重读结局 →' : n ? '继续 · 已完成 '+n+' 回合 →' : '翻开剧本 →'));
    list.append(book);
  }
}
function render(scroll=false) {
  if (!owner) return;
  const game=games.find(item=>'#'+item.id===location.hash);
  if (!game) {shelf();return;}
  const n=game.turns.length;
  const page=el('article',null,'reader');
  page.append(button('← 剧本架',()=>{location.hash=''},'quiet'),el('p',game.genre+' ／ '+game.role,'meta'),el('h1',game.title),el('p',game.opening,'prose'));
  const score = game.score;
  const total = score.progress + score.consequences + score.closure;
  const rules = el('details',null,'story-rules');
  rules.append(el('summary','剧情成熟度 '+total+' / 100 · 查看规则'),
    el('p','目标推进 '+score.progress+'/40　行动后果 '+score.consequences+'/30　伏笔回收 '+score.closure+'/30'),
    el('p','每回合每项加 0～3 分。第 30 回合起，满 80 分写结局；到第 50 回合一定收尾。主动收尾或实际触发本剧雷点可以提前结束。'),
    el('p','本剧雷点：'+game.redLine));
  rules.append(el('p','状态范围 0～100，每项每回合最多加减 '+game.rules.stepLimit+' 分。达到 '+game.rules.softAt+' 再升或降至 '+(100-game.rules.softAt)+' 再降时，变化减半。状态影响后续剧情，单项到顶或到底都不会直接结束。'));
  page.append(meters(game.labels,game.values),rules);
  game.turns.forEach((turn,i)=>page.append(chapter(turn,i,game.labels)));
  const form=el('form',null,'panel'), notice=el('p','','notice');
  notice.setAttribute('role','status');
  let chosenProvider=game.provider;
  async function play(fields) {
    if (pending) return;
    pending=true;
    for (const control of form.elements) control.disabled=true;
    notice.textContent='';
    form.setAttribute('aria-busy','true');
    const stopWriting=showWriting(fields.restart ? '正在整理上一局存档' : fields.finish ? '正在写下故事结局' : '正在续写第 '+(n+1)+' 回合');
    try { if (await api({story:game.id,revision:game.revision,provider:chosenProvider,...fields})) render(location.hash==='#'+game.id); }
    catch (err) {
      notice.textContent=err.message;
      if ([403,409].includes(err.status)) form.append(button('刷新进度',load,'quiet'));
    } finally {
      stopWriting();form.removeAttribute('aria-busy');
      pending=false;
      for (const control of form.elements) control.disabled=false;
    }
  }
  if (game.ending) {
    form.append(el('h2','全剧终'),el('p','DeepSeek 结局 · '+game.ending),button('重新开局',()=>{if(confirm('本局会保存在游玩记录里。开始新的一局吗？')) void play({restart:true});},'cta'));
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
    const actions=el('div',null,'story-actions');actions.append(submit,end);
    if (n && !game.turns[n-1].score && !game.turns[n-1].choices.length)
      form.append(el('p','上一章已经完结。写下接下来想做的事，就能接着玩。'));
    form.append(modelRow,choices,label,input,actions);
    form.onsubmit=e=>{e.preventDefault();if(input.value.trim()) void play({action:input.value.trim()});};
  }
  form.append(notice);page.append(form);stage.replaceChildren(page);
  if(scroll) (page.querySelector('.entry:last-of-type') || page).scrollIntoView({block:'start'});
}
window.addEventListener('hashchange',()=>{void load();window.scrollTo(0,0)});
window.addEventListener('pageshow',e=>{if(e.persisted) void load()});
window.addEventListener('focus',()=>{if(!pending) void refreshIdentity()});
async function refreshIdentity(){
  try {
    const previous=owner;
    if(await api() && previous!==owner) render();
  } catch {gate(false);}
}
void load();
