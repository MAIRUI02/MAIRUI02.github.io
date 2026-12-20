function archiveDesk({coverError,crop,works,cover,go,edit,redraw,escape,notes,refresh}) {
  const $=desk.el, h=escape
  function stamp(w){
    if(w.edited)return w.edited
    const d=String(w.updated||'').match(/(\d{4})\D+(\d+)\D+(\d+)(?:\D+(\d+):(\d+))?/)
    return d?new Date(+d[1],d[2]-1,+d[3],+d[4]||0,+d[5]||0).getTime():0
  }
  const score=w=>[...(w.rating||'')].filter(c=>c==='★').length
  const sorts={recent:(a,b)=>stamp(b)-stamp(a),added:(a,b)=>+b.id.slice(5)-a.id.slice(5),
    high:(a,b)=>score(b)-score(a),low:(a,b)=>score(a)-score(b),title:(a,b)=>a.name.localeCompare(b.name,'zh-CN')}
  function sort(items){return items.sort(sorts[$('order').value]||(()=>0))}
  function showFilter(gap='',playing=''){
    $('clearFilters').click()
    $('missing').value=gap
    $('filter-playStatus').value=playing
    go('manage')
  }
  function tile(w){
    const src=cover(w.id),c=crop(w.id)||{}
    const pos=Number(c.x??50)+'% '+Number(c.y??20)+'%'
    const style='object-position:'+pos+';transform-origin:'+pos+';transform:scale('+Number(c.zoom??100)/100+')'
    return '<button class="book-link" data-open="'+w.id+'">'+(src?'<span class="book-cover"><img style="'+style+'" loading="lazy" alt="" src="'+h(src)+'"></span>':'<span class="book-cover book-cover--empty">待补封面</span>')+
      '<span class="book-title">'+h(w.name)+'</span><small>'+h(w.playStatus||'未记录')+'</small></button>'
  }
  function home(){
    const rows=works()
    const gaps=rows.map(w=>desk.missing(w,cover))
    const stats=[['收录作品',rows.length,''],['正在阅读',rows.filter(w=>w.playStatus==='在读').length,'在读'],['待补资料',gaps.filter(a=>a.length).length,'全部']]
    $('stats').innerHTML=stats.map(([label,n,key])=>'<button data-gap="'+key+'">'+label+'<strong>'+n+'</strong></button>').join('')
    $('pending').innerHTML=['封面','手记','评分','标签'].map(k=>'<button data-gap="'+k+'">缺'+k+'<b>'+gaps.filter(a=>a.includes(k)).length+'</b></button>').join('')
    $('recent').innerHTML=[...rows].sort(sorts.recent).slice(0,6).map(tile).join('')||'暂无作品'
  }
  async function drafts(){
    const rows=(await desk.list('draft:')).sort((a,b)=>b.time-a.time)
    $('draftList').replaceChildren()
    if(!rows.length)$('draftList').textContent='本机暂无草稿'
    for(const d of rows){
      const row=document.createElement('div')
      row.className='desk-line'
      row.innerHTML='<span>'+h(d.fields.workName||'未命名作品')+' · '+new Date(d.time).toLocaleString()+'</span><button class="studio-btn">继续编辑</button><button class="studio-btn">舍弃</button>'
      row.children[1].onclick=()=>edit(d.id,d)
      row.lastChild.onclick=async()=>{if(confirm('舍弃这份本机草稿？')){await desk.remove('draft:'+d.id);drafts()}}
      $('draftList').append(row)
    }
  }
  async function versions(id){
    const dialog=$('versions'),container=$('snapshots')
    container.replaceChildren()
    const records=(await desk.list('version:'+id+':')).reverse()
    if(!records.length) container.textContent='此浏览器尚无旧版本。每次保存修改前会自动记录快照。'
    for(const {work,time,coverData,coverBackupUnavailable} of records){
      const row=document.createElement('div')
      row.className='desk-line'
      row.innerHTML='<span>'+new Date(time).toLocaleString()+' · '+h(work.name)+' '+h(work.rating||'')+(coverBackupUnavailable?' · 原图无法下载，已保留原链接':'')+'</span><button class="studio-btn">查看</button><button class="studio-btn">恢复到编辑器</button>'
      row.children[1].onclick=()=>{
        const preview=$('pagePreview')
        preview.querySelector('iframe').srcdoc=StudioOnline.preview(work,null,coverData||(work.coverUrl?new URL(work.coverUrl,location.href).href:''))
        preview.showModal()
      }
      row.lastChild.onclick=()=>{if(confirm('载入此版本？检查内容并保存后才会生效。')){dialog.close();edit(id,null,{...work,coverData})}}
      container.append(row)
    }
    dialog.showModal()
  }
  $('gallery').addEventListener('error',e=>{
    const img=e.target;if(!(img instanceof HTMLImageElement))return;
    const button=img.closest('[data-open]');if(!button)return;
    coverError?.(button.dataset.open,img.getAttribute('src'));
    const frame=img.closest('.book-cover');if(frame){frame.replaceChildren(Object.assign(document.createElement('small'),{textContent:'外链异常 / 加载失败'}));frame.classList.add('book-cover--empty')}
  },true)
  document.addEventListener('click',e=>{
    const btn=e.target.closest('button')
    if(!btn)return
    const {gap,open,history}=btn.dataset
    if(gap!==undefined)showFilter(gap==='在读'?'':gap,gap==='在读'?gap:'')
    if(open)edit(open)
    if(history)versions(history)
  })
  $('navPicker').onchange=e=>go(e.target.value)
  $('order').onchange=redraw
  function enter(tab){
    $('navPicker').value=tab
    $('deskTitle').textContent=document.querySelector('[data-tab="'+tab+'"]').textContent.split('(')[0]
    if(tab==='home')home()
    if(tab==='drafts')drafts()
    if(tab==='gallery')$('gallery').innerHTML=works().map(tile).join('')
    window.scrollTo(0,0)
  }
  function images(){
    const container=$('imageList')
    container.replaceChildren()
    const photos=notes.photos()
    photos.forEach((img,i)=>{
      const figure=document.createElement('div')
      figure.className='photo-item'
      figure.draggable=true
      figure.innerHTML='<img alt=""><button type="button">前移</button><button type="button">后移</button><button type="button">替换</button><button type="button">删除</button>'
      figure.firstChild.src=img.src
      const move=j=>{notes.movePhoto(i,j);images()}
      figure.children[1].disabled=!i
      figure.children[2].disabled=i===photos.length-1
      figure.children[1].onclick=()=>move(i-1)
      figure.children[2].onclick=()=>move(i+1)
      figure.children[3].onclick=()=>{
        const f=document.createElement('input');f.type='file';f.accept='image/*'
        f.onchange=async()=>{try{await notes.replacePhoto(img,f.files[0]);images()}catch(e){alert(e.message)}}
        f.click()
      }
      figure.lastChild.onclick=()=>{if(confirm('从手记移除这张图？')){notes.deletePhoto(img);images()}}
      figure.ondragstart=e=>e.dataTransfer.setData('application/x-photo',String(i))
      figure.ondragover=e=>e.preventDefault()
      figure.ondrop=e=>{e.preventDefault();const from=e.dataTransfer.getData('application/x-photo');if(from!==''){notes.movePhoto(+from,i);images()}}
      container.append(figure)
    })
  }
  $('photoPanel').ontoggle=images
  $('multiPhotos').onchange=async e=>{
    const input=e.target
    input.disabled=true
    try{await notes.addPhotos([...input.files]);images()}catch(e){alert(e.message)}
    finally{input.disabled=false;input.value=''}
  }
  return {home,enter,sort,images,showFilter}
}

