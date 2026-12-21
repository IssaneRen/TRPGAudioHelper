import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {album,version,pick,post} from './bridge.mjs'
const url='data:image/jpeg;base64,'+'a'.repeat(80)
const client=(v,api)=>({launchOptions:{miniToolEnv:{buildVersion:v}},miniTool:api})
const ok=async({filePath})=>{assert.equal(filePath,url);return {errMsg:'saveImageToPhotosAlbum:ok'}}
test('移除编译序号，异步读取版本，拒绝无效值',async()=>{
  assert.equal(await version(client(9589999)),9589)
  assert.equal(await version({miniTool:{getLaunchOptions:async()=>client(9590000).launchOptions}}),9590)
  assert.equal(await version({}),0)
})
test('先保存再提示，不调用赞赏，不向不支持的客户端显示入口',async()=>{
  let calls=0
  const api={saveImageToPhotosAlbum:ok,rewardAuthor:()=>calls++}
  assert.equal(await album(client(9533000,api),url,true),true)
  assert.equal(await album(client(9532999,api),url,true),false)
  assert.equal(await album(client(9570000,api),url,false),false)
  assert.equal(await album(client(9570000,{saveImageToPhotosAlbum:ok}),url,true),false)
  assert.equal(calls,0)
})
test('相册未授权、失败、无回执时不提示成功',async()=>{
  for(const saveImageToPhotosAlbum of [async()=>{throw Error('denied')},async()=>({errMsg:'fail'}),async()=>{}]){
    await assert.rejects(album(client(9590000,{saveImageToPhotosAlbum}),url,true))
  }
  await assert.rejects(album({},url,true))
})
test('新客户端使用单张原生选图，旧版用文件选择器，取消不重试',async()=>{
  let calls=0
  const fallback=()=>{calls++}
  const api={chooseMedia:async opts=>{
    assert.equal(opts.maxSelectCount,1)
    return {tempFiles:[{tempFilePath:'xhsfile://tmp/test.jpg'}]}
  }}
  assert.equal(await pick(client(9590000,api),fallback),'xhsfile://tmp/test.jpg')
  await pick(client(9589999,api),fallback,9589)
  await pick(client(9590000,{}),fallback)
  api.chooseMedia=async()=>{throw {errCode:10002}}
  await pick(client(9590000,api),fallback)
  api.chooseMedia=async()=>{throw Error('cancel')}
  await assert.rejects(pick(client(9590000,api),fallback))
  await assert.rejects(pick(client(null,api),fallback))
  assert.equal(calls,3)
})
test('仅带当前图片打开笔记编辑器',async()=>{
  let params
  await post(client(9600000,{postNote:async arg=>params=arg}),url)
  assert.deepEqual(params,{mediaInfo:{image_resources:[{url}]}})
})
test('入口、脚本和样式无外部链接、远程开关与网页全屏调用',()=>{
  for(const f of ['index.html','app.js','style.css','publish-bar.css']){
    const body=fs.readFileSync('out/package/'+f,'utf8')
    assert.doesNotMatch(body,/https?:\/\/|requestFullscreen|issane\.cn|\bfetch\(|XMLHttpRequest|window\.open/)
  }
})
