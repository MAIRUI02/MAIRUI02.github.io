// Shared cover importer: no writes until the existing save/publish action is confirmed.
(() => {
  const normalizeTitle = value => String(value || '').normalize('NFKC').trim().replace(/^《|》$/g,'').replace(/\s+/g,'').toLowerCase();
  const webUrl = value => {
    if(!value) return '';
    try { const u = new URL(String(value).trim()); return /^https?:$/.test(u.protocol) && !u.username && !u.password ? u.href : ''; } catch { return ''; }
  };
  const clipboardImage = data => [...(data?.files || [])].find(f => f.type.startsWith('image/')) ||
    [...(data?.items || [])].find(i=>i.kind==='file'&&i.type.startsWith('image/'))?.getAsFile();
  async function compress(file) {
    if (!file || !/^image\/(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.type) || file.size > 30*1024*1024) throw Error('请选择 30 MB 以内的有效图片');
    const url=URL.createObjectURL(file), img=new Image();
    try {
      img.src=url; await img.decode();
      const width=img.naturalWidth,height=img.naturalHeight;
      if(!width||!height||width*height>40000000)throw Error('图片尺寸无效或过大');
      const targetW=Math.min(880,width),targetH=Math.max(1,Math.round(height*targetW/width));
      let data;
      if(width<=880&&file.type==='image/webp'){
        data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file)});
      }else{
        const canvas=document.createElement('canvas');canvas.width=targetW;canvas.height=targetH;
        const ctx=canvas.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,targetW,targetH);
        data=canvas.toDataURL('image/webp',0.85);
        if(!data.startsWith('data:image/webp;')) throw Error('此浏览器不支持 WebP 编码，请使用新版 Chrome、Edge 或 Safari');
      }
      return {data,width,height,targetW,targetH};
    } finally {URL.revokeObjectURL(url)}
  }
  function match(filename,works) {
    const stem=filename.replace(/\.[^.]+$/,'');
    const id=stem.match(/^(?:work-)?(\d+)(?=$|[-_\s])/i)?.[1] || stem.match(/^(\d+)/)?.[1];
    const title=normalizeTitle(id?stem.replace(/^(?:work-)?\d+[-_\s]*/i,''):stem);
    const titleMatches=title?works.filter(w=>normalizeTitle(w.name)===title):[];
    const idMatches=id?works.filter(w=>{
      const archive=String(w.id).match(/^work-(\d+)$/)?.[1];
      const source=String(w.sourceUrl||'').match(/(?:\/game\/(?:detail\/)?|\/app\/|[?&](?:id|gameId|workId)=)(\d+)(?:\D|$)/i)?.[1];
      return (archive&&Number(archive)===Number(id))||String(w.id)===id||String(w.sourceId||'')===id||source===id;
    }):[];
    if(idMatches.length&&titleMatches.length){
      const common=idMatches.filter(w=>titleMatches.some(t=>t.id===w.id));
      return common.length===1?common:[...new Map([...idMatches,...titleMatches].map(w=>[w.id,w])).values()];
    }
    return idMatches.length?idMatches:titleMatches;
  }
  function openBatch({works,cover,save}) {
    const modal=document.createElement('dialog'); modal.className='studioCoverPicker cover-import-dialog';
    modal.innerHTML='<div class="pickerHead"><strong>批量匹配封面</strong><button type="button" class="studio-btn" data-close>关闭</button></div><p>按档案编号或完整作品名匹配。未匹配、重复与冲突的图片不会自动应用。</p><div class="cover-import-drop" tabindex="0">拖入多张图片，或 <button type="button" class="studio-btn" data-pick>选择图片</button><input type="file" multiple accept="image/*" hidden></div><p role="status" aria-live="polite"></p><div class="cover-import-list"></div><div class="cover-import-actions"><button type="button" class="studio-btn studio-btn--primary" data-apply disabled>确认应用（0）</button></div>';
    const q=s=>modal.querySelector(s),input=q('input[type=file]'),drop=q('.cover-import-drop'),status=q('[role=status]'),apply=q('[data-apply]'),list=q('.cover-import-list');
    let rows=[],busy=false;
    const count=()=>{const n=rows.filter(r=>r.state==='已匹配'&&r.checked).length;apply.disabled=busy||!n;apply.textContent='确认应用（'+n+'）'};
    function render(){
      const counts=new Map(); for(const r of rows)if(r.matches.length===1)counts.set(r.matches[0].id,(counts.get(r.matches[0].id)||0)+1);
      list.replaceChildren();
      for(const r of rows){
        const w=r.matches[0];
        r.state=r.error?'无法读取':r.matches.length!==1?(r.matches.length?'匹配冲突':'未匹配'):counts.get(w.id)>1?'重复':'已匹配';
        const row=document.createElement('article');row.className='cover-import-row';
        const info=document.createElement('div');info.className='cover-import-info';
        const name=document.createElement('strong');name.textContent=r.name;
        const meta=document.createElement('span');meta.textContent=r.state+' · '+(r.matches.length===1?w.name+' ('+w.id+')':r.matches.map(w=>w.name+' ('+w.id+')').join(' / ')||'无匹配项')+(r.error?' · '+r.error:'');
        const check=document.createElement('input');check.type='checkbox';check.checked=r.state==='已匹配'&&r.checked;check.disabled=r.state!=='已匹配'||busy;check.setAttribute('aria-label','应用 '+r.name);check.onchange=()=>{r.checked=check.checked;count()};
        info.append(name,meta,check);row.append(info);
        for(const [caption,src] of [['现有封面',r.matches.length===1?cover(w.id):''],['候选封面',r.image?.data]]){
          const figure=document.createElement('figure');const frame=document.createElement('div');frame.className='cover-import-frame';
          if(src){const img=new Image();img.alt=caption;img.src=src;img.onerror=()=>{frame.textContent='加载失败'};frame.append(img)}else frame.textContent='—';
          const cap=document.createElement('figcaption');cap.textContent=caption+(caption==='候选封面'&&r.image?' · '+r.image.width+' × '+r.image.height+(r.image.width<600?' · 可能为缩略图':''):'');figure.append(frame,cap);row.append(figure)
        }
        list.append(row)
      }count()
    }
    async function ingest(files){
      if(busy)return;busy=true;count();input.disabled=true;
      try{
        for(const f of files){status.textContent='读取 '+f.name;const r={name:f.name,matches:match(f.name,works()),checked:true};
          try{r.image=await compress(f)}catch(e){r.error=e.message}rows.push(r)}
        status.textContent='已读取 '+rows.length+' 张；请核对后再应用。'
      }finally{busy=false;input.disabled=false;render()}
    }
    q('[data-pick]').onclick=()=>input.click();input.onchange=()=>{ingest([...input.files]);input.value=''};
    drop.ondragover=e=>e.preventDefault();drop.ondrop=e=>{e.preventDefault();ingest([...e.dataTransfer.files])};
    q('[data-close]').onclick=()=>{if(!busy)modal.close()};modal.oncancel=e=>{if(busy)e.preventDefault()};modal.onclose=()=>modal.remove();
    apply.onclick=async()=>{
      if(busy)return;const chosen=rows.filter(r=>r.state==='已匹配'&&r.checked);
      if(!chosen.length||!confirm('确认发布以下 '+chosen.length+' 部作品的新封面？\n'+chosen.map(r=>r.matches[0].name).join('\n')))return;
      if(chosen.some(r=>r.image.width<600)&&!confirm('所选图片中有宽度小于 600px 的封面，仍然继续吗？'))return;
      busy=true;render();status.textContent='正在保存，请勿退出…';
      try{await save(chosen.map(r=>({id:r.matches[0].id,patch:{coverImageBase64:r.image.data,cropX:50,cropY:50,zoom:100}})));modal.close()}
      catch(e){status.textContent='保存未完成：'+e.message}
      finally{busy=false;render()}
    };
    document.body.append(modal);modal.showModal();
  }
  window.StudioCoverImport={compress,match,webUrl,clipboardImage,openBatch};
})();
