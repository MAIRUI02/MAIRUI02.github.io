const desk = (() => {
  const el=id=>document.getElementById(id)
  const db=new Promise((resolve,reject)=>{
    const req=indexedDB.open('studio-archive',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('records')
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
  async function store(action,key,value) {
    const tx=(await db).transaction('records','readwrite')
    const s=tx.objectStore('records')
    const r=action==='put'?s.put(value,key):s[action](key)
    return new Promise((resolve,reject)=>{
      tx.oncomplete=()=>resolve(r.result)
      tx.onabort=()=>reject(tx.error)
    })
  }
  const read=k=>store('get',k), put=(k,v)=>store('put',k,v), remove=k=>store('delete',k)
  const list=prefix=>store('getAll',IDBKeyRange.bound(prefix,prefix+'\uffff'))
  function options(node,labels,title){
    const before=node.value
    node.replaceChildren(new Option(title,''))
    for(const value of new Set(labels.filter(Boolean)))node.add(new Option(value,value))
    if([...node.options].some(o=>o.value===before)) node.value=before
  }
  function filters(works){
    for(const [k,title] of Object.entries({platform:'全部平台',status:'作品状态',playStatus:'游玩状态',rating:'全部评分',tags:'全部标签'})){
      const values=works.flatMap(w=>w[k]||[]).sort((a,b)=>a.localeCompare(b,'zh-CN'))
      options(el('filter-'+k),values,title)
    }
  }
  const missing=(w,cover)=>[!cover(w.id)&&'封面',!w.hasNotes&&'手记',!w.rating&&'评分',!w.tags?.length&&'标签'].filter(Boolean)
  function filter(rows,cover,isBroken=()=>false){
    const gap=el('missing').value
    return rows.filter(w=>{
      const gaps=missing(w,cover)
      return (!gap || (gap==='全部'?gaps.length:gap==='已写' ? w.hasNotes:gap==='外链异常'?isBroken(w):gap==='封面问题'?gaps.includes('封面')||isBroken(w):gaps.includes(gap))) &&
        ['platform','status','playStatus','rating','tags'].every(k=>{
          const val=el('filter-'+k).value
          return !val || (k==='tags'?w.tags?.includes(val):w[k]===val)
        })
    })
  }
  function quick(frame,w,field,source,label,save){
    const select=document.createElement('select')
    select.setAttribute('aria-label',w.name+' '+label)
    select.dataset.quick=field
    const empty=field==='rating'?'未评分':'未设置'
    options(select,[...[...el(source).options].map(o=>o.value),w[field]],empty)
    select.value=w[field]||''
    if(field==='playStatus')select.options[0].disabled=true
    select.onchange=async()=>{
      select.disabled=true
      try {await save(w,{[field]:select.value})}
      catch(e){select.value=w[field]||'';alert(e.message)}
      finally {select.disabled=false}
    }
    frame.append(select)
  }
  let sequence=0
  function report(text,bad=false){
    const node=el('progress')
    node.hidden=false
    node.dataset.bad=bad
    node.firstElementChild.textContent=text
  }
  async function watch({version,head},seq){
    for(let attempt=0;attempt<36 && seq===sequence;attempt++){
      await new Promise(r=>setTimeout(r,10000))
      if(seq!==sequence)return
      try{
        const r=await window.fetch('studio-release.json?v='+Date.now(),{cache:'no-store'})
        if(r.ok && (await r.json()).version===version){
          if(seq===sequence)report('已上线 · '+head.slice(0,7))
          return
        }
        if(attempt%4===2){
          const url='https://api.github.com/repos/MAIRUI02/MAIRUI02.github.io/actions/runs?head_sha='+head
          const runs=(await (await window.fetch(url)).json()).workflow_runs
          const run=runs?.find(x=>x.name==='pages build and deployment')
          if(run?.status==='completed' && ['failure','timed_out','cancelled'].includes(run.conclusion)){
            if(seq===sequence)report('发布失败 · GitHub Pages '+run.conclusion+'，提交已保留。',true)
            return
          }
        }
      }catch{}
    }
    if(sequence===seq)report('已提交，暂未确认上线。请检查 GitHub Pages 部署记录。',true)
  }
  function client(online){
    const request=online?StudioOnline.request:window.fetch.bind(window)
    return async(url,opt={})=>{
      if(!opt.method || opt.method==='GET'|| !/admin\/(works|profile|tags|batch|trash)/.test(url))return request(url,opt)
      const seq=++sequence
      report(online?'上传中…':'正在保存到本机…')
      try {
        const targets=url.endsWith('/batch')?JSON.parse(opt.body).items.map(x=>'/api/admin/works/'+x.id):
          opt.method==='PUT' && /works\/work-\d+$/.test(url)?[url]:[]
        for(const target of targets){
          const result=await (await request(target,{headers:opt.headers})).json()
          if(!result.work)throw Error(result.error||'无法读取原版本')
          const work=result.work,time=Date.now()
          let coverData,coverBackupUnavailable=false;
          const body=JSON.parse(opt.body);
          const patch=body.items?.find(item=>item.id===work.id)?.patch||body;
          if(work.coverUrl && patch.coverImageBase64){
            try{
              const response=await window.fetch(work.coverUrl,{credentials:'omit',signal:AbortSignal.timeout(5000)});
              if(!response.ok)throw Error('旧封面无法读取');
              const blob=await response.blob();
              if(!blob.type.startsWith('image/'))throw Error('旧链接不是图片');
              coverData=await new Promise((resolve,reject)=>{
                const reader=new FileReader()
                reader.onload=()=>resolve(reader.result);reader.onerror=reject
                reader.readAsDataURL(blob)
              })
            }catch{coverBackupUnavailable=true}
          }
          await put('version:'+work.id+':'+time,{work,time,coverData,coverBackupUnavailable})
        }
        const r=await request(url,opt), data=await r.clone().json()
        if(!r.ok||data.success===false)throw Error(data.error||'保存失败')
        if(data.release){
          report('部署中 · 已提交 '+data.release.head.slice(0,7))
          watch(data.release,seq)
        } else report(online?'没有需要发布的改动':'已保存到本机，尚未发布')
        return r
      }catch(e){
        report((online?'发布失败 · ':'保存失败 · ')+e.message,true)
        return Response.json({error:e.message},{status:400})
      }
    }
  }
  function drafts(form,snapshot,key,restore){
    let dirty=false,timer
    const status=el('draftState')
    function mark(){
      dirty=true
      clearTimeout(timer)
      timer=setTimeout(flush,350)
      status.textContent='待暂存'
    }
    async function flush(){
      clearTimeout(timer)
      if(!dirty)return
      const id=key()
      dirty=false
      try{
        await put('draft:'+id,{...snapshot(),id,time:Date.now()})
        if(id===key()&&!dirty)status.textContent='完整草稿已存至本机'
      }catch{if(key()===id){dirty=true;status.textContent='暂存失败，请检查浏览器存储空间'}}
    }
    async function discard(){
      clearTimeout(timer);dirty=false;status.textContent=''
      await remove('draft:'+key())
    }
    async function offer(){
      const id=key()
      status.textContent=''
      const item=await read('draft:'+id)
      if(!item||id!==key()||dirty)return
      status.innerHTML='<button type="button">恢复完整草稿</button> <button type="button">舍弃草稿</button>'
      status.firstChild.onclick=()=>{restore(item);status.textContent='已恢复本机草稿'}
      status.lastChild.onclick=discard
    }
    for(const type of ['input','change','notes-change'])form.addEventListener(type,mark)
    window.addEventListener('pagehide',flush)
    document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()})
    return {offer,discard,mark,flush}
  }
  return {el,filters,filter,missing,quick,report,client,drafts,read,put,list,remove}
})()

