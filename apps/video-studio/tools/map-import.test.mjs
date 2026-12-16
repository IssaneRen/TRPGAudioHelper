import test from 'node:test'
import assert from 'node:assert/strict'
import {convertMapDraft} from '../src/map-import.js'

const timing={bpm:120,firstBeat:0.25,introBeats:8,regionBeats:4,outroBeats:8}
const tiers=[{min:0,name:'低风险',bgm:'A',color:'#11aacc'}]
const region={name:'区域甲',score:0,at:[500,125],text:['甲','乙'],poly:[[0,0],[500,125],[1000,250]],ev:['v1:8']}
const script={id:'sample',title:'试稿',map:{kind:'free',w:1000,h:250},regions:[region]}
test('旧台本保留零分、来源、矩形底图的等比坐标与首拍偏移',()=>{
  const c=convertMapDraft({scripts:[script],tiers,timing})
  const s=c.scripts[0],e=s.segments[0]
  assert.equal(c.bpm,120)
  assert.equal(s.introBeats,8.5)
  assert.equal(e.value,0)
  assert.equal(e.source,'v1:8')
  assert.equal(e.text,'甲\n乙')
  assert.equal(e.y,500)
  assert.deepEqual(e.polygon,[[0,375],[500,500],[1000,625]])
})
test('未评分区域需确认，不能默认为零分',()=>{
  const data={scripts:[{...script,regions:[region,{...region,score:null}]}],tiers,timing}
  assert.throws(()=>convertMapDraft(data),/尚未评分/)
  const warnings=[]
  const c=convertMapDraft(data,{skipUnscored:true,warn:x=>warnings.push(x)})
  assert.equal(c.scripts[0].segments.length,1)
  assert.match(warnings[0],/跳过未评分/)
})
test('单份旧地图按实际拍号计算区域时长及尾声',()=>{
  const meta={title:'世界',bpm:100,firstBeat:0,introBeats:12,regionBeats:16,outroBeat:32,durationSec:24}
  const c=convertMapDraft({meta,ratings:tiers,custom:{},regions:[{...region,beat:12}]})
  const s=c.scripts[0]
  assert.equal(s.geo,'1925')
  assert.equal(s.outroBeats,8)
  assert.equal(s.segments[0].y,437.5)
  assert.equal(s.segments[0].beats,20)
})
