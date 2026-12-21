import {build} from 'esbuild'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import sharp from 'sharp'
import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import {example,examples,layout,draw} from '../web/poster.js'
import {validateCatalog} from '../web/materials.js'

execFileSync(process.execPath,['build.mjs'],{cwd:'..',stdio:'inherit'})
const dir='out/package', lib='../dist/library'
fs.rmSync(dir,{recursive:true,force:true})
fs.mkdirSync(dir+'/assets',{recursive:true})
for(const f of ['index.html','style.css','publish-bar.css','icons']) fs.cpSync(f,dir+'/'+f,{recursive:true})
await sharp('mascot.png').resize(144,144).webp({quality:91}).toFile(dir+'/icons/mascot.webp')
const all=JSON.parse(fs.readFileSync(lib+'/index.json'))
const required=new Set()
examples.forEach(group=>group.forEach(([, ,tiles])=>tiles.forEach(([id])=>required.add(id))))
const list=all.filter((m,i)=>i<149 || required.has(m.id))
const assets=validateCatalog(list)
const file=id=>dir+'/assets/'+id+'.webp'
for(const item of list) {
  const input=lib+'/'+item.id+'.jpg'
  await sharp(input).resize(380,380,{fit:'inside',withoutEnlargement:true}).webp({quality:76,effort:5}).toFile(file(item.id))
}
for(let mode=0;mode<examples.length;mode++) for(let index=0;index<examples[mode].length;index++) {
  const work=example(mode,index),plan=layout(work),canvas=createCanvas(plan.width,plan.height)
  const images=new Map()
  for(const m of work.items)images.set(m.id,await loadImage(file(m.id)))
  draw(canvas.getContext('2d'),work,plan,images,assets)
  const buffer=canvas.toBuffer('image/png')
  if(mode===0 && index<2)fs.writeFileSync('out/'+(index?'audrey':'klein')+'.png',buffer)
  await sharp(buffer).resize(315).webp({quality:80}).toFile(file('card-'+mode+'-'+index))
}
await build({entryPoints:['app.js'],outfile:dir+'/app.js',format:'iife',bundle:true,target:['es2017','chrome61'],minify:true,
  define:{CATALOG:JSON.stringify(list),REWARD_ENABLED:String(process.argv.includes('--reward'))}})
const archive='meme-maker.zip'
fs.rmSync('out/'+archive,{force:true})
execFileSync('zip',['-q','-X','-D','-r','../'+archive,'.'],{cwd:dir})
const size=fs.statSync('out/'+archive).size
console.log({size,images:list.length,templates:examples.flat().length})
if(size>10*1024*1024)throw Error('压缩包超限')
// 创服部署还会限制文件数量，官方离线审计脚本不检查此项。
const entries=execFileSync('unzip',['-Z1','out/'+archive],{encoding:'utf8'}).trim().split('\n')
if(entries.length>200) throw Error('创作平台最多接受 200 个文件，当前 '+entries.length+' 个')
