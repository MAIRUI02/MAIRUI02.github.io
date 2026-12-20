'use strict'
const fs=require('node:fs'),path=require('node:path')
const title=s=>(s.match(/《([^》]+)》/)?.[1]||s).trim()
const norm=s=>title(s).normalize('NFKC').toLowerCase().replace(/\s+/g,'')
const known=new Map([['人狼村之谜',648100],['洞石火',2738080]])
function readWorks(s){
  const works=JSON.parse(s.slice(s.indexOf('['),s.lastIndexOf(']')+1))
  return works.filter(w=>/^work-\d+$/.test(w.id)&&['橙光','Steam'].includes(w.platform)&&w.name&&w.name.length<150)
}
function accepted(url){
  const u=new URL(url)
  return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&
    ['pic.cgyouxi.com','plat.cgyouxi.com','shared.fastly.steamstatic.com','store.steampowered.com'].includes(u.hostname)
}
async function request(url){
  if(!accepted(url))throw Error('unexpected origin')
  const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(12000)})
  if(!res.ok)throw Error('HTTP '+res.status)
  return res
}
async function image(url){
  const res=await request(url)
  if(!/^image\/(jpeg|png|webp)\b/i.test(res.headers.get('content-type')||''))throw Error('not image')
  let size=0,parts=[]
  for await(const b of res.body){
    size+=b.length
    if(size>6000000)throw Error('large image')
    parts.push(b)
  }
  const b=Buffer.concat(parts)
  const ext=b[0]===255&&b[1]===216?'jpg':b.subarray(1,4).toString()==='PNG'?'png':b.subarray(8,12).toString()==='WEBP'?'webp':null
  if(!ext||size<1200)throw Error('invalid image')
  return {b,ext}
}
async function steam(name,input){
  const id=known.get(norm(name))
  const data=input?input:id?[{id,name}]:(await (await request('https://store.steampowered.com/api/storesearch/?term='+encodeURIComponent(name)+'&l=schinese&cc=jp')).json()).items
  return data.filter(x=>Number.isSafeInteger(x.id)&&norm(x.name)===norm(name)).slice(0,3).map(x=>{
    const base='https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/'+x.id+'/'
    return {name:x.name,app:x.id,urls:['library_600x900_2x.jpg','library_600x900.jpg','header.jpg'].map(v=>base+v)}
  })
}
async function orange(page,name,link){
  if(link?.kind==='game'){
    const r=await page.goto('https://www.66rpg.com/game/'+link.value,{waitUntil:'domcontentloaded',timeout:20000})
    if(!r.ok()||new URL(page.url()).hostname!=='www.66rpg.com')throw Error('unavailable work')
    const [game,author,type]=(await page.title()).split(/\s+\|\s+/)
    if(!game||!author||type!=='橙光作品')throw Error('not a public title')
    const found=await orange(page,game)
    return found.filter(c=>norm(c.author)===norm(author))
  }
  if(link?.kind==='orange-list'&&link.cards)return link.cards.filter(c=>norm(c.name)===norm(name))
  const query=link?.kind==='orange-list'?link.value:name
  const r=await page.goto('https://www.66rpg.com/search?wd='+encodeURIComponent(query),{waitUntil:'domcontentloaded',timeout:20000})
  if(!r.ok()||new URL(page.url()).hostname!=='www.66rpg.com')throw Error('search unavailable')
  await page.waitForSelector('.work-name',{timeout:11000})
  const cards=await page.locator('.work-name').evaluateAll(nodes=>nodes.map(el=>({
    name:el.innerText,author:el.parentElement.parentElement.querySelector('.bottom-author')?.innerText||'',
    urls:[el.parentElement.querySelector('.work-img img')?.src]
  })))
  if(link?.kind==='orange-list'){
    link.cards=[...new Map(cards.filter(c=>c.urls[0]).map(c=>[c.urls[0],c])).values()]
    return link.cards.filter(c=>norm(c.name)===norm(name)).slice(0,4)
  }
  const matches=cards.filter(c=>c.urls[0]&&norm(c.name)===norm(name))
  return [...new Map(matches.map(c=>[c.urls[0],c])).values()].slice(0,4)
}
async function run(){
  const works=readWorks(fs.readFileSync('works-data.js','utf8'))
  const mapping=JSON.parse(fs.readFileSync('new-cover-mapping.json','utf8'))
  const event=process.env.GITHUB_EVENT_NAME==='repository_dispatch'?JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,'utf8')).client_payload:null
  const initial=process.env.COVER_CHECK==='yes'
  const ids=new Set(event?.ids?.slice(0,24)||[])
  const link=event?.source
  if(link&&(!['game','orange-list','steam-list','app'].includes(link.kind)||typeof link.value!=='string'||!link.value.trim()||link.value.length>100||(['game','app'].includes(link.kind)&&!/^\d{1,10}$/.test(link.value))))throw Error('invalid source')
  const source=link?{kind:link.kind,value:link.value}:null
  const pending=event?works.filter(w=>ids.has(w.id)):works.filter(w=>w.platform==='Steam'||(initial&&norm(w.name)==='完结❤修仙学院有只妖')||!/-66rpg\./i.test(mapping[w.id]?.file||''))
  fs.mkdirSync('output',{recursive:true})
  let browser,page
  const report={request:event?.request||'',time:new Date().toISOString(),works:{}}
  try{
    for(const w of pending.slice(0,24)){
      const item=report.works[w.id]={name:w.name,platform:w.platform,candidates:[]}
      try{
        if(w.platform==='橙光'&&!browser){
          browser=await require('playwright-core').chromium.launch({channel:process.platform==='win32'?'msedge':'chrome',headless:true})
          page=await browser.newPage()
          await page.route('**/*',route=>['media','font','image'].includes(route.request().resourceType())?route.abort():route.continue())
        }
        let choices
        if(w.platform==='Steam'&&source?.kind==='app'){
          const app=Number(source.value)
          const result=await (await request('https://store.steampowered.com/api/appdetails?appids='+app+'&l=schinese&cc=jp&filters=basic')).json()
          if(!result[app]?.data?.name)throw Error('not a public app')
          choices=await steam(result[app].data.name,[{name:result[app].data.name,id:app}])
        }else if(w.platform==='Steam'&&source?.kind==='steam-list'){
          if(!source.items)source.items=(await (await request('https://store.steampowered.com/api/storesearch/?term='+encodeURIComponent(source.value)+'&l=schinese&cc=jp')).json()).items
          choices=await steam(title(w.name),source.items)
        }else choices=w.platform==='Steam'?await steam(title(w.name)):await orange(page,title(w.name),source)
        for(const c of choices){
          for(const url of c.urls){
            try{
              const {b,ext}=await image(url)
              const file=w.id+'-'+item.candidates.length+'.'+ext
              fs.writeFileSync(path.join('output',file),b)
              item.candidates.push({manual:['game','app'].includes(source?.kind),name:c.name,author:c.author,app:c.app,file,url})
              break
            }catch(e){console.log(w.id,e.message.slice(0,60))}
          }
        }
        item.status=item.candidates.length?'ok':choices.length?'image-error':'no-match'
      }catch(e){item.status='search-error';console.log(w.id,e.message.slice(0,80))}
      console.log(w.id,item.status,item.candidates.length)
      await new Promise(resolve=>setTimeout(resolve,1200))
    }
  }finally{await browser?.close()}
  fs.writeFileSync('output/catalog.json',JSON.stringify(report,null,2))
}
module.exports={readWorks,accepted,norm,steam,orange,image}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1})
