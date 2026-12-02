export function el(tag,text,cls) {
  const node=document.createElement(tag);
  if(text) node.textContent=text;
  if(cls) node.className=cls;
  return node;
}
export function link(text,href) {
  const a=el('a',text);a.href=href;return a;
}
export function meters(labels,values,delta) {
  const panel=el('div',null,'meters');
  for(const [axis,label] of Object.entries(labels)) {
    const cell=el('div'), n=values[axis], d=delta?.[axis];
    const value=el('strong',String(n)+(d===undefined ? '' : '（'+(d>0?'+':'')+d+'）'));
    const bar=el('meter');bar.min=0;bar.max=100;bar.value=n;bar.setAttribute('aria-label',label);
    cell.append(el('small',label),value,bar);panel.append(cell);
  }
  return panel;
}
export function chapter(turn,i,labels) {
  const entry=el('section',null,'entry');
  const when=turn.at ? ' · '+new Date(turn.at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}) : '';
  entry.append(el('small','第 '+(i+1)+' 回合'+when),el('p','你决定：'+turn.action,'action'),el('p',turn.text,'prose'));
  if(turn.rating) {
    entry.append(meters(turn.rating.labels ?? labels,turn.rating.values,turn.rating.delta),
      el('p',(turn.rating.retrospective?'历史补评 · ':'本轮判定 · ')+turn.rating.reason,'judgment'));
  }
  return entry;
}
