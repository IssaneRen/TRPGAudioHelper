import {readFileSync, writeFileSync} from 'node:fs'
import {parseArgs} from 'node:util'
import {convertMapDraft} from '../src/map-import.js'

const {values,positionals:[input,output]}=parseArgs({allowPositionals:true,options:{
  id:{type:'string'},geo:{type:'string'},single:{type:'boolean'},'skip-unscored':{type:'boolean'}
}})
if (!input||!output) throw Error('node tools/map-convert.mjs 旧台本.json 新文件.json [--id 脚本ID] [--single] [--geo 1925] [--skip-unscored]')
const config=convertMapDraft(JSON.parse(readFileSync(input,'utf8')),{
  id:values.id,geo:values.geo,skipUnscored:values['skip-unscored'],warn:console.warn
})
if (values.single && config.scripts.length!==1) throw Error('单份导出请用 --id 选择一个脚本')
const data=values.single ? {format:'map',...config.scripts[0]} : config
writeFileSync(output,JSON.stringify(data,null,2)+'\n',{flag:'wx'})
console.log(output,config.scripts.length+' 份脚本',config.bpm+' BPM')
