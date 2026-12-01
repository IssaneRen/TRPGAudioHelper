const stage = document.querySelector('#stage');
const endpoint = '/site-api/api/story';
let games = [], owner, pending = false;
function el(tag, value, cls) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  if (cls) node.className = cls;
  return node;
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
async function api(body) {
  const res = await fetch(endpoint,{method:body ? 'POST':'GET',cache:'no-store',headers:body ? {'Content-Type':'application/json','X-Story-Account':owner} : {},body:body && JSON.stringify(body)});
  if (res.status === 401) { games=[]; owner=null; gate(true); return false; }
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data.error || '读取失败，请重试。'),{status:res.status});
  games=data.games; owner=data.owner; return true;
}
async function load() {
  try { if (await api()) render(); } catch { gate(false); }
}
function shelf() {
  const list=el('div',null,'shelf');
  stage.replaceChildren(el('h1','剧本架'),el('p','选一本，成为故事里的人。每本六回合，随时回来续写。'),list);
  for (const game of games) {
    const book=button('',()=>{location.hash=game.id},'book');
    book.dataset.id=game.id;
    const n=game.turns.length;
    book.append(el('span',game.genre,'genre'),el('strong',game.title),el('p',game.premise),el('small',n===game.limit ? '重读结局 →' : n ? '继续 · 已完成 '+n+' 回合 →' : '翻开剧本 →'));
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
  for (const [i,turn] of game.turns.entries()) {
    const entry=el('section',null,'entry');
    entry.append(el('small','第 '+(i+1)+' 回合'),el('p','你决定：'+turn.action,'action'),el('p',turn.text,'prose'));
    page.append(entry);
  }
  const form=el('form',null,'panel'), notice=el('p','','notice');
  notice.setAttribute('role','status');
  async function play(fields) {
    if (pending) return;
    pending=true;
    for (const control of form.elements) control.disabled=true;
    notice.textContent='正在写下这一回合……';
    try { if (await api({story:game.id,revision:game.revision,...fields})) render(true); }
    catch (err) {
      notice.textContent=err.message;
      if ([403,409].includes(err.status)) form.append(button('刷新进度',load,'quiet'));
    } finally {
      pending=false;
      for (const control of form.elements) control.disabled=false;
    }
  }
  if (n===game.limit) {
    form.append(el('h2','全剧终'),button('重新开局',()=>{if(confirm('重新开局将替换这本剧本的结局和记录，继续吗？')) void play({restart:true});},'cta'));
  } else {
    const choices=el('div',null,'choices'),input=el('textarea'),label=el('label','你打算怎么做？');
    for (const choice of n ? game.turns[n-1].choices : game.choices) choices.append(button(choice,()=>play({action:choice})));
    input.id='action';input.maxLength=360;input.rows=2;input.required=true;input.placeholder='写下自己的行动……';label.htmlFor=input.id;
    const submit=el('button','提交行动','cta');
    form.append(label,choices,input,submit);
    form.onsubmit=e=>{e.preventDefault();if(input.value.trim()) void play({action:input.value.trim()});};
  }
  form.append(notice);page.append(form);stage.replaceChildren(page);
  if(scroll) (page.querySelector('.entry:last-of-type') || page).scrollIntoView({block:'start'});
}
window.addEventListener('hashchange',()=>{render();window.scrollTo(0,0)});
window.addEventListener('pageshow',e=>{if(e.persisted) void load()});
window.addEventListener('focus',()=>{if(!pending) void refreshIdentity()});
async function refreshIdentity(){
  try {
    const previous=owner;
    if(await api() && previous!==owner) render();
  } catch {gate(false);}
}
void load();
