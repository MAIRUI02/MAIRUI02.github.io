import {trash,recycle,recover} from '../../studio-trash.js'
import {summarize} from '../../studio-index.js'
import {load as parse} from 'cheerio'
import {generateWorkDetailHtml} from '../../admin-service.js'
import {renderDetail} from '../../studio-editor-service.js'
import { files, changes } from './memory.js'
import { readWorksArray, getNextWorkId, createNewWork } from '../../admin-service.js'
import { readEditableWork, editExistingWork, readTagLibrary, saveTag } from '../../studio-editor-service.js'
import { safeRepo } from '../../repo-html.js'

const repo = 'https://api.github.com/repos/MAIRUI02/MAIRUI02.github.io'
let token, head, tree, pages, busy = false
const conflict = '网站已有其他更新，请先复制草稿，刷新后重新登录。'
async function api(path, method='GET', body, raw=false) {
  const res = await fetch(repo + path, {
    method, cache:'no-store', redirect:'error', credentials:'omit',
    headers: {Authorization:'Bearer ' + token, Accept:raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'Content-Type':'application/json'},
    body:JSON.stringify(body)
  })
  if (res.status===401) throw Object.assign(Error('令牌无效或已过期，请重新登录。'),{invalidCredential:true})
  if (!res.ok) throw Error([409,422].includes(res.status) ? conflict :
    'GitHub 请求失败（' + res.status + '），请检查令牌有效期和仓库内容读写权限。')
  return raw ? res.text() : res.json()
}
async function load(names) {
  await Promise.all(names.filter(n => !files.has(n)).map(async n => {
    files.set(n, await api('/contents/' + n + '?ref=' + head, 'GET', undefined, true))
  }))
}
async function login(key) {
  if (location.protocol !== 'https:') throw Error('请使用 HTTPS 打开工作台。')
  token = key
  if (!(await api('')).permissions?.push) throw Error('请使用有该仓库写入权限的馆主账号。')
  files.clear()
  const commit = await api('/commits/main')
  head = commit.sha
  tree = commit.commit.tree.sha
  const root = await api('/git/trees/' + tree)
  pages = root.tree.map(item => item.path).filter(n => n.endsWith('.html') && n !== 'studio.html')
  await load(['studio-trash.json','studio-index.json','works-data.js','studio-tags.json','new-cover-mapping.json','cover-overrides.json','repo-mapping.json'])
  if (!readWorksArray().length) throw Error('作品库读取失败，已停止编辑。')
  return {success:true, token:'online'}
}
async function publish() {
  const entries = []
  for (const [path,value] of changes) {
    if (files.get(path) === value) continue
    const sha = value === null ? null : (await api('/git/blobs','POST',typeof value === 'string'
      ? {content:value,encoding:'utf-8'} : {content:value.base64,encoding:'base64'})).sha
    entries.push({path, mode:'100644', type:'blob', sha})
  }
  if (!entries.length) return
  const next = await api('/git/trees','POST',{base_tree:tree, tree:entries})
  const commit = await api('/git/commits','POST',{message:'馆主工作台 · 更新阅读记录',tree:next.sha,parents:[head]})
  await api('/git/refs/heads/main','PATCH',{sha:commit.sha,force:false})
  head = commit.sha
  tree = next.sha
  for (const [path,value] of changes) value === null ? files.delete(path) : files.set(path,value)
}
function profile(method, data) {
  const page = files.get('profile.html')
  const start = '<!--curator-start-->', end = '<!--curator-end-->'
  const i = page.indexOf(start), j = page.indexOf(end)
  if (i < 0 || j <= i || i !== page.lastIndexOf(start) || j !== page.lastIndexOf(end)) throw Error('无法定位馆主介绍')
  const offset = i + start.length
  const old = page.slice(offset,j)
  if (method === 'GET') return {html:old,revision:old}
  if (data.revision !== old) throw Error(conflict)
  const html = safeRepo(data.html)
  if (!html || html.includes(start) || html.includes(end)) throw Error('介绍内容无效')
  changes.set('profile.html',page.slice(0,offset)+html+page.slice(j))
  return {html,revision:html}
}
async function route(path,method,data) {
  if (path === 'login') return login(data.passcode)
  if (!token) throw Error('请重新登录')
  if (path === 'tags') return {tags:method === 'GET' ? readTagLibrary() : saveTag(data.tag)}
  if (path === 'profile') {
    await load(['profile.html'])
    return profile(method,data)
  }
  if (path === 'works' && method === 'GET') return {
    index:JSON.parse(files.get('studio-index.json')), works:readWorksArray(), nextId:getNextWorkId(),
    covers:JSON.parse(files.get('new-cover-mapping.json')),
    crops:JSON.parse(files.get('cover-overrides.json'))
  }
  if (path === 'works' && method === 'POST') {
    await load(['index.html','works.html','celebrity.html'])
    return createNewWork(data)
  }
  if(path==='batch'&&method==='POST'){
    for(const {id,patch} of data.items){
      const result=await route('works/'+id,'PUT',patch)
      if(!result.success)throw Error(id+' '+result.error)
    }
    return {success:true}
  }
  if(path==='trash')return {items:Object.values(trash()).map(({time,work})=>({time,id:work.id,name:work.name}))}
  const id = path.split('/')[1]
  if(path.startsWith('trash/') && /^work-\d+$/.test(id)){
    const item=trash()[id]
    if(!item)throw Error('记录不存在')
    if(method==='DELETE')return recover(id,false)
    if(method!=='POST')throw Error('操作不支持')
    await load(pages)
    const html=await api('/contents/works/'+id+'.html?ref='+item.revision,'GET',undefined,true)
    return recover(id,true,html)
  }
  if (!/^work-\d+$/.test(id) || !readWorksArray().some(w => w.id === id)) throw Error('找不到作品')
  await load(['works/'+id+'.html'])
  if (method === 'GET') return {success:true,work:readEditableWork(id)}
  await load(pages)
  return method === 'DELETE' ? recycle(id,head) : editExistingWork(id,data)
}
export async function request(url, options={}) {
  if (busy) return Response.json({error:'正在处理上一次操作，请稍后再试。'},{status:409})
  busy = true
  try {
    const result = await route(url.slice('/api/admin/'.length),options.method || 'GET',JSON.parse(options.body || '{}'))
    if (result.success !== false && changes.size) {
      const index=JSON.parse(files.get('studio-index.json'))
      for(const [name,html] of changes){
        const id=name.match(/^works\/(work-\d+)\.html$/)?.[1]
        if(!id) continue
        if(html===null) delete index[id]
        else index[id]={...summarize(html),edited:Date.now()}
      }
      const version=crypto.randomUUID()
      changes.set('studio-index.json',JSON.stringify(index,null,2))
      changes.set('studio-release.json',JSON.stringify({version}))
      await publish()
      result.release={version,head}
    }
    return Response.json(result,{status:result.success === false ? 400 : 200})
  } catch (err) {
    if (url.endsWith('/login')) token = ''
    return Response.json({error:err.message,invalidCredential:err.invalidCredential},{status:400})
  } finally {
    changes.clear()
    busy = false
  }
}


export function preview(data,html,cover) {
  const work={...data,id:'preview',generalRoles:data.characters}
  const page=html ? renderDetail(html,work,data,data,{}) : generateWorkDetailHtml(work,data)
  const $=parse(page)
  $('script,iframe,object,embed,base').remove()
  $('head').prepend('<base href="./works/">')
  $('link[href="retro.css"]').attr('href','../retro.css')
  $('a').removeAttr('href')
  const frame=$('.work-head .cover')
  if(cover){
    if(!frame.find('img').length) frame.empty().append('<img>')
    frame.removeClass('fallback').addClass('verified').find('img').attr('src',cover).attr('style',
      'object-position:'+data.cropX+'% '+data.cropY+'%;transform-origin:'+data.cropX+'% '+data.cropY+'%;transform:scale('+data.zoom/100+')')
  }else frame.empty().text('待补封面')
  return $.html()
}
export function source(id){return files.get('works/'+id+'.html')}
