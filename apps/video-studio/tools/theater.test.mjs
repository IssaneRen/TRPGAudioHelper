import {test} from 'node:test'
import assert from 'node:assert/strict'
import {pose,addKey,project,checkedTracks,paint,lastFrame,frameAt} from '../src/theater/timeline.js'

const start = {frame:3,visible:true,x:.2,y:.3,size:.2}
const end = {frame:13,visible:true,x:.8,y:.9,size:.4}
const source = {width:540,height:960,bytes:10,duration:1}
const tracks = [{name:'A',src:'data:image/png;base64,QQ==',keys:[start,end],image:{width:50,height:100}}]

test('Integer timebase clamps the final frame; editing the same frame replaces its key',()=>{
  assert.equal(lastFrame(1),29)
  assert.equal(frameAt(1,1),29)
  assert.equal(frameAt(17/30,1),17)
  const keys = addKey([end],start)
  assert.deepEqual(keys,[start,end])
  const moved = {...start,x:.7}
  assert.deepEqual(addKey(keys,moved),[moved,end])
  assert.deepEqual(keys,[start,end])
})

test('Position and size interpolate in both seek directions; cuts never crossfade',()=>{
  const keys = [start,end]
  assert.equal(pose(keys,20),end)
  assert.equal(pose(keys,2),null)
  const middle = pose(keys,8)
  assert.equal(middle.x,.5)
  assert.ok(Math.abs(middle.y-.6)<1e-9 && Math.abs(middle.size-.3)<1e-9)
  const cut = addKey(keys,{...start,frame:7,visible:false})
  assert.equal(pose(cut,6),start)
  assert.equal(pose(cut,7),null)
  assert.equal(pose(cut,12),null)
  assert.equal(pose(cut,13),end)
})

test('Project reopens without browser objects and rejects external image URLs, malformed tracks or wrong clips',()=>{
  const data = JSON.parse(JSON.stringify(project(source,tracks)))
  assert.ok(!('image' in data.tracks[0]))
  assert.deepEqual(checkedTracks(data,source),data.tracks)
  assert.throws(()=>checkedTracks(data,{...source,bytes:11}),/原视频/)
  for (const override of [{src:'https://example.org/image.png'},{keys:[end,start]},
    {keys:[start,start]},{keys:[{...start,x:NaN}]},{keys:[{...start,frame:30}]}]) {
    assert.throws(()=>checkedTracks({...data,tracks:[{...data.tracks[0],...override}]},source))
  }
})

test('The preview and export draw multiple layers using the short edge, with no marker artifacts',()=>{
  const calls = []
  const ctx = {canvas:{width:1080,height:1440},clearRect(){},drawImage:(...args)=>calls.push(args)}
  paint(ctx,'original',[...tracks,...tracks],3)
  assert.deepEqual(calls[0],['original',0,0,1080,1440])
  assert.deepEqual(calls[1],[tracks[0].image,162,324,108,216])
  assert.deepEqual(calls[2],calls[1])
})
