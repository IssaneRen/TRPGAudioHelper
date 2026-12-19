import {el} from './journal.js';

// Preview and the committed chapter share one text node, even when the gateway
// batches a verified sentence into a single delta.
export function typesetter(){
  const prose=el('p',null,'prose');
  const line=document.createTextNode('');
  prose.append(line);
  let frame,full='',last=0,instant=false;
  function reveal(){
    cancelAnimationFrame(frame);frame=null;
    line.data=full;
    delete prose.dataset.rest;
    prose.classList.remove('revealing');
  }
  function tick(time){
    const remaining=full.length-line.length;
    // Timestamps use the page's time origin, even for chapters opened much later.
    const step=last ? Math.max(1,Math.min(5,Math.floor((time-last)/18))) : 1;
    if(!last || time-last>=17){
      let end=line.length+Math.max(step,Math.ceil(remaining/32));
      if(/[\uD800-\uDBFF]/.test(full[end-1]))end++;
      line.appendData(full.slice(line.length,end));
      prose.dataset.rest=full.slice(line.length);
      last=time;
    }
    if(line.length<full.length)frame=requestAnimationFrame(tick);
    else reveal();
  }
  function write(text){
    full=text.replace(/\n\s*\n/g,'\n');
    if(!full.startsWith(line.data))line.data='';
    if(instant || !text || matchMedia('(prefers-reduced-motion: reduce)').matches){reveal();return;}
    if(line.length<full.length)prose.dataset.rest=full.slice(line.length);
    if(!frame && line.length<full.length){
      last=0;
      prose.classList.add('revealing');
      frame=requestAnimationFrame(tick);
    }
  }
  prose.onclick=()=>{instant=true;reveal();};
  return {prose,write,reveal,dispose:()=>cancelAnimationFrame(frame)};
}

export function waiting(action,labelText){
  const panel=el('div',null,'waiting'),time=el('small');
  const label=el('span',labelText);
  label.setAttribute('role','status');
  const intent=el('p',action,'action');
  panel.append(intent,label,time);
  const started=performance.now();
  const timer=setInterval(()=>{time.textContent=Math.floor((performance.now()-started)/1000)+' 秒';},1000);
  return {panel,intent,stop(){clearInterval(timer);panel.remove();}};
}
