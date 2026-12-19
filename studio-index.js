import {load} from 'cheerio'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const root=path.dirname(fileURLToPath(import.meta.url))
export function summarize(html) {
  const $=load(html), article=$('article.repo').first()
  article.children('.kicker,h1').first().remove()
  article.children('h1').first().remove()
  const text=article.text().replace(/\s/g,'').replace(/这部作品暂未导出详细Repo[^。]*。?|馆主正在整理这部作品的深度Repo[^…]*…/g,'')
  return {
    hasNotes:!!(article.find('img,video,audio').length || text.length),
    playStatus:$('.facts dt').filter((_,e)=>$(e).text().trim()==='游玩状态').next('dd').text().trim()
  }
}
export function localIndex(works) {
  return Object.fromEntries(works.map(({id})=>{
    const file=path.join(root,'works',id+'.html')
    return [id,fs.existsSync(file)?summarize(fs.readFileSync(file,'utf8')):{}]
  }))
}
