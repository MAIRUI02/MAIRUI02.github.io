import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {load} from 'cheerio'
import {deleteExistingWork,readWorksArray,writeWorksArray,refreshCelebrityCounts} from './admin-service.js'

const root=path.dirname(fileURLToPath(import.meta.url))
const file=name=>path.join(root,name)
const read=name=>fs.readFileSync(file(name),'utf8')
const json=name=>JSON.parse(read(name))
const save=(name,value)=>fs.writeFileSync(file(name),JSON.stringify(value,null,2)+'\n')
const bin='studio-trash.json'
const maps=['new-cover-mapping.json','cover-overrides.json','repo-mapping.json']
export const trash=()=>fs.existsSync(file(bin))?json(bin):{}
export function recycle(id,revision){
  const works=readWorksArray(), position=works.findIndex(w=>w.id===id)
  if(!/^work-\d+$/.test(id)||position<0)throw Error('作品不存在')
  const archived=trash()
  if(archived[id])throw Error('回收站中已有同编号作品')
  const html=read('works/'+id+'.html')
  const placements=[]
  for(const name of fs.readdirSync(root).filter(n=>n.endsWith('.html')&&n!=='studio.html')){
    const page=read(name)
    if(!page.includes('works/'+id+'.html'))continue
    const $=load(page)
    $('a[href="works/'+id+'.html"]').each((_,a)=>{
      const card=$(a).closest('.card'), node=card.length?card:$(a)
      let parent=node.parent(),parts=[]
      while(parent.length && parent[0].type!=='root'){
        if(parent.attr('id')&&/^[\w-]+$/.test(parent.attr('id'))){parts.unshift('#'+parent.attr('id'));break}
        parts.unshift(parent[0].name+':nth-child('+(parent.index()+1)+')')
        parent=parent.parent()
      }
      placements.push({name,selector:parts.join(' > '),at:node.index(),html:$.html(node)})
    })
  }
  if(!revision)fs.writeFileSync(file('.studio-'+id+'.backup'),html)
  archived[id]={work:works[position],position,revision,placements,time:Date.now(),maps:maps.map(name=>json(name)[id]??null)}
  save(bin,archived)
  return deleteExistingWork(id,true)
}
export function recover(id,restore,remoteHtml){
  const archived=trash(), entry=archived[id]
  if(!/^work-\d+$/.test(id)||!entry)throw Error('回收站没有此作品')
  const backup='.studio-'+id+'.backup'
  const works=readWorksArray()
  if(works.some(w=>w.id===id))throw Error('编号已被使用，未覆盖现有作品')
  if(restore){
    const html=remoteHtml||read(backup)
    if(!html.includes('work-head'))throw Error('无法读取原详情页')
    const pages=new Map()
    for(const {name,selector,at,html:fragment} of entry.placements){
      if(!/^[\w.-]+\.html$/.test(name))throw Error('页面路径不正确')
      if(!pages.has(name))pages.set(name,load(read(name)))
      const $=pages.get(name),parent=$(selector)
      if(parent.length!==1)throw Error(name+' 的原栏目已变化，未恢复，请先核对页面')
      const next=parent.children().eq(at)
      if(next.length)next.before(fragment)
      else parent.append(fragment)
    }
    works.splice(entry.position,0,entry.work)
    fs.writeFileSync(file('works/'+id+'.html'),html)
    maps.forEach((name,i)=>{
      if(entry.maps[i]!==null)save(name,{...json(name),[id]:entry.maps[i]})
    })
    for(const [name,$] of pages){
      $('h2').each((_,el)=>{if(/^\d+\s*部作品[，,]\s*等待被翻阅$/.test($(el).text().trim()))$(el).text(works.length+' 部作品，等待被翻阅')})
      $('script:not([src])').each((_,el)=>{
        const m=($(el).html()||'').match(/^\s*window\.(WORKS|WORKS_DATA)\s*=\s*(\[[\s\S]*\]);?\s*$/)
        if(!m)return
        const items=JSON.parse(m[2])
        if(!items.some(w=>w.id===id)&&items.length===works.length-1)
          $(el).text('window.'+m[1]+'='+JSON.stringify(works).replace(/</g,'\\u003c')+';')
      })
      fs.writeFileSync(file(name),$.html())
    }
    writeWorksArray(works)
    refreshCelebrityCounts()
  }
  if(!entry.revision && fs.existsSync(file(backup)))fs.unlinkSync(file(backup))
  delete archived[id]
  save(bin,archived)
  return {success:true}
}
