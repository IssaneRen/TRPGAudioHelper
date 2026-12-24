import test from 'node:test'
import assert from 'node:assert/strict'
import {captionLinks,matchFiles,validImage,timecode,validateBoard} from '../src/storyboard.js'

const shot={start:0,end:24,title:'窗外',kind:'远景',visual:'雨',role:'开场',notes:'',edit:'',image:'001.jpg'}
const doc={id:'test',name:'习作',fps:24,shots:[shot,{...shot,start:24,end:72,image:'002.jpg'}],
  captions:[{start:0,end:24,summary:'清晨',text:''},{start:18,end:42,summary:'交叠',text:''}]}

test('交界帧不重复，跨切点字幕始终对应同一条可编辑记录',()=>{
  assert.equal(timecode(24,24),'00:01.000')
  assert.equal(timecode(2192,24),'01:31.333')
  assert.deepEqual(captionLinks(doc),[[{index:0,first:0,last:0},{index:1,first:0,last:1}],[{index:1,first:0,last:1}]])
})
test('文件名只取本机名称，切换目录或重选同名图片无需改稿',()=>{
  const original=new File(['first'],'001.JPG'), replacement=new File(['second'],'001.jpg')
  assert.equal(matchFiles([original]).get('001.jpg'),original)
  assert.equal(matchFiles([replacement]).get('001.jpg'),replacement)
  assert.equal(matchFiles([original,replacement]).get('001.jpg'),null)
  assert.equal(matchFiles([new File([],'图一.png')]).size,1)
  assert.equal(matchFiles([new File([],'draft.json')]).size,0)
  assert.equal(validateBoard(doc),doc)
  assert.doesNotMatch(JSON.stringify(doc),/first|second|data:|blob:/)
})
test('拒绝路径、网址、内嵌图片、意外字段和不连续帧',()=>{
  for(const image of ['file:///a.jpg','../a.jpg','folder\\a.png','data:image/png;base64,AA==','https://example.org/a.jpg','a.svg','foo.png ']){
    assert.equal(validImage(image),false)
    assert.throws(()=>validateBoard({...doc,shots:[{...shot,image}]}),/文件名/)
  }
  for(const patch of [{file:{}},{imageURI:'data:'},{start:1},{title:' '},{notes:'data:image/jpeg;base64,AA=='}]){
    assert.throws(()=>validateBoard({...doc,shots:[{...shot,...patch}]}))
  }
  assert.throws(()=>validateBoard({...doc,captions:[{...doc.captions[0],end:73}]}))
  assert.throws(()=>validateBoard({...doc,id:'../bad'}))
})
