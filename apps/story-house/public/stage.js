import {artwork} from './covers.js';
import {el,link} from './journal.js';
import {button,dialog,icon,tool,toolbar} from './controls.js';
import {casebook,dashboard,sceneImage,showHistory,switchImage} from './scenes.js';
import {typesetter,waiting} from './writing.js';
import {sound} from './sound.js';

export function openStory(root,play,load){
  const page=el('article',null,'stage'),scene=el('section',null,'scene'),image=el('div',null,'still');
  const desk=el('section',null,'desk'),story=el('div',null,'story'),notice=el('div',null,'notice');
  notice.setAttribute('role','status');
  scene.append(image);
  desk.append(story,notice);
  page.append(scene,desk);
  root.replaceChildren(page);
  let game,providers,provider,writer,draft,wait,buffer,requestId,settingsButton;
  let busy=false;
  function act(fields){
    if(!busy)void play(game,provider,fields);
  }
  function settings(){
    const panel=dialog('本局设置','options');
    const label=el('label','续写作者'),models=el('select');
    label.htmlFor=models.id='story-model';
    for(const option of providers){
      const item=el('option',option.label+(option.enabled?'':'（未配置）'));
      item.value=option.id;item.disabled=!option.enabled;
      models.append(item);
    }
    models.value=provider;
    models.onchange=()=>{provider=models.value;};
    panel.append(label,models,el('p','存档随回合自动保存。切换作者会在下一次行动或重写时生效。'));
    const saves=link('我的存档','./records.html');
    panel.append(saves);
    if(game.runCount)panel.append(link('切换本剧存档（'+game.runCount+' 局）','./records.html?story='+game.id));
    function command(title,fields,warning){
      panel.append(button(title,()=>{
        if(warning){
          const confirm=dialog(title);
          confirm.append(el('p',warning),button('确认',()=>{
            confirm.close();panel.close();act(fields);
          },'primary'));
        }else{panel.close();act(fields);}
      },'command'));
    }
    if(game.turns.length)command('重新生成此回合',{regenerate:game.turns.length},'沿用原行动，从本回合开始前的状态重算，成功后替换当前回合。');
    if(!game.ending)command('提前结束本局',{finish:true},game.stage?'现有案卷会封存，不再继续调查，本次不计为通关。':'根据当前进度写下结局，结束本局？');
    command(game.runCount?'新开一局':'开始第一局',{restart:true,requestId});
    panel.append(el('small','键盘 1、2、3 选择行动，4 自由输入，空格显示全文。'));
  }
  function actions(){
    const form=el('form',null,'actions');
    if(game.ending){
      const status={won:'调查完成',lost:'调查未果',closed:'案卷封存'};
      form.append(el('h2',status[game.stage?.outcome] ?? '全剧终'),
        button('回看全篇',()=>showHistory(game),'','book'),
        button('新开一局',()=>act({restart:true,requestId}),'primary','redo'));
      return form;
    }
    const proposed=game.turns.at(-1)?.choices ?? game.choices;
    const options=game.stage?proposed:[...new Set([...proposed,'先观察周围人的反应','追问刚才提到的细节','暂缓决定，核实手头的信息'])].slice(0,3);
    const choices=el('div',null,'choices');
    options.forEach((action,i)=>{
      const choice=button(action,()=>act({action}),'choice');
      choice.prepend(el('kbd','0'+(i+1)));
      choice.append(icon('next'));
      choice.style.setProperty('--index',i);
      choices.append(choice);
    });
    const custom=el('div',null,'custom'),input=el('textarea');
    input.id='action';input.maxLength=360;input.rows=1;input.required=true;
    input.placeholder='写下自己的行动……';
    input.setAttribute('aria-label','自定义行动');
    const send=tool('提交自定义行动',()=>form.requestSubmit(),'next','icon-only');
    send.disabled=true;
    input.oninput=()=>{
      send.disabled=!input.value.trim();
      input.style.height='auto';
      input.style.height=Math.min(152,input.scrollHeight)+'px';
    };
    input.onkeydown=e=>{
      if(e.key==='Enter' && !e.isComposing && !e.shiftKey){
        e.preventDefault();form.requestSubmit();
      }
    };
    form.onsubmit=e=>{
      e.preventDefault();
      if(input.value.trim())act({action:input.value.trim()});
    };
    custom.append(icon('pen'),input,send);
    form.append(choices,custom);
    return form;
  }
  function keys(e){
    if(e.isComposing || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || document.querySelector('dialog[open]') ||
      e.target.closest('input,textarea,select,[contenteditable]'))return;
    if(e.code==='Space' && !e.target.closest('button,a')){
      e.preventDefault();(draft ?? writer)?.reveal();
    }
    if(busy)return;
    if(/^[123]$/.test(e.key))story.querySelectorAll('.choice')[Number(e.key)-1]?.click();
    if(e.key==='4')story.querySelector('textarea')?.focus();
  }
  document.addEventListener('keydown',keys);
  function render(next,models,settled){
    const previous=game;
    const before=previous?.stage?.clues.length ?? 0;
    const last=next.turns.at(-1);
    const n=next.turns.length;
    const s=next.stage;
    game=next;
    providers=models;
    provider=models.find(item=>item.enabled && item.id===game.provider)?.id ?? models.find(item=>item.enabled)?.id;
    requestId=crypto.randomUUID();
    wait?.stop();
    busy=false;
    notice.replaceChildren();
    desk.removeAttribute('aria-busy');
    story.hidden=false;
    writer?.dispose();
    writer=draft ?? typesetter();draft=null;
    const text=last?.text ?? game.opening;
    writer.write(text);
    if(!settled && n)writer.reveal();
    settingsButton=tool('设置',settings,'sliders','icon-only');
    toolbar(game,tool(s?'案卷':'规则',()=>casebook(game),s?'clue':'compass'),
      tool('回看',()=>showHistory(game),'book'),settingsButton);
    scene.classList.toggle('abstract',game.id!=='ferry-clock' && !artwork(game.id));
    scene.replaceChildren(image,sceneImage(game,image),...dashboard(game,previous));
    sound.scene(game.id,s?.scene ?? '');
    const found=s?.clues.length>before && settled;
    if(settled)sound.effect(s?.outcome==='won'?'win':s?.outcome==='lost'?'lose':found?'clue':'turn');
    const meta=el('div',null,'turn-meta');
    meta.append(el('small',(game.number?'第 '+game.number+' 局　/　':'')+(n?'回合 '+String(n).padStart(2,'0')+' / '+game.limit:'序章　/　'+game.genre)));
    const passage=el('div',null,'passage');
    if(last)passage.append(el('p',last.action,'action'));
    passage.append(writer.prose);
    if(last?.rating && !game.ending){
      const feedback=button(last.rating.reason,()=>casebook(game),'feedback',found?null:'compass');
      if(found)feedback.prepend(el('b','新证物 · '+s.clues.at(-1).label));
      passage.append(feedback);
    }
    story.replaceChildren(meta,passage,actions());
    if(!settled || !n || !buffer)window.scrollTo(0,0);
    else if(passage.getBoundingClientRect().bottom<0)window.scrollTo(0,0);
  }
  function previewScene(key){
    if(!game.stage || game.id!=='ferry-clock')return;
    switchImage(image,key);
    sound.scene(game.id,key);
  }
  function begin(fields){
    busy=true;
    writer.reveal();
    buffer='';
    settingsButton.disabled=true;
    notice.replaceChildren();
    desk.setAttribute('aria-busy','true');
    const action=fields.restart?'正在打开新的一局':fields.action ?? game.turns[fields.regenerate-1]?.action ?? '在这里为故事收尾';
    wait=waiting(action,fields.restart?'正在开局':game.stage?'正在核对案卷':'正在续写');
    desk.prepend(wait.panel);
    story.hidden=true;
    window.scrollTo(0,0);
    if(fields.restart)return;
    draft=typesetter();
    return event=>{
      if(!draft)return;
      if(event.type==='reset'){buffer='';draft.write('');previewScene(game.stage?.scene);return;}
      if(event.scene)previewScene(event.scene);
      if(!event.text)return;
      if(!buffer){
        wait.intent.after(draft.prose);
      }
      buffer+=event.text;
      draft.write(buffer);
    };
  }
  function failed(err,retry){
    busy=false;
    previewScene(game.stage?.scene);
    wait?.stop();
    story.hidden=false;
    desk.removeAttribute('aria-busy');
    settingsButton.disabled=false;
    const message=el('p',err.message);
    notice.replaceChildren(message);
    if(buffer && draft){
      draft.reveal();
      const partial=el('details');
      partial.append(el('summary','查看未保存的草稿'),draft.prose);
      notice.append(partial);
    }
    draft?.dispose();draft=null;
    if(err.status===409)notice.append(button('刷新进度',load));
    else if(err.status!==400)notice.append(button('重新生成本次对话',retry,'','redo'));
    message.scrollIntoView({block:'nearest'});
  }
  return {render,begin,failed,author:()=>provider,dispose(){
    busy=true;draft?.dispose();writer?.dispose();wait?.stop();document.removeEventListener('keydown',keys);
  }};
}
