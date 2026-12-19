function deskTools({go,works,admin,refresh,notes,redraw,edit,editing,library,tags,escape:h,online}){
  const $=desk.el,selected=new Set()
  const flags=JSON.parse(localStorage.getItem('studio-flags')||'{}')
  const templates=['剧情评价','攻略角色','游玩感想','避雷提醒','结局与分线','重玩记录']
  function theme(dark){
    document.documentElement.dataset.theme=dark?'dark':'light'
    $('theme').textContent=dark?'日间':'夜间'
    localStorage.setItem('studio-theme',dark?'dark':'light')
  }
  theme(localStorage.getItem('studio-theme')==='dark')
  $('theme').onclick=()=>theme(document.documentElement.dataset.theme!=='dark')
  function filter(list){
    const flag=$('flagFilter').value
    return list.filter(w=>!flag||flags[w.id]?.[flag]).sort((a,b)=>Number(!!flags[b.id]?.pin)-Number(!!flags[a.id]?.pin))
  }
  function row(w){
    const state=flags[w.id]||{}
    return '<label><input type="checkbox" data-pick="'+w.id+'" aria-label="选择 '+h(w.name)+'" '+(selected.has(w.id)?'checked':'')+'></label>'+
      ['star','pin'].map((k,i)=>'<button class="text-btn" data-flag="'+k+'" data-key="'+w.id+'" aria-pressed="'+!!state[k]+'">'+(i?(state[k]?'取消置顶':'置顶'):(state[k]?'已收藏':'收藏'))+'</button>').join('')
  }
  const count=()=>$('selection').textContent='已选 '+selected.size+' 部'
  $('manageTableBody').addEventListener('change',e=>{
    const id=e.target.dataset.pick
    if(id){if(e.target.checked)selected.add(id);else selected.delete(id);count()}
  })
  $('manageTableBody').addEventListener('click',e=>{
    const {flag,key}=e.target.dataset
    if(!flag)return
    flags[key]??={}
    flags[key][flag]=!flags[key][flag]
    localStorage.setItem('studio-flags',JSON.stringify(flags))
    redraw()
  })
  $('selectPage').onclick=()=>{document.querySelectorAll('[data-pick]').forEach(n=>selected.add(n.dataset.pick));count();redraw()}
  $('unselect').onclick=()=>{selected.clear();count();redraw()}
  $('flagFilter').onchange=redraw
  $('doBatch').onclick=async()=>{
    const input=$('batchTags').value.split(/[,，、]/).map(x=>x.trim()).filter(Boolean)
    const platform=$('batchPlatform').value,status=$('batchStatus').value
    if(!selected.size||(!input.length&&!platform&&!status))return alert('请选择作品并填写要修改的项目')
    const items=works().filter(w=>selected.has(w.id)).map(w=>{
      const patch={}
      if(input.length)patch.tags=$('batchMode').value==='replace'?input:[...new Set([...w.tags||[],...input])]
      if(platform)patch.platform=platform
      if(status)patch.status=status
      return {id:w.id,patch}
    })
    if(!confirm('确认修改 '+items.length+' 部作品？'+(input.length&&$('batchMode').value==='replace'?'原标签将全部替换。':'')))return
    $('doBatch').disabled=true
    try{
      if(online)await admin('batch','POST',{items})
      else for(const {id,patch} of items){await admin('works/'+id,'PUT',patch);selected.delete(id)}
      selected.clear()
    }catch(e){alert(e.message)}
    finally{count();await refresh();$('doBatch').disabled=false}
  }
  for(const [to,from] of [['batchPlatform','workPlatform'],['batchStatus','workStatus']]){
    for(const o of $(from).options)$(to).add(new Option(o.text,o.value))
  }
  function normalize(name){return name.toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'')}
  function similar(a,b){
    if(a===b)return true
    if(Math.min(a.length,b.length)<4||Math.abs(a.length-b.length)>Math.max(a.length,b.length)*.25)return false
    let row=Array.from({length:b.length+1},(_,i)=>i)
    for(let i=1;i<=a.length;i++){
      const next=[i]
      for(let j=1;j<=b.length;j++)next.push(Math.min(row[j]+1,next[j-1]+1,row[j-1]+Number(a[i-1]!==b[j-1])))
      row=next
    }
    return row[b.length]<=Math.max(a.length,b.length)*.25
  }
  function duplicate(){
    const name=normalize($('workName').value)
    const matches=name?works().filter(w=>w.id!==editing()&&similar(name,normalize(w.name))):[]
    $('duplicate').textContent=matches.length?'可能已收录 · '+matches.slice(0,3).map(w=>w.name).join('、'):''
  }
  $('workName').oninput=duplicate
  for(const title of templates){
    $('templatePick').add(new Option(title,title))
    const button=document.createElement('button');button.className='studio-btn';button.textContent=title
    button.onclick=()=>{go('create');notes.template(title)}
    $('templates').append(button)
  }
  $('insertTemplate').onclick=()=>notes.template($('templatePick').value)
  $('spoiler').onclick=()=>notes.fold()
  function tagPanel(){
    const box=$('tagList');box.replaceChildren()
    for(const tag of tags()){
      const n=works().filter(w=>w.tags?.includes(tag)).length
      const b=document.createElement('button');b.className='desk-action';b.textContent=tag+' · '+n;b.disabled=!n
      b.onclick=()=>{library.showFilter();$('filter-tags').value=tag;redraw()}
      box.append(b)
    }
  }
  $('newTagBtn').onclick=async()=>{
    try{
      const tag=$('newTag').value.trim()
      if(!tag)return
      await admin('tags','POST',{tag});$('newTag').value='';await refresh();tagPanel()
    }catch(e){alert(e.message)}
  }
  async function trash(){
    const box=$('trashList')
    box.textContent='正在读取回收站…'
    try{
      const {items}=await admin('trash')
      box.textContent=items.length?'':'回收站为空'
      for(const item of items){
        const line=document.createElement('div');line.className='desk-line'
        line.innerHTML='<span>'+h(item.name)+' · '+new Date(item.time).toLocaleDateString()+'</span><button class="studio-btn">恢复</button><button class="studio-btn studio-btn--danger">彻底删除</button>'
        line.onclick=async e=>{
          if(!e.target.matches('button'))return
          const purge=e.target===line.lastChild
          if(!confirm(purge?'彻底移除该回收记录？无法从工作台恢复。Git 历史与独立图片资源仍保留。':'恢复作品、封面映射和手记？'))return
          line.inert=true
          try{
            await admin('trash/'+item.id,purge?'DELETE':'POST')
            if(purge){
              delete flags[item.id]
              localStorage.setItem('studio-flags',JSON.stringify(flags))
              await desk.remove('draft:'+item.id)
              for(const v of await desk.list('version:'+item.id+':'))await desk.remove('version:'+item.id+':'+v.time)
              localStorage.removeItem('play-notes:v1:'+item.id)
            }
            await refresh();await trash()
          }catch(e){alert(e.message)}finally{line.inert=false}
        }
        box.append(line)
      }
    }catch(e){box.textContent=e.message}
  }
  function enter(tab){
    if(tab==='tags')tagPanel()
    if(tab==='trash')trash()
    if(tab==='create'){duplicate();library.images()}
  }
  return {row,filter,enter,deselect(id){selected.delete(id);count()}}
}
