function studioCoverSize(img){
  const w=img.naturalWidth,h=img.naturalHeight
  if(!w||!h)return null
  const low=w<600
  return {low,label:w+' × '+h+(low?' · 可能为缩略图':'')}
}
// Studio gallery. Archive contents stay local; only selected raster images are saved.
function coverTitle(s){
  s=String(s||'').normalize('NFKC')
  return (s.match(/《([^》]+)》/)?.[1]||s).toLowerCase().replace(/\s+/g,'')
}
function coverLink(raw,platform){
  let url
  try{url=new URL(raw.trim())}catch{throw Error('请粘贴完整的 https 网址')}
  if(url.protocol!=='https:'||url.port||url.username||url.password)throw Error('仅支持公开 HTTPS 链接')
  const h=url.hostname,p=url.pathname
  if(platform==='橙光'&&['www.66rpg.com','66rpg.com'].includes(h)){
    const id=p.match(/^\/game\/(\d{1,10})\/?$/)?.[1]
    if(id)return {kind:'game',value:id}
    const value=url.searchParams.get('wd')?.trim()
    if(/^\/search\/?$/.test(p)&&value&&value.length<=100)return {kind:'orange-list',value}
  }
  if(platform==='Steam'&&h==='store.steampowered.com'){
    const id=p.match(/^\/app\/(\d{1,10})(?:\/|$)/)?.[1]
    if(id)return {kind:'app',value:id}
    const value=url.searchParams.get('term')?.trim()
    if(/^\/search\/?$/.test(p)&&value&&value.length<=100)return {kind:'steam-list',value}
  }
  throw Error(platform==='易次元'?'易次元暂时无法读取网址，请复制图片后粘贴，或导入网页文件。':'请使用当前平台的公开作品链接或带关键词的搜索页链接。')
}
function coverArchive(raw){
  const boundary=raw.match(/boundary\s*=\s*"?([^"\r\n; ]+)/i)?.[1]
  if(!boundary)throw Error('请在 Edge 里选择「网页，单个文件」(.mhtml)')
  const images=new Map(),pages=[]
  for(const part of raw.split('--'+boundary).slice(1)){
    const pos=part.search(/\r?\n\r?\n/)
    if(pos<0)continue
    const h=part.slice(0,pos).replace(/\r?\n[ \t]+/g,'')
    const field=k=>h.match(new RegExp('^Content-'+k+':\\s*([^\\r\\n]+)','im'))?.[1]?.trim()||''
    const type=field('Type').split(';')[0].toLowerCase(),url=field('Location')
    const body=part.slice(pos).trim(),enc=field('Transfer-Encoding')
    if(type==='text/html'){
      const bytes=enc==='base64'?atob(body.replace(/\s/g,'')):enc==='quoted-printable'?body.replace(/=\r?\n/g,'').replace(/=([\da-f]{2})/gi,(_,n)=>String.fromCharCode(parseInt(n,16))):body
      pages.push({url,html:new TextDecoder().decode(Uint8Array.from(bytes,c=>c.charCodeAt(0)))})
    }else if(/^image\/(jpeg|png|webp)$/.test(type)&&enc==='base64'){
      const data='data:'+type+';base64,'+body.replace(/\s/g,'')
      if(url)images.set(url,data)
      if(field('ID'))images.set('cid:'+field('ID').replace(/[<>]/g,''),data)
    }
  }
  return {images,pages}
}
function coverSource(url){
  try{
    const h=new URL(url).hostname
    return /(^|\.)avg\.163\.com$/.test(h)?'易次元':/(^|\.)66rpg\.com$/.test(h)?'橙光':h==='store.steampowered.com'?'Steam':''
  }catch{return ''}
}
function coverLabels(img){
  const labels=[]
  for(let p=img,i=0;p&&i<5;p=p.parentElement,i++){
    if(i&&p.querySelectorAll('img').length>3)break
    labels.push(p.getAttribute('alt'),p.getAttribute('title'),p.getAttribute('aria-label'))
    if(i&&p.textContent.length>500)break
    if(i)for(const el of p.querySelectorAll('a,span,h1,h2,h3,h4,p,div,strong')){
      if(el.textContent.length<90)labels.push(el.textContent)
    }
    if(p.textContent.length<90)labels.push(p.textContent)
  }
  return new Set(labels.filter(Boolean).map(coverTitle))
}
function studioCoverBatch({works,cover,file,admin,refresh,recent,stamp,host,one,apply,afterSave,pools=new Map()}){
  const root=host||document.getElementById('tab-gallery')
  const panel=document.createElement('details')
  root.prepend(panel)
  panel.ontoggle=()=>{if(!host&&panel.open&&!busy)draw()}
  panel.className='coverBatch'
  panel.innerHTML='<summary>批量获取封面 · 易次元 / 橙光 / Steam</summary>'+
    '<p>橙光和 Steam 可联网查找，结果须勾选后才会发布。易次元可粘贴图片或导入整页，暂不支持网址。在官网打开书架、收藏或作品列表，滚动加载图片。用 Edge 按 Ctrl + S，选择「网页，单个文件」(.mhtml)，可一次导入多页。漏配时点击「从本页选图」。网页留在本机。</p>'+
    '<div class="cbBar"><select aria-label="封面平台"><option>易次元</option><option>橙光</option><option>Steam</option></select><a target="_blank" rel="noopener noreferrer">打开官网 ↗</a><button type="button" data-act="load">导入整页</button><input type="file" hidden multiple accept=".mhtml,.mht"><button type="button" data-act="online">联网查找封面</button><button type="button" data-act="latest">读取最近一批</button><button type="button" data-act="steam">Steam 快速获取</button><label><input type="checkbox" data-act="all"> 显示已处理</label></div>'+
    '<div class="cbBar" style="margin-top:10px"><input type="text" data-act="paste" autocomplete="off" aria-label="粘贴网址或图片" style="flex:1 1 200px;min-width:0;padding:9px;border:1px solid #99857066;border-radius:8px;background:transparent;color:inherit"><button type="button" data-act="link">读取网址</button></div>'+
    '<p role="status"></p><div class="cbList"></div><div class="cbBar cbSticky"><button type="button" data-act="pick">勾选唯一匹配</button><button type="button" data-act="clear">取消勾选</button><button type="button" data-act="save"></button></div><p>左侧为现有封面，右侧为候选。请核对同名作品和图片内容。保存后公开显示，封面居中、缩放恢复为 100%。</p>'
  const style=document.createElement('style')
  style.textContent='.coverBatch{border:1px solid #99857055;padding:16px;border-radius:12px;margin-bottom:20px}.coverBatch summary{cursor:pointer;font-weight:700}.coverBatch .cbBar,.coverBatch .cbRow{display:flex;flex-wrap:wrap;align-items:center;gap:12px}.coverBatch .cbRow{padding:12px 0;border-top:1px solid #99857044}.coverBatch .cbInfo{flex:1 1 160px;overflow-wrap:anywhere}.coverBatch .cbList{max-height:55vh;overflow:auto;margin:12px 0}.coverBatch img{width:82px;height:112px;object-fit:contain;background:#8881}.coverBatch input[type=checkbox]{width:auto}.coverBatch [hidden]{display:none!important}.coverBatch button,.coverBatch select{width:auto;cursor:pointer;padding:7px 10px;border:1px solid #99857077;border-radius:8px;background:transparent;color:inherit}.coverBatch button:disabled{opacity:.45}.coverBatch [data-act=save]{background:#406553;color:white}.coverBatch [role=status]{white-space:pre-line}'
  style.textContent += '.coverBatch .cbCompare{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;flex:2 1 350px;min-width:0}.coverBatch .cbSlot{margin:0;min-width:0;font-size:12px}.coverBatch .cbThumb{display:grid;place-items:center;aspect-ratio:16/9;overflow:hidden;background:#8881;border-radius:5px}.coverBatch .cbThumb img{width:100%;height:100%;object-fit:cover}.coverBatch .cbSlot small{display:block;line-height:1.4;min-height:1.4em}.coverBatch .cbRow:focus-within{outline:1px solid #a46e51;outline-offset:3px;border-radius:5px}.coverBatch .cbSticky{position:sticky;bottom:0;background:var(--studio-cream,#fcf9f2);padding:10px 4px;box-shadow:0 -4px 10px #47352014;z-index:3}.coverBatch .cbList{max-height:65vh}.studioCoverPicker .coverBatch .cbList{max-height:44dvh}@media(max-width:540px){.coverBatch .cbCompare{flex-basis:100%}.coverBatch .cbInfo{flex-basis:70%}}'
  panel.append(style)
  const q=s=>panel.querySelector(s),act=k=>q('[data-act='+k+']'),platform=q('select'),input=q('input[type=file]'),status=q('[role=status]')
  
  const pool=()=>{if(!pools.has(platform.value))pools.set(platform.value,new Set());return pools.get(platform.value)}
  const quality=new Map(),candidates=new Map(),selected=new Set(),choices=new Map(),done=new Map()
  if(host){
    panel.open=true
    q('summary').hidden=true
    const platforms=[...new Set(works().map(w=>w.platform))]
    platform.replaceChildren(...platforms.map(p=>new Option(p||'其他',p)))
    platform.hidden=platforms.length<2
    act('all').parentElement.hidden=true
    act('all').checked=true
    act('pick').hidden=act('clear').hidden=!!one
    if(one){
      q('p').textContent=['Steam','橙光'].includes(one.platform)?'联网查找候选，或直接上传一张图片。':one.platform==='易次元'?'易次元暂不支持网址。可在官网复制图片后直接粘贴，或导入书架网页（.mhtml）。':'上传一张本地封面图片。'
      panel.querySelector('.cbBar + p:not([role])').textContent=apply?'选好后应用到编辑页，仍可调整裁剪。保存作品后才会发布。':'确认后只更新这部作品的封面，居中显示，缩放为 100%。'
      const upload=document.createElement('button'),local=document.createElement('input')
      upload.textContent='上传图片';upload.type='button'
      local.type='file';local.accept='image/png,image/jpeg,image/webp';local.hidden=true
      upload.onclick=()=>local.click()
      local.onchange=()=>{
        const f=local.files[0];local.value=''
        if(f)run(()=>pastePicture(f))
      }
      act('load').before(upload,local)
    }
  }
  const key=w=>'batch-cover-v1:'+w.id
  const version=w=>JSON.stringify([w.platform,w.name,file(w.id),stamp(w.id)])
  const handled=w=>!!(w.platform==='橙光'&&/-66rpg\./i.test(file(w.id)||''))||done.get(w.id)===version(w)
  const visible=()=>works().filter(w=>w.platform===platform.value&&(act('all').checked||!handled(w)))
  const list=w=>candidates.get(w.id)||[]
  const current=w=>list(w)[choices.get(w.id)||0]
  const chosen=()=>visible().filter(w=>(one||selected.has(w.id))&&current(w))
  const count=()=>{act('save').textContent=one?(apply?'应用到编辑页':'保存并发布封面'):'保存并发布（'+chosen().length+'）';act('save').disabled=!chosen().length}
  function draw(msg=''){
    const rows=visible(),container=q('.cbList')
    container.replaceChildren()
    q('a').href=({'易次元':'https://avg.163.com/home','橙光':'https://www.66rpg.com/','Steam':'https://store.steampowered.com/'})[platform.value]
    const online=['橙光','Steam'].includes(platform.value)
    if(host){
      q('a').hidden=act('load').hidden=!online&&platform.value!=='易次元'
      if(!one)q('p').textContent=online?'仅处理当前缺封面列表。联网查找后请核对并勾选。':'易次元暂不支持网址。可直接粘贴图片，再点「从本页选图」，也可导入书架网页（.mhtml）。'
    }
    act('link').hidden=!online
    act('paste').placeholder=online?'粘贴公开搜索页、作品网址或图片':'在此粘贴复制的封面图片（Ctrl + V）'
    act('online').hidden=act('latest').hidden=!online
    act('steam').hidden=platform.value!=='Steam'
    status.textContent=one?[one.platform,msg].filter(Boolean).join(' · '):msg+'\n当前 '+rows.length+' 部 · 有候选 '+rows.filter(current).length+' 部 · 已标记 '+works().filter(w=>w.platform===platform.value&&handled(w)).length+' 部 · 导入图库 '+pool().size+' 张'
    for(const w of rows){
      const row=document.createElement('div')
      row.className='cbRow'
      row.innerHTML='<input type="checkbox"><div class="cbInfo"></div><div class="cbCompare"><figure class="cbSlot"><small>现有封面</small><div class="cbThumb">缺封面</div><small></small></figure><figure class="cbSlot"><small>候选封面</small><div class="cbThumb">尚未匹配</div><small></small></figure></div>'
      const [box,info,compare]=row.children
      const [old,next]=compare.children
      const paste=document.createElement('button');paste.type='button';paste.textContent='粘贴';paste.title='点击后按 Ctrl / ⌘ + V，将图片粘贴至这部作品';paste.setAttribute('aria-label','粘贴封面 · '+w.name);
      row.tabIndex=0;row.append(paste)
      row.onpaste=e=>{const f=StudioCoverImport.clipboardImage(e.clipboardData);if(f){e.preventDefault();e.stopPropagation();run(()=>pastePicture(f,w))}};
      paste.onclick=async()=>{
        row.focus();status.textContent='已选中「'+w.name+'」，请按 Ctrl / ⌘ + V 粘贴图片。';
        if(!navigator.clipboard?.read)return;
        try{const clipboard=await navigator.clipboard.read();const item=clipboard.find(x=>x.types.some(t=>t.startsWith('image/')));if(item&&row.isConnected&&row.contains(document.activeElement))run(async()=>pastePicture(await item.getType(item.types.find(t=>t.startsWith('image/'))),w))}catch{}
      }
      info.textContent=w.name+(handled(w)?' · 已标记':'')
      if(online){
        const note=document.createElement('div')
        note.textContent=[lookup.get(w.id),credit.get(current(w))].filter(Boolean).join(' · ')
        info.append(note)
        const single=document.createElement('button');single.type='button';single.textContent='查找'
        if(one)single.hidden=true;single.onclick=()=>run(()=>searchOnline([w]));row.append(single)
        if(!one){
          const byURL=document.createElement('button')
          byURL.type='button';byURL.textContent='网址'
          byURL.onclick=()=>{const raw=prompt('粘贴「'+w.name+'」的公开作品网址',pasteBox.value);if(raw)run(()=>searchOnline([w],coverLink(raw,w.platform)))}
          row.append(byURL)
        }
      }
      if(one)box.hidden=true
      box.setAttribute('aria-label','选择'+w.name)
      box.disabled=!current(w);box.checked=selected.has(w.id)
      box.onchange=()=>{if(box.checked)selected.add(w.id);else selected.delete(w.id);count()}
      const show=(node,src,alt)=>{
        const img=new Image(),size=node.lastElementChild
        img.alt=alt;img.loading='lazy'
        size.style.cssText='display:block;font-size:12px;line-height:1.5'
        img.onload=()=>{
          const meta=studioCoverSize(img)
          if(!meta)return
          size.textContent=meta.label
          if(meta.low){size.style.color='var(--studio-wine,#9a372a)';size.style.fontWeight='bold';size.title='像素偏少，放大后容易模糊'}
        }
        img.onerror=()=>{node.querySelector('.cbThumb').textContent='加载失败'};node.querySelector('.cbThumb').replaceChildren(img);img.src=src
      }
      if(cover(w.id))show(old,cover(w.id),'原封面')
      if(current(w))show(next,current(w),'候选封面')

      if(list(w).length>1){
        const b=document.createElement('button');b.type='button';b.textContent='换一张 '+((choices.get(w.id)||0)+1)+'/'+list(w).length
        b.onclick=()=>{choices.set(w.id,((choices.get(w.id)||0)+1)%list(w).length);selected.delete(w.id);draw()}
        row.append(b)
      }
      if(pool().size){
        const choose=document.createElement('button')
        choose.type='button';choose.textContent='从本页选图'
        choose.onclick=()=>chooseImage(w)
        row.append(choose)
      }
      if(w.platform==='Steam'){
        const b=document.createElement('button');b.type='button';b.textContent='指定 App ID'
        b.onclick=()=>{const id=prompt('输入 Steam 商店链接或数字 App ID')?.trim().match(/^(?:https:\/\/store\.steampowered\.com\/app\/)?(\d+)(?:\/.*)?$/)?.[1];if(id)run(()=>steam([[w,id]]))}
        row.append(b)
      }
      container.append(row)
    }
    count()
  }
  function chooseImage(w){
    const modal=document.createElement('dialog')
    modal.style.cssText='width:min(820px,90vw);max-height:80vh;overflow:auto;border:0;border-radius:14px;background:#faf7ef;color:#40382f'
    const title=document.createElement('h3'),close=document.createElement('button'),grid=document.createElement('div')
    title.textContent='为 '+w.name+' 选择候选图'
    close.type='button';close.textContent='取消';close.onclick=()=>modal.close()
    grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px;margin-top:14px'
    for(const data of pool()){
      const img=new Image(),btn=document.createElement('button')
      btn.type='button';img.loading='lazy';img.alt='选择图片 '+(grid.childElementCount+1)
      img.style.cssText='width:100%;height:145px;object-fit:contain'
      img.onerror=()=>btn.remove()
      img.onload=()=>{
        if(img.naturalWidth<120||img.naturalHeight<90){btn.remove();return}
        const size=document.createElement('small');size.textContent=studioCoverSize(img).label;btn.append(size)
      }
      img.src=data;btn.append(img)
      btn.onclick=async()=>{
        if(!list(w).includes(data)){
          if(list(w).length>=8)candidates.set(w.id,list(w).slice(0,7))
          if(!await add(w,data)){title.textContent='这张图无法使用，请另选';return}
        }
        choices.set(w.id,list(w).indexOf(data));selected.delete(w.id)
        modal.close();draw('候选图已更新，确认后请勾选作品。')
      }
      grid.append(btn)
    }
    modal.append(close,title,grid);panel.append(modal);modal.onclose=()=>modal.remove();modal.showModal()
  }
  async function add(w,data){
    if(!data||data.length>8000000||list(w).includes(data)||list(w).length>=8)return false
    const img=new Image();img.src=data
    try{await img.decode()}catch{return false}
    if(img.naturalWidth<120||img.naturalHeight<90||img.naturalWidth*img.naturalHeight>32000000)return false
    quality.set(data,studioCoverSize(img));candidates.set(w.id,[...list(w),data]);selected.delete(w.id)
    return true
  }
  let busy=false
  async function run(fn){
    if(busy)return
    busy=true;panel.inert=true
    try{draw(await fn())}catch(e){draw('未完成 · '+e.message)}finally{panel.inert=false;busy=false}
  }
  async function ingest(files){
    let n=0,pages=0
    const rows=visible()
    for(const f of files){
      status.textContent='正在读取 '+f.name
      if(f.size>100*1024*1024)throw Error('单页超过 100 MB，请分开导入')
      const archive=coverArchive(new TextDecoder('latin1').decode(await f.arrayBuffer()))
      for(const page of archive.pages){
        if(coverSource(page.url)!==platform.value)continue
        pages++
        const template=document.createElement('template')
        template.innerHTML=page.html
        for(const img of template.content.querySelectorAll('img,[style*="background"]')){
          const src=img.getAttribute('src')||img.getAttribute('style')?.match(/url\(["']?([^"')]+)["']?\)/i)?.[1]
          if(!src)continue
          let url
          try{url=new URL(src,page.url).href}catch{continue}
          const data=archive.images.get(url)||(/^data:image\/(jpeg|png|webp);base64,/i.test(src)?src:null)
          if(!data||data.length>8000000)continue
          pool().add(data)
          const labels=coverLabels(img)
          const matches=rows.filter(w=>labels.has(coverTitle(w.name)))
          if(matches.length===1&&await add(matches[0],data))n++
        }
      }
    }
    return pages?'已读取 '+pages+' 页，新增 '+n+' 张候选。'+(!n?'请检查图片是否已加载、作品名是否一致。':''):'未发现所选平台的网页，请检查平台和文件。'
  }
  const pasteBox=act('paste')
  async function pastePicture(f,target=one){
    const {data}=await StudioCoverImport.compress(f);
    if(target){
      if(!list(target).includes(data)){
        if(list(target).length>=8)candidates.set(target.id,list(target).slice(0,7))
        if(!await add(target,data))throw Error('请使用至少 120 × 90 的有效图片');
      }
      choices.set(target.id,list(target).indexOf(data));selected.delete(target.id)
    }
    pool().add(data)
    pasteBox.value=''
    return target?'已载入「'+target.name+'」候选，请核对后保存。':'图片已放入图库，点击对应作品的「从本页选图」。'
  }
  pasteBox.onpaste=e=>{
    const f=StudioCoverImport.clipboardImage(e.clipboardData)
    if(f){e.preventDefault();run(()=>pastePicture(f))}
  }
  act('link').onclick=()=>run(async()=>{
    const source=coverLink(pasteBox.value,platform.value)
    const rows=visible()
    if(['game','app'].includes(source.kind)&&rows.length!==1)
      return '单部作品网址请在对应作品旁点击「网址」后粘贴。此处可粘贴搜索结果页。'
    return searchOnline(rows,source)
  })
  pasteBox.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();act('link').click()}}
  const lookup=new Map(),credit=new Map(),manual=new Set()
  async function collect(rows,result){
    const {revision,catalog}=result
    if(!/^[a-f0-9]{40}$/.test(revision))throw Error('候选目录版本无效')
    let n=0,found=0
    for(const w of rows){
      const item=catalog.works[w.id]
      if(!item||item.name!==w.name||item.platform!==w.platform){lookup.set(w.id,'本批未查');continue}
      found++
      let ok=false
      for(const c of item.candidates){
        if(!/^work-\d+-\d+\.(png|jpg|webp)$/.test(c.file)||!c.file.startsWith(w.id+'-'))continue
        try{
          const url='https://raw.githubusercontent.com/MAIRUI02/MAIRUI02.github.io/'+revision+'/'+c.file
          const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)})
          if(!r.ok)continue
          const blob=await r.blob()
          if(!/^image\/(jpeg|png|webp)$/.test(blob.type)||blob.size>6000000)continue
          const data=await new Promise((res,rej)=>{const f=new FileReader();f.onload=()=>res(f.result);f.onerror=rej;f.readAsDataURL(blob)})
          if(await add(w,data))n++
          if(list(w).includes(data)){
            if(c.manual)manual.add(data)
            credit.set(data,[c.name,c.author,c.app?'Steam #'+c.app:''].filter(Boolean).join(' · '))
            ok=true
          }
        }catch{}
      }
      lookup.set(w.id,ok?(item.candidates.some(c=>c.manual)?'网址候选，请核对':'已匹配'):({'no-match':'未找到同名公开作品','search-error':'平台查询失败','image-error':'原图暂不可用'})[item.status]||'候选图加载失败')
    }
    return '本批查询 '+found+' 部，新增 '+n+' 张候选 · '+new Date(catalog.time).toLocaleString('zh-CN')
  }
  act('latest').onclick=()=>run(async()=>collect(visible(),await admin('cover-catalog')))
  async function searchOnline(rows,source){
    if(!rows.length)return '当前没有待检索作品。'
    if(rows.length>24)return '单批最多 24 部。请关闭「显示已处理」，或点击单部作品旁的「查找」。'
    status.textContent='正在提交官网搜索…'
    const {request}=await admin('cover-search','POST',{ids:rows.map(w=>w.id),source})
    if(!request)throw Error('搜索服务未启用，请刷新工作台')
    for(let i=0;i<35;i++){
      status.textContent='后台检索中 · '+rows.length+' 部 · 已等待 '+i*8+' 秒。可稍后点击「读取最近一批」。'
      await new Promise(resolve=>setTimeout(resolve,8000))
      const result=await admin('cover-catalog')
      if(result.catalog.request===request)return collect(rows,result)
    }
    return '后台尚未返回本批结果，请稍后读取最近一批。'
  }
  act('online').onclick=()=>run(()=>searchOnline(visible()))
  async function steam(pairs){
    let n=0
    for(const [w,id] of pairs){
      if(!id)continue
      status.textContent='正在获取 '+w.name
      const base='https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/'+id+'/'
      const urls=[base+'library_600x900_2x.jpg',base+'library_600x900.jpg',base+'header.jpg']
      if(['648100','2738080'].includes(String(id)))urls.splice(1,0,'assets/steam-candidates/'+id+'.jpg')
      for(const url of urls){
        try{
          const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(9000)})
          if(!r.ok)continue
          const blob=await r.blob()
          if(!/^image\/(jpeg|png|webp)$/.test(blob.type)||blob.size>6000000)continue
          const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob)})
          if(await add(w,data)){n++;break}
          if(list(w).includes(data))break
        }catch{}
      }
    }
    return '新增 '+n+' 张。无候选时可指定 App ID 或导入 Steam 列表页。'
  }
  act('steam').onclick=()=>run(()=>steam(visible().map(w=>[w,({'人狼村之谜':648100,'洞石火':2738080})[coverTitle(w.name)]])))
  act('load').onclick=()=>input.click()
  input.onchange=()=>{const files=[...input.files];input.value='';if(files.length)run(()=>ingest(files))}
  platform.onchange=act('all').onchange=act('clear').onclick=()=>{pasteBox.value='';selected.clear();draw()}
  act('pick').onclick=()=>{for(const w of visible())if(list(w).length===1&&!manual.has(current(w))&&(host||!handled(w)))selected.add(w.id);draw()}
  act('save').onclick=()=>run(async()=>{
    const rows=chosen()
    if(apply&&rows.length===1){apply(current(rows[0]));return '已应用'}
    const low=rows.filter(w=>quality.get(current(w))?.low)
    const warning=low.length?'注意：以下候选图放大后容易模糊，建议换用更大的原图。\n'+low.map(w=>w.name+' '+quality.get(current(w)).label).join('\n')+'\n\n':''
    if(!rows.length||!confirm(warning+'将公开更新以下作品的封面，并重置裁剪：\n'+rows.map(w=>w.name).join('\n')))return '已取消'
    const items=rows.map(w=>({id:w.id,patch:{coverImageBase64:current(w),cropX:50,cropY:50,zoom:100}}))
    if(JSON.stringify(items).length>36000000)throw Error('图片较大，请减少本次勾选数量')
    status.textContent='正在提交，请勿关闭工作台…'
    await admin('batch','POST',{items})
    for(const w of rows){
      for(const data of list(w))quality.delete(data)
      recent.set(w.id,current(w));selected.delete(w.id);candidates.delete(w.id);choices.delete(w.id)
    }
    await refresh()
    for(const w of rows){
      const updated=works().find(x=>x.id===w.id)
      if(updated){done.set(w.id,version(updated));try{localStorage.setItem(key(w),version(updated))}catch{}}
    }
    afterSave?.(rows)
    return '已提交 '+rows.length+' 部，网站部署后生效。'
  })
  return ()=>{if(!busy){for(const w of works())try{const v=localStorage.getItem(key(w));if(v)done.set(w.id,v)}catch{}draw()}}
}

