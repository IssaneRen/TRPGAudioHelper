import { weeklyMonths } from './weekly-months.js'

const sourceHosts = new Set(['segmentfault.com','www.gcssloop.com','www.gov.cn','app.www.gov.cn','www.xiongan.gov.cn'])

export function sourcePage(article) {
  const issue = /^ruanyf-weekly-(\d+)$/.exec(article.id)
  // 作者目录里的这一期使用 weely 拼写。
  if (issue?.[1]==='261') return {url:'https://www.ruanyifeng.com/blog/2023/07/weely-issue-261.html',label:'作者原页', external:true}
  if (issue && weeklyMonths[Number(issue[1])]) {
    return {url:'https://www.ruanyifeng.com/blog/'+weeklyMonths[Number(issue[1])]+'/weekly-issue-'+issue[1]+'.html', label:'作者原页', external:true}
  }
  const linux = /^linux-cn-(\d+)$/.exec(article.id)
  if (linux) return {url:'https://linuxcn.bwsl.wang/article-'+linux[1]+'-1.html', label:'社区镜像'}
  if (article.bodySource && sourceHosts.has(new URL(article.bodySource).hostname)) {
    return {url:article.bodySource, label:'来源原页'}
  }
  return null
}

let layouts
export function readLayouts() {
  layouts ??= fetch(new URL('./article-layout.json',import.meta.url)).then(r=>{
    if(!r.ok) throw Error('排版信息暂不可用')
    return r.json()
  }).catch(()=>{layouts=null;return {}})
  return layouts
}

function illustration(image) {
  const figure=document.createElement('figure'), link=document.createElement('a'), img=new Image()
  let url=new URL(image.url)
  if(url.hostname==='linux.cn' && url.pathname.startsWith('/data/attachment/')) url.hostname='linuxcn.bwsl.wang'
  if(!['http:','https:'].includes(url.protocol)) return figure
  url.protocol='https:'
  link.href=url.href;link.target='_blank';link.rel='noopener noreferrer'
  img.referrerPolicy='no-referrer';img.loading='lazy';img.decoding='async'
  img.alt=image.alt && image.alt!=='原图'?image.alt:'文章插图'
  img.onerror=()=>{link.textContent='查看来源图片 ↗'}
  img.src=url.href;link.append(img);figure.append(link)
  if(image.alt && image.alt!=='原图'){
    const caption=document.createElement('figcaption');caption.textContent=image.alt;figure.append(caption)
  }
  return figure
}

export function annotatedBody(container, article, layout={}) {
  const fragment=document.createDocumentFragment(),tags=new Map(),images=new Map()
  for(const tag of ['h1','h2','h3','h4','pre','blockquote','li','ul','ol','table']){
    for(const index of layout[tag]||[])tags.set(index,tag)
  }
  for(const [i,image] of (article.illustrations||[]).entries()){
    const after=layout.imagePositions?.[i]??image.after_paragraph
    if(!images.has(after))images.set(after,[])
    images.get(after).push(image)
  }
  const appendImages=n=>{for(const img of images.get(n)||[])fragment.append(illustration(img))}
  appendImages(0)
  for(const [i,t] of (article.paragraphs||[]).entries()){
    const tag=tags.get(i)
    const block=document.createElement(({h1:'h2',li:'p',ul:'p',ol:'p',table:'pre'})[tag]||tag||'p')
    if(tag==='li')block.className='list-item'
    block.dataset.index=i
    let cursor=0
    for(const [start,length,href] of article.inlineLinks?.[i]||[]){
      block.append(t.slice(cursor,start))
      const a=document.createElement('a');a.textContent=t.slice(start,start+length);a.href=href;a.target='_blank';a.rel='noopener noreferrer';block.append(a)
      cursor=start+length
    }
    block.append(t.slice(cursor));fragment.append(block);appendImages(i+1)
  }
  container.replaceChildren(fragment)
}
