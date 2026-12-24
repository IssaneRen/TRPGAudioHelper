import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ApiError, atGiftLimit, drawHint, request } from '../src/api.ts'

test('抽奖需要成员身份、开关、机会和至少一个别人的礼物',()=>{
  const mine={sender:{id:'me'}}
  const tree={canGive:true,drawing:true,chances:1,gifts:[mine,{sender:{id:'friend'}}]}
  assert.equal(drawHint(tree,'me'),'')
  assert.match(drawHint({...tree,canGive:false},'me'),/加入/)
  assert.match(drawHint({...tree,drawing:false},'me'),/等待/)
  assert.match(drawHint({...tree,chances:0},'me'),/挂上/)
  assert.match(drawHint({...tree,gifts:[mine]},'me'),/保留/)
  assert.match(drawHint({...tree,gifts:[]},'me'),/保留/)
})

test('送礼和抽取断线后重试沿用同一个操作编号及账号',async t=>{
  const calls=[]
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    calls.push([url,init.method,init.headers.get('X-Christmas-Account'),init.body])
    if(calls.length%2)throw new TypeError('disconnected')
    return Response.json({ok:true})
  })
  for(const action of ['gifts','draw']){
    const body={requestId:crypto.randomUUID()}
    assert.deepEqual(await request('/tree/'+action,'me',body,'POST'),{ok:true})
    assert.deepEqual(calls.at(-1),['/site-api/api/christmas/trees/tree/'+action,'POST','me',JSON.stringify(body)])
    assert.deepEqual(calls.at(-2),calls.at(-1))
  }
  assert.equal(calls.length,4)
})

test('拒绝访问时保留错误提示，未经标识的创建请求不自动重发',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',async()=>Response.json({error:'需要树主邀请'},{status:403}))
  await assert.rejects(request('/tree','me'),e=>e instanceof ApiError && e.status===403 && /邀请/.test(e.message))
  fetch.mock.mockImplementation(async()=>{throw new TypeError('disconnected')})
  await assert.rejects(request('','me',{theme:'gold'},'POST'),e=>e.status===0)
  assert.equal(fetch.mock.callCount(),2)
})

test('达到送礼上限仍能抽奖，已使用的机会需要先补挂',()=>{
  const tree={canGive:true,drawing:true,chances:1,gifts:[{sender:{id:'friend'}}],giftLimit:1,sentCount:1}
  assert.equal(atGiftLimit(tree),true)
  assert.equal(atGiftLimit({...tree,giftLimit:0,sentCount:0}),true)
  assert.equal(atGiftLimit({...tree,giftLimit:null}),false)
  assert.equal(drawHint(tree,'me'),'')
  assert.match(drawHint({...tree,chances:0},'me'),/上限/)
  assert.match(drawHint({...tree,chances:0,owed:1,sentCount:0},'me'),/补挂/)
})
