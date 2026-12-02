import {el,link,chapter} from './journal.js';
const stage=document.querySelector('#stage'), params=new URLSearchParams(location.search);
const all=params.get('scope')==='all', api='/site-api/api/story/';
function url(fields) {
  const q=new URLSearchParams(all ? {scope:'all'} : {});
  if(params.has('story'))q.set('story',params.get('story'));
  for(const [k,v] of Object.entries(fields)) q.set(k,v);
  return './records.html?'+q;
}
async function request(path,options={}) {
  const response=await fetch(api+path,{cache:'no-store',...options});
  if(response.status===401) throw Object.assign(Error('请先登录查看游玩记录。'),{login:true});
  if(response.status===403 && (all || params.has('rules'))) throw Object.assign(Error('需要管理员权限。'),{status:403});
  const data=await response.json();
  if(!response.ok) throw Object.assign(Error(data.error || '读取失败，请重试。'),{status:response.status});
  return data;
}
function settings(items) {
  const form=el('form',null,'rules-editor'), select=el('select'), status=el('p');
  const limit=el('input'),soft=el('input'),dimensions=el('textarea');
  dimensions.rows=17;dimensions.required=true;dimensions.spellcheck=false;
  function field(text,input,min,max) {
    const label=el('label',text);
    if(min) {input.type='number';input.min=min;input.max=max;input.required=true;}
    label.append(input);return label;
  }
  for(const item of items){const o=el('option',item.title);o.value=item.id;select.append(o);}
  const populate=()=>{const item=items[select.selectedIndex];limit.value=item.stepLimit;soft.value=item.softAt;dimensions.value=JSON.stringify(item.dimensions,null,2);status.textContent='';};
  select.onchange=populate;populate();
  const save=el('button','保存规则','cta');status.setAttribute('role','status');
  form.append(field('剧本',select),field('评分维度 JSON',dimensions),
    el('p','可配置 1～8 项。label 是显示名，initial 是 0～100 的初始值，meaning 写分数的含义，scale 写哪些行动加分、减分或保持。保存后，下一次生成会使用这些说明。'),
    el('p','保留 key 可以延续旧局的分数。新增项从初始值开始，删除项仍可在历史回合查看。'),
    field('每项每回合最多加减几分（1～4）',limit,1,4),
    field('高分缓冲起点（65～90）',soft,65,90),el('p','例如填 80，当前值达到 80 后继续上涨、或降到 20 后继续下跌时，变化减半并向上取整。修改从下一次提交起生效。'),
    save,status);
  form.onsubmit=async e=>{
    e.preventDefault();const item=items[select.selectedIndex];save.disabled=true;select.disabled=true;
    let parsed;
    try {parsed=JSON.parse(dimensions.value);}
    catch {status.textContent='JSON 格式有误，请检查括号、逗号和双引号。';dimensions.focus();save.disabled=false;select.disabled=false;return;}
    try {Object.assign(item,await request('rules',{method:'POST',headers:{'Content-Type':'application/json','X-Story-Settings':'1'},body:JSON.stringify({story:item.id,stepLimit:Number(limit.value),softAt:Number(soft.value),dimensions:parsed})}));if(editor?.form===form)editor.snapshot=JSON.stringify(items);populate();status.textContent='规则已保存';}
    catch(err){if(err.login || err.status===403)void load();else status.textContent=err.message;}finally{save.disabled=false;select.disabled=false;}
  };
  return form;
}
let generation=0;
let editor;
async function load(){
  const version=++generation;
  stage.replaceChildren(el('p','正在读取……'));
  try {
    const rules=params.has('rules'), detail=params.has('run') || params.has('revision');
    const data=await request(rules?'rules':'records?'+params);
    if(version!==generation)return;
    const page=el('article',null,'reader'), index=Number(params.get('page')||1);
    page.append(el('h1',rules?'评分管理':detail?data.title:data.storyTitle?data.storyTitle+' · 存档':all?'全部游玩记录':'我的存档'));
    if(rules){
      const snapshot=JSON.stringify(data);
      if(editor?.snapshot!==snapshot)editor={snapshot,form:settings(data)};
      page.append(link('返回记录',url({})),editor.form);
    }
    else if(detail){
      page.append(link('← 返回记录',url({page:index})),el('p',data.owner+' · 第 '+data.number+' 局 · '+(data.turns.at(-1)?.ending?'已完结':'进行中'),'meta'),el('p',data.opening,'prose'));
      data.turns.forEach((turn,i)=>page.append(chapter(turn,i,data.labels)));
      if(!all)page.append(link(data.turns.at(-1)?.ending ? '打开本局 · 重新生成回合' : '继续这一局','./#'+data.story+'/'+data.runId));
    }else{
      if(params.has('story') && !all)page.append(link('返回剧本','./#'+encodeURIComponent(params.get('story'))));
      if(all)page.append(link('评分管理',url({rules:1})));
      if(!data.rows.length)page.append(el('p','暂无游玩记录。'),link('去剧本架','./'));
      for(const row of data.rows){
        const item=el('section',null,'entry'), state=row.ending?'已完结':row.rounds?'进行中':'待行动';
        item.append(link(row.title+' · 第 '+row.number+' 局',url({run:row.runId,page:data.page})),el('p',(all?row.owner+' · ':'')+row.rounds+' 回合 · '+state,'meta'));
        if(!all && !row.ending)item.append(link('继续这一局','./#'+row.story+'/'+row.runId));
        page.append(item);
      }
      const nav=el('nav',null,'story-actions');
      if(data.page>1)nav.append(link('上一页',url({page:data.page-1})));
      if(data.more)nav.append(link('下一页',url({page:data.page+1})));
      page.append(nav);
    }
    stage.replaceChildren(page);
  }catch(err){
    if(version!==generation)return;
    editor=undefined;
    stage.replaceChildren(el('p',err.message),err.login?link('登录并返回','/account?next='+encodeURIComponent(location.pathname+location.search)):link('我的存档','./records.html'));
  }
}
window.addEventListener('pagehide',()=>{generation++;editor=undefined;stage.replaceChildren();});
window.addEventListener('pageshow',load);
window.addEventListener('focus',load);
window.addEventListener('storage',event=>{
  if(!event.key || event.key==='ai-session-token'){editor=undefined;void load();}
});
