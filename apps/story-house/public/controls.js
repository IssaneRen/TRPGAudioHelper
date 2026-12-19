import {el,link} from './journal.js';
import {sound} from './sound.js';

const paths={
  back:'M20 12H4m7-7-7 7 7 7',
  next:'M4 12h16m-7-7 7 7-7 7',
  sound:'M11 4 5 9H2v6h3l6 5z M15 8q4 4 0 8 M18 4q8 8 0 16',
  mute:'M11 4 5 9H2v6h3l6 5z M16 9l6 6m0-6-6 6',
  book:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  save:'M4 3h16v5H4zM5 8v12h14V8M10 12h4',
  close:'M5 5l14 14M19 5 5 19',
  sliders:'M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z',
  image:'M3 4h18v16H3zM3 17l5-5 4 4 4-5 5 6M12 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0',
  expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  compass:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M16 8l-3 5-5 3 3-5z',
  clue:'M16 10a6 6 0 1 1-12 0 6 6 0 1 1 12 0m-2 5 6 6',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3',
  pen:'M4 16 16 4l4 4L8 20l-5 1zM13 7l4 4',
  redo:'M4 4v6h6M4 10a8 8 0 1 1 1 7',
  play:'M6 4l13 8-13 8z',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
  check:'M4 12l5 5L20 6',
};
export function icon(key) {
  const ns='http://www.w3.org/2000/svg', svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  const path=document.createElementNS(ns,'path');
  path.setAttribute('d',paths[key]);
  svg.append(path);
  return svg;
}
export function button(label,click,cls='',glyph) {
  const node=el('button',null,cls);
  node.type='button';
  if(glyph)node.append(icon(glyph));
  if(label)node.append(el('span',label));
  node.onclick=click;
  return node;
}
export function tool(label,click,glyph,cls='') {
  const node=button(label,click,'tool '+cls,glyph);
  node.title=label;
  node.setAttribute('aria-label',label);
  return node;
}
export function dialog(title,cls='') {
  const panel=el('dialog',null,cls),top=el('div',null,'dialog-bar');
  const close=tool('关闭',()=>panel.close(),'close','icon-only');
  panel.setAttribute('aria-label',title);
  top.append(el('h2',title),close);
  panel.append(top);
  panel.onclose=()=>panel.remove();
  panel.onclick=e=>{
    if(e.target!==panel)return;
    const r=panel.getBoundingClientRect();
    if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)panel.close();
  };
  document.body.append(panel);
  panel.showModal();
  return panel;
}

for(const type of ['pointerdown','keydown'])document.addEventListener(type,()=>sound.unlock(),{passive:true});

export function toolbar(game,...items){
  const bar=document.querySelector('#bar');
  const back=link('',game?'#':'/apps/');
  back.className='back';
  back.append(icon('back'),el('span',game?'剧本架':'应用'));
  const name=el('strong',game?.title ?? '剧情 · 文游','brand');
  const saved=link('我的存档','./records.html');
  saved.className='tool';saved.prepend(icon('save'));
  const audio=tool('',()=>{sound.toggle();refresh();},'mute','icon-only');
  function refresh(){
    const label=sound.enabled?'关闭音效':'开启音效';
    audio.replaceChildren(icon(sound.enabled?'sound':'mute'));
    audio.title=label;
    audio.setAttribute('aria-label',label);
    audio.setAttribute('aria-pressed',String(sound.enabled));
  }
  refresh();
  const nav=el('nav');
  nav.append(...items,audio);
  if(!game)nav.append(saved);
  bar.replaceChildren(back,name,nav);
  document.title=(game?game.title+' · ':'')+'剧情·文游';
  document.body.classList.toggle('in-story',!!game);
}
