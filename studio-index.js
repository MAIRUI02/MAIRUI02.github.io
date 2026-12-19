import {load} from 'cheerio'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const root=path.dirname(fileURLToPath(import.meta.url))
export function summarize(html) {
  const $=load(html), article=$('article.repo').first()
  article.children('.kicker').first().remove()
  article.children('h1').first().remove()
  const text=article.text().replace(/\s/g,'').replace(/这部作品暂未导出详细Repo。?(?:以后可以在这里补充游玩感想与安利。)?|馆主正在整理这部作品的深度Repo[^…]*…/g,'')
  return {
    hasNotes:!!(article.find('img,video,audio').length || text.length),
    playStatus:$('.facts dt').filter((_,e)=>$(e).text().trim()==='游玩状态').next('dd').text().trim()
  }
}
const cache=new Map()
export function localIndex(works) {
  return Object.fromEntries(works.map(({id})=>{
    const file=path.join(root,'works',id+'.html')
    if(!fs.existsSync(file))return [id,{}]
    const mtime=fs.statSync(file).mtimeMs
    const old=cache.get(id)
    if(old?.mtime!==mtime)cache.set(id,{mtime,value:{...summarize(fs.readFileSync(file,'utf8')),...(old?{edited:mtime}:{})}})
    return [id,cache.get(id).value]
  }))
}
