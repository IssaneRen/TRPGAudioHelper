import {artwork} from './covers.js';
import {el,chapter} from './journal.js';
import {button,dialog,icon,tool} from './controls.js';

const frames={
  pier:'暮色渡口',desk:'柜台上的记录',captain:'缆桩旁的船长',tickets:'孟姨的票根',
  landing:'对岸靠泊处',canvas:'窗口的篷布',photo:'游客的照片',clock:'岸钟',
  crossing:'横渡江心',report:'灯下的申诉书',dawn:'晨航',fog:'雾中锁链'
};
const src=key=>'./cg/ferry-clock/'+key+'.webp';
const caption='场景插画仅供回顾，时间与票据以案卷记录为准。';

export function showHistory(game){
  const log=dialog('回看全篇','log');
  log.append(el('p',game.opening,'prose'));
  game.turns.forEach((turn,i)=>log.append(chapter(turn,i,game.legacyLabels ?? game.labels)));
}
function lightbox(key){
  const panel=dialog(frames[key],'lightbox'),image=el('img');
  image.alt=frames[key];image.src=src(key);
  image.onclick=()=>panel.close();
  panel.append(image,el('small',caption));
}
function gallery(game){
  const seen=new Set(['pier',...game.turns.map(t=>t.stage?.scene).filter(Boolean)]);
  const grid=el('div',null,'gallery');
  for(const [key,title] of Object.entries(frames)){
    if(!seen.has(key)){
      const empty=el('div');
      empty.append(icon('lock'),el('span','尚未到访'));
      grid.append(empty);continue;
    }
    const frame=button(title,()=>lightbox(key));
    const img=el('img');
    img.loading='lazy';img.alt='';img.src=src(key);
    frame.prepend(img);grid.append(frame);
  }
  const panel=dialog('本局画册　'+seen.size+' / '+grid.childElementCount,'album');
  panel.append(grid,el('small',caption));
}
export function sceneImage(game,holder){
  const key=game.stage?.scene ?? 'pier';
  const tools=el('div',null,'image-tools');
  const art=artwork(game.id);
  if(art){
    tools.append(tool('查看大图',()=>{
      const panel=dialog(game.title,'lightbox'),img=el('img');
      img.alt=art.description;img.src=art.full;img.onclick=()=>panel.close();
      panel.append(img);
    },'expand','icon-only'));
    display(holder,game.id,art.full,art.description,art.position);
    return tools;
  }
  if(game.id!=='ferry-clock' || !Object.hasOwn(frames,key))return tools;
  tools.append(tool('本局画册',()=>gallery(game),'image'),tool('查看大图',()=>lightbox(holder.dataset.scene ?? key),'expand','icon-only'));
  switchImage(holder,key);
  return tools;
}
export function switchImage(holder,key){
  if(!Object.hasOwn(frames,key))return;
  display(holder,key,src(key),frames[key]);
}
function display(holder,key,url,title,position){
  if(holder.dataset.scene!==key){
    holder.dataset.scene=key;
    const next=el('img');
    next.src=url;next.alt=title;next.dataset.key=key;
    if(position)next.style.objectPosition=position;
    next.decode().then(()=>{
      if(holder.dataset.scene!==key || !holder.isConnected)return;
      const previous=holder.lastElementChild;
      holder.append(next);
      if(previous)setTimeout(()=>previous.remove(),650);
    }).catch(()=>{if(holder.dataset.scene===key){holder.replaceChildren();delete holder.dataset.scene;}});
  }
}

export function casebook(game){
  const s=game.stage, goal=game.goal;
  const panel=dialog(s?'调查案卷':'本局规则','casebook');
  panel.append(el('h3',s?s.title:goal?.title ?? '剧情成熟度'));
  if(s){
    const cutoff=s.thresholds.find(t=>t.key==='resource')?.min;
    const deadline=cutoff!=null?'核查时间低于 '+cutoff+' 时会提前结案。':'';
    panel.append(el('p',game.ending || s.objective),el('p','第 '+game.earliestEndingRound+' 回合起可提交。须查齐各幕证据，满足全部条件，并在第 '+game.limit+' 回合结束前交卷。'+deadline));
    const missing=el('div',null,'blockers');
    for(const item of s.blockers)missing.append(el('span',item));
    if(!s.blockers.length)missing.append(el('span',s.outcome==='won'?'已结案':'本幕条件已满足'));
    panel.append(missing);
    const table=el('div',null,'targets');
    for(const {key,min,max} of s.thresholds){
      const n=game.values[key],pass=n>=(min ?? 0) && n<=(max ?? 100);
      const row=el('div',null,pass?'pass':'');
      row.append(icon(pass?'check':'clock'),el('span',game.labels[key]),el('b',String(n)),
        el('span',[min!=null?'≥ '+min:'',max!=null?'≤ '+max:''].filter(Boolean).join(' / ')));
      table.append(row);
    }
    panel.append(table,el('h3','已取得的证据　'+s.clues.length));
    if(!s.clues.length)panel.append(el('p','调查后，核实过的记录会按取得顺序收入这里。'));
    for(const clue of [...s.clues].reverse()){
      const item=el('div',null,'evidence');
      item.append(el('strong',clue.label),el('p',clue.detail));panel.append(item);
    }
  }else{
    if(goal){
      for(const [key,n] of Object.entries(goal.minimums))panel.append(el('p',game.labels[key]+'　'+game.values[key]+' / '+n));
      if(goal.discovery)panel.append(el('p',goal.discovery+(goal.discovered?' · 已完成':' · 待完成')));
    }
    const score=game.score;
    panel.append(el('p','目标推进 '+score.progress+'/40　行动后果 '+score.consequences+'/30　伏笔回收 '+score.closure+'/30'),
      el('p','第 '+game.earliestEndingRound+' 回合起，'+(goal?'全部目标达成':'剧情成熟度满 80 分')+'就写结局。第 '+game.limit+' 回合按实际进度收尾。'));
  }
  panel.append(el('h3','判定规则'),el('p','状态范围 0～100，每项每回合最多加减 '+game.rules.stepLimit+' 分。达到 '+game.rules.softAt+' 后再升或降至 '+(100-game.rules.softAt)+' 后再降时，变化减半。'),
    el('p','提前结束条件 · '+game.redLine));
}

export function dashboard(game,previous){
  const s=game.stage,last=game.turns.at(-1);
  const intro=button('',()=>casebook(game),'objective');
  const meta=el('small',s?'第'+('一二三四'[s.phase-1] ?? s.phase)+'幕　/　'+game.role:game.genre+'　/　'+game.role);
  const score=Object.values(game.score).reduce((a,b)=>a+b,0);
  intro.append(meta,el('h1',s?.title ?? game.title),el('span',game.ending || (s?.objective ?? game.goal?.title ?? game.premise)));
  const hud=button('',()=>casebook(game),'hud');
  hud.setAttribute('aria-label','查看状态与过关条件');
  const row=el('div',null,'hud-head');
  row.append(icon('compass'),el('span',s?'调查进度':'本局状态'),
    el('small',s?'证物 '+s.clues.length+' · 过关条件':game.goal?'查看目标与条件':'成熟度 '+score+' / 100'),icon('next'));
  const stats=el('div',null,'stats');
  for(const [key,label] of Object.entries(game.labels)){
    const value=game.values[key],delta=last?.rating?.delta?.[key];
    const item=el('div'),bar=el('i'),line=el('span');
    item.dataset.stat=key;
    const target=s?.thresholds.find(t=>t.key===key);
    if(target){
      bar.style.setProperty('--target',(target.min ?? target.max)+'%');
      bar.className='target';
      item.title=label+(target.min!=null?' ≥ '+target.min:' ≤ '+target.max);
    }
    line.append(el('span',label));
    if(delta)line.append(el('em',(delta>0?'+':'')+delta));
    line.append(el('b',String(value)));
    bar.style.setProperty('--from',String(previous?.values[key] ?? value)+'%');
    bar.style.setProperty('--to',value+'%');
    item.append(line,bar);
    stats.append(item);
  }
  hud.append(row,stats);
  return [intro,hud];
}
