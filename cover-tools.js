(() => {
  'use strict';
  const mode = document.body.dataset.coverTool;
  const titles = {missing:'批量封面上传台',edit:'封面编辑台',tune:'封面微调台'};
  const root = document.querySelector('main');
  root.innerHTML = `
    <h1>${titles[mode]}</h1>
    <p class="tool-intro">预览读取当前首页样式，可切换桌面、手机和列表裁切。选图、调好位置后，按下方文件夹步骤发布即可。</p>
    <section class="tool-panel">
      <div class="tool-row"><input id="work-search" type="search" placeholder="搜索作品名或编号" aria-label="搜索作品名或编号">
        <label>作品范围 <select id="scope"><option value="all">全部作品</option><option value="missing">缺少封面</option><option value="chosen">本次已选图片</option></select></label>
        <label>预览 <select id="preview-mode"><option value="desktop">桌面首页</option><option value="mobile">手机首页</option><option value="list">列表视图</option></select></label></div>
      <p id="dimensions" class="tool-dimensions">正在读取首页的封面尺寸…</p>
      <div class="tool-row"><label>批量选择图片 <input id="batch" type="file" accept="image/*" multiple disabled></label></div>
      <p class="tool-note">文件名与作品编号（如 work-003.jpg）或作品名一致时自动匹配；也可以在作品卡片下单独选图。裁切草稿保存在当前浏览器，所选图片刷新后需重选。</p>
      <div class="tool-row"><button class="primary" id="export-mapping" disabled>导出图片映射 JSON</button><button class="primary" id="export" disabled>导出裁切 JSON</button><button id="reset" disabled>清空本机裁切草稿</button></div>
      <details class="tool-guide"><summary>查看文件夹更新步骤（无需把图片发给我）</summary><ol>
        <li>把本次图片按原文件名复制到 <code>assets/covers</code> 文件夹。直接按作品编号命名时，上传脚本会自动建立映射。</li>
        <li>若用工具选图，导出图片映射到仓库根目录；调过裁切，再导出 <code>cover-overrides.json</code> 到根目录。覆盖同名文件即可，带“(1)”的下载副本也会自动合并。</li>
        <li>双击仓库根目录的 <code>upload-covers.bat</code>，等待上传和网站发布。旧的 <code>upload-cover-update.bat</code> 也会执行同一流程。</li>
      </ol><p class="tool-note">仓库文件夹：Documents / GitHub / MAIRUI02.github.io。只替换同名图片时，不必重新导出 JSON。预览框会裁切原图，不要求你把所有原图改成同一种比例。</p></details>
    </section><p id="status" class="tool-status" role="status" aria-live="polite">正在读取当前作品库…</p><section id="list" class="tool-list" aria-label="作品封面"></section>`;
  document.title = `${titles[mode]}｜私人阅览室`;
  const by = id => document.getElementById(id);
  const storageKey = 'ydq-cover-tools-v2';
  const readDraft = key => {try {return JSON.parse(localStorage.getItem(key) || '{}');} catch {return {};}};
  let saved = {...readDraft('ydq-cover-tuning-v1'), ...readDraft(storageKey)};
  const chosen = new Map(), objectUrls = new Map(), geometries = {};
  let works = [], mapping = {}, overrides = {}, ready = false;
  const esc = value => String(value || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const finite = (value, fallback, min, max) => value !== null && value !== '' && Number.isFinite(Number(value)) ? Math.min(max, Math.max(min, Number(value))) : fallback;
  function crop(value = {}, fallback = {x:50,y:20,zoom:100}) {
    const position = String(value.position || '').match(/([\d.]+)%\s+([\d.]+)%/);
    const x = finite(value.x ?? position?.[1], fallback.x, 0, 100);
    const y = finite(value.y ?? position?.[2], fallback.y, 0, 100);
    return {x,y,zoom:finite(value.zoom,fallback.zoom,100,155),position:`${x}% ${y}%`};
  }
  const settings = work => crop(saved[work.id] || overrides[work.id], work.base);
  function status(message, error = false) {by('status').textContent = message;by('status').classList.toggle('tool-error', error);}
  function saveDraft() {try {localStorage.setItem(storageKey, JSON.stringify(saved));} catch {status('浏览器无法保存草稿，请在关闭页面前导出裁切 JSON。', true);}}
  const normalize = value => String(value).toLowerCase().replace(/\.[^.]+$/,'').replace(/[《》【】〔〕()（）\[\]\s·・，,。.!！?？:：—_-]/g,'');
  async function json(url) {const response = await fetch(url,{cache:'no-store'});if(!response.ok) throw Error(`${url} 读取失败（${response.status}）`);return response.json();}
  function updateImage(card, work) {
    const v = settings(work), image = card.querySelector('img');
    if(image) {image.style.objectPosition=v.position;image.style.transformOrigin=v.position;image.style.transform=`scale(${v.zoom/100})`;}
    card.querySelector('.crop-values').textContent=`横向 ${v.x}% · 纵向 ${v.y}% · 缩放 ${v.zoom}%`;
    card.classList.toggle('is-edited', !!saved[work.id] || chosen.has(work.id));
  }
  function draw() {
    const query = by('work-search').value.trim().toLowerCase(), scope = by('scope').value;
    const visible = works.filter(w => (!query || `${w.name} ${w.id}`.toLowerCase().includes(query)) && (scope !== 'missing' || !w.cover) && (scope !== 'chosen' || chosen.has(w.id)));
    by('list').innerHTML = visible.map(w => {
      const v=settings(w), src=objectUrls.get(w.id) || w.cover;
      return `<article class="tool-card" data-id="${w.id}"><div class="preview">${src?`<img src="${esc(src)}" alt="${esc(w.name)}封面" loading="lazy">`:'尚未有封面'}</div><h2>${esc(w.name)}</h2><small>${esc(w.id)}${chosen.has(w.id)?' · 已选：'+esc(chosen.get(w.id).name):''}</small>
        <label>选择或替换图片 <input class="single" type="file" accept="image/*" aria-label="${esc(w.id)} 选择图片"></label>
        <label>横向位置 <input class="x" type="range" min="0" max="100" value="${v.x}" aria-label="${esc(w.id)} 横向位置"></label>
        <label>纵向位置 <input class="y" type="range" min="0" max="100" value="${v.y}" aria-label="${esc(w.id)} 纵向位置"></label>
        <label>缩放 <input class="zoom" type="range" min="100" max="155" value="${v.zoom}" aria-label="${esc(w.id)} 缩放"></label><div class="crop-values"></div></article>`;
    }).join('') || '<p class="tool-empty">没有符合条件的作品。可切换“全部作品”或修改搜索词。</p>';
    by('list').querySelectorAll('.tool-card').forEach(card => updateImage(card, works.find(w => w.id === card.dataset.id)));
    status(`共 ${works.length} 部作品 · 当前显示 ${visible.length} 部 · 本次已选 ${chosen.size} 张图片`);
  }
  function choose(id, file) {
    if(!file || !/\.(png|jpe?g|webp|gif|avif)$/i.test(file.name)) throw Error('请选择 PNG、JPG、WebP、GIF 或 AVIF 图片。');
    if([...chosen].some(([other, value]) => other !== id && value.name === file.name)) throw Error(`图片重名：${file.name}。请给不同作品使用不同文件名。`);
    if(objectUrls.has(id)) URL.revokeObjectURL(objectUrls.get(id));
    chosen.set(id,file);objectUrls.set(id,URL.createObjectURL(file));
    saved[id]={x:50,y:50,zoom:100,position:'50% 50%'};saveDraft();
  }
  by('list').addEventListener('change', event => {
    if(!event.target.matches('.single')) return;
    try {choose(event.target.closest('.tool-card').dataset.id,event.target.files[0]);draw();} catch(error) {status(error.message,true);}
  });
  by('list').addEventListener('input', event => {
    if(!event.target.matches('input[type=range]')) return;
    const card=event.target.closest('.tool-card'), work=works.find(w=>w.id===card.dataset.id);
    saved[work.id]=crop({x:card.querySelector('.x').value,y:card.querySelector('.y').value,zoom:card.querySelector('.zoom').value},work.base);
    saveDraft();updateImage(card,work);
  });
  by('batch').addEventListener('change', event => {
    let matched=0;const unmatched=[];
    try {for(const file of event.target.files) {
      const key=normalize(file.name), matches=works.filter(w=>normalize(w.id)===key || normalize(w.name)===key);
      if(matches.length===1) {choose(matches[0].id,file);matched++;} else unmatched.push(file.name);
    } draw();status(`已匹配 ${matched} 张。${unmatched.length?'请在卡片下手动选择：'+unmatched.join('、'):''}`);} catch(error){draw();status(error.message,true);}
  });
  by('work-search').addEventListener('input',()=>{if(ready) draw();});by('scope').addEventListener('change',()=>{if(ready) draw();});
  function download(name, data) {
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    status(`已导出 ${name}。请放进仓库根目录，再双击 upload-covers.bat。`);
  }
  by('export-mapping').onclick=()=>download('new-cover-mapping.json',{...mapping,...Object.fromEntries([...chosen].map(([id,file])=>[id,{file:file.name}]))});
  by('export').onclick=()=>{
    const data=Object.fromEntries(Object.entries(overrides).map(([id,v])=>[id,crop(v)]));
    for(const [id,v] of Object.entries(saved)) {const work=works.find(w=>w.id===id);if(work)data[id]=crop(v,work.base);}
    download('cover-overrides.json',data);
  };
  by('reset').onclick=()=>{if(confirm('清空这台浏览器保存的裁切草稿？已经发布的设置不会改变。')){saved={};localStorage.removeItem(storageKey);localStorage.removeItem('ydq-cover-tuning-v1');draw();}};
  // Measure the live homepage stylesheet instead of duplicating its breakpoints or ratios.
  function measure(width, listView = false) {return new Promise((resolve,reject)=>{
    const frame=document.createElement('iframe');frame.setAttribute('aria-hidden','true');frame.tabIndex=-1;
    frame.style.cssText=`position:fixed;left:-10000px;top:0;width:${width}px;height:900px;border:0;pointer-events:none`;
    frame.onload=()=>{const size=frame.contentDocument.querySelector('.cover').getBoundingClientRect();frame.remove();size.width && size.height ? resolve({width:size.width,height:size.height}) : reject(Error('无法读取首页封面尺寸'));};
    frame.srcdoc=`<!doctype html><html><head><link rel="stylesheet" href="${new URL('reading-home.css?v=20261115-cover-tools',location.href).href}"></head><body class="reading-home"><main><div class="grid${listView?' room-list':''}">${Array.from({length:4},()=>'<article class="card"><a class="card-link"><div class="cover"></div><div class="card-body"></div></a></article>').join('')}</div></main></body></html>`;
    document.body.appendChild(frame);
  });}
  function preview() {
    const mode=by('preview-mode').value, size=geometries[mode];if(!size)return;
    document.documentElement.style.setProperty('--preview-width',`${size.width}px`);
    document.documentElement.style.setProperty('--preview-ratio',`${size.width} / ${size.height}`);
    by('dimensions').textContent=`${{desktop:'桌面首页（1440px 屏幕）',mobile:'手机首页（390px 屏幕）',list:'列表视图'}[mode]}：${Math.round(size.width)} × ${Math.round(size.height)}。同一组裁切设置用于所有页面，请切换预览检查。`;
  }
  by('preview-mode').addEventListener('change',preview);
  by('scope').value=mode==='missing'?'missing':'all';
  Promise.all([fetch('index.html',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('作品库读取失败');return r.text();}),json('new-cover-mapping.json'),json('cover-overrides.json'),measure(1440),measure(390),measure(1440,true)]).then(([html,files,crops,desktop,mobile,list])=>{
    mapping=files;overrides=crops;Object.assign(geometries,{desktop,mobile,list});preview();
    const doc=new DOMParser().parseFromString(html,'text/html');
    works=[...doc.querySelectorAll('#catalog .card')].map(card=>{
      const id=card.querySelector('a')?.getAttribute('href')?.match(/work-\d+/)?.[0],image=card.querySelector('.cover img');if(!id)return null;
      const position=image?.style.objectPosition || '50% 20%',zoom=Number(image?.style.transform.match(/scale\(([\d.]+)\)/)?.[1] || 1)*100;
      return {id,name:card.querySelector('h3').textContent.trim(),cover:mapping[id]?.file?'assets/covers/'+encodeURIComponent(mapping[id].file):image?.getAttribute('src') || '',base:crop({position,zoom})};
    }).filter(Boolean);
    if(!works.length)throw Error('当前首页没有可读取的作品');
    ready=true;['batch','export','export-mapping','reset'].forEach(id=>by(id).disabled=false);draw();
  }).catch(error=>status(`加载失败：${error.message}。请通过网站网址打开并刷新重试，暂时不要导出。`,true));
  window.addEventListener('beforeunload',event=>{if(chosen.size){event.preventDefault();event.returnValue='';}});
})();
