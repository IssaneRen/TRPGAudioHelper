export async function readTurn(response,onPreview) {
  const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer='';
  try {
    while(true) {
      const {value,done}=await reader.read();
      if(done)throw Error('连接中断，请刷新核对本回合进度。');
      buffer+=value;
      let end;
      while((end=buffer.indexOf('\n'))!==-1) {
        const event=JSON.parse(buffer.slice(0,end));buffer=buffer.slice(end+1);
        if(event.type==='error')throw Object.assign(Error(event.error),{status:event.status});
        if(event.type==='done')return event;
        if(event.type==='reset' || event.type==='delta')onPreview(event);
      }
    }
  } finally {await reader.cancel().catch(()=>{});reader.releaseLock();}
}
