import {el} from './journal.js';

export function thinkingPage(game,round,action,ending) {
  const panel=el('section',null,'thought-page');
  const folio=el('div',null,'folio-line');
  folio.append(el('span',game.title),el('span','第 '+round+' 回合'));
  const body=el('div',null,'thought-body');
  const ink=el('div',null,'ink-study');ink.setAttribute('aria-hidden','true');
  for(let i=0;i<3;i++)ink.append(el('i'));
  ink.append(el('b'));
  const title=el('h2',ending?'正在写终章':'正在构思下一章');
  title.tabIndex=-1;title.setAttribute('role','status');
  const time=el('span','00:00','thought-time');
  time.setAttribute('aria-label','等待时间');time.setAttribute('role','timer');
  const quote=el('blockquote',action);
  body.append(ink,title,quote);
  const footer=el('div',null,'folio-line thought-foot');
  footer.append(el('span','等候正文'),time);
  panel.append(folio,body,footer);
  const start=performance.now();
  const timer=setInterval(()=>{
    const s=Math.floor((performance.now()-start)/1000);
    time.textContent=[Math.floor(s/60),s%60].map(v=>String(v).padStart(2,'0')).join(':');
  },500);
  return {panel,title,stop(){clearInterval(timer);panel.remove();}};
}
