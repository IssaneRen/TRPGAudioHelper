import {readFileSync} from 'node:fs'
import {validate} from '../src/library.js'
import {duration} from '../src/timing.js'
const s=JSON.parse(readFileSync(process.argv[2],'utf8'))
const map=s.format==='map'
const c={name:'本机校验',format:s.format,bpm:Number(process.argv[3]??(map?106:128)),music:'silent',
  header:'',footer:'',scripts:[s],tiers:map?[{min:0,color:'#007700',icon:'●',label:'预览',music:'silent',effect:'none'}]:[]}
validate(c)
if (s.segments.some(e=>!e.source.trim())) throw Error('请为每个段落标注出处')
console.log(s.name,s.segments.length+' 段',duration(c,s).toFixed(3)+' 秒')
