/**
 * VISITOR'S FAVORITES SHARE POSTER GENERATOR (心选清单长图分享生成器)
 * 经典图书馆借阅卡
 * 《閲読器作品記録》 · keyanrenshi.xyz
 */
(() => {
  // 辅助：加载图片并转为 Image 元素
  function loadImage(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {clearTimeout(timer);resolve(img)};
      img.onerror = () => {clearTimeout(timer);resolve(null)};
      // 超时兜底，防止网络图片卡住
      const timer=setTimeout(() => resolve(null), 3000);
      img.src = src;
    });
  }

  const PAGE_SIZE = 12;
  function cardDate(value) {
    const date = new Date(value);
    if (value == null || value === '' || !Number.isFinite(date.getTime())) return '—';
    return [date.getFullYear(), date.getMonth()+1, date.getDate()]
      .map(n => String(n).padStart(2,'0')).join('/');
  }

  async function renderPosterCanvas(favoritesList, page = 0) {
    const pages = Math.max(1, Math.ceil(favoritesList.length / PAGE_SIZE));
    page = Math.max(0, Math.min(pages-1, Math.floor(Number(page)||0)));
    const list = favoritesList.slice(page*PAGE_SIZE, (page+1)*PAGE_SIZE);
    const root = /\/works\/work-\d+\.html$/.test(location.pathname) ? '../' : '';
    const width=600, left=30, right=570, divider=182, top=218, start=270, row=86;
    const blank = list.length < 6 ? (list.length <= 2 ? 4 : 3) : 1;
    const bottom = start + (list.length + blank)*row;
    const canvas = document.createElement('canvas');
    canvas.width=width*2;
    canvas.height=(bottom+62)*2;
    const ctx=canvas.getContext('2d');
    ctx.scale(2,2);
    const paper='#faf5ea', edge='#dfd3c0', ink='#4a3728', ruling='#cbbda8', red='#7a3030';
    const serif='"Noto Serif SC","Songti SC","Noto Serif CJK SC",SimSun,ArchivePosterCJK,serif';
    const typewriter='"Courier New","Liberation Mono",monospace';
    async function loadFont(){
      if(typeof FontFace!=='function'||!document.fonts||[...document.fonts].some(f=>f.family==='ArchivePosterCJK'))return;
      try{
        const face=new FontFace('ArchivePosterCJK','url('+root+'FZLTSJW.TTF)');
        await Promise.race([face.load().then(f=>document.fonts.add(f)),new Promise(resolve=>setTimeout(resolve,2500))]);
      }catch{}
    }
    async function thumbnails(){
      let map={};
      try{
        const r=await fetch(root+'new-cover-mapping.json',{cache:'no-store',signal:AbortSignal.timeout(2500)});
        if(r.ok)map=await r.json();
      }catch{}
      return Promise.all(list.map(async w=>{
        const file=map[w.id]?.file;
        const src=file?'assets/covers/'+encodeURIComponent(file):window.gardenCover?.(w.id);
        for(const path of new Set([src,'assets/covers/'+w.id+'.png','assets/covers/'+w.id+'.jpg'])){
          if(!path)continue;
          const img=await loadImage(root+path);
          if(img)return img;
        }
        return null;
      }));
    }
    const [seal,covers]=await Promise.all([
      loadImage(root+'assets/favorites/stickers_cut_v2/sticker_01.png'),thumbnails(),loadFont()
    ]);
    const height=canvas.height/2;
    ctx.beginPath();
    if(ctx.roundRect)ctx.roundRect(.5,.5,width-1,height-1,12);
    else ctx.rect(.5,.5,width-1,height-1);
    ctx.fillStyle=paper;
    ctx.fill();
    ctx.strokeStyle=edge;
    ctx.lineWidth=1;
    ctx.stroke();
    // At 2x, half-unit coordinates land on physical pixels.
    function rule(y,weight=1,color=ink){
      ctx.fillStyle=color;
      ctx.fillRect(left,y,right-left,weight);
    }
    rule(112,3);
    rule(162,1,ruling);
    rule(210);
    rule(215.5,2.5);
    rule(start-3,3);
    for(let i=1;i<=list.length+blank;i++)rule(start+i*row,1,ruling);
    ctx.fillStyle=ink;
    ctx.fillRect(divider,top,1.5,bottom-top);
    function print(value,x,y,font,align='left',color=ink,max=Infinity){
      ctx.font=font;ctx.fillStyle=color;ctx.textAlign=align;
      let text=String(value);
      if(ctx.measureText(text).width>max){
        const chars=Array.from(text);
        while(chars.length && ctx.measureText(chars.join('')+'…').width>max)chars.pop();
        text=chars.join('')+'…';
      }
      ctx.fillText(text,x,y);
    }
    const center=width/2;
    print('L I B R A R Y   C A R D',center,39,'bold 14px '+typewriter,'center',red);
    print('我的心选清单',center,88,'bold 34px '+serif,'center');
    print('List Name',left+6,146,'bold 16px '+typewriter);
    print('Date / Count',left+6,193,'bold 16px '+typewriter);
    print('访客私人心选 · 磕研人士',divider+16,147,'18px '+serif);
    print(cardDate(Date.now())+'  ·  共 '+favoritesList.length+' 部作品',divider+16,193,'17px '+serif);
    const dateX=(left+divider)/2,titleX=(divider+right)/2;
    print('DATE',dateX,248,'bold 16px '+typewriter,'center',red);
    print('TITLE & RECORD',titleX,248,'bold 16px '+typewriter,'center',red);
    list.forEach((work,i)=>{
      const y=start+i*row, x=divider+16, max=right-x-75;
      print(cardDate(work.addedAt),dateX,y+49,'italic bold 17px '+typewriter,'center',red,140);
      const name=String(work.name||'未命名作品').trim().replace(/^《|》$/g,'');
      const title='《'+name+'》',font='bold 19px '+serif;
      ctx.font=font;
      const chars=Array.from(title);
      let first='';
      while(chars.length && ctx.measureText(first+chars[0]).width<=max)first+=chars.shift();
      print(first,x,y+(chars.length?26:39),font);
      if(chars.length)print(chars.join(''),x,y+49,font,'left',ink,max);
      print([work.platform,work.status].filter(Boolean).join(' · ')||'—',x,y+(chars.length?71:64),'14px '+serif,'left',ink,max);
      const img=covers[i];
      if(img){
        const w=52,h=40,scale=Math.max(w/img.naturalWidth,h/img.naturalHeight);
        const sw=w/scale,sh=h/scale;
        ctx.drawImage(img,(img.naturalWidth-sw)/2,(img.naturalHeight-sh)/2,sw,sh,right-w-9,y+23,w,h);
      }
    });
    if(seal){
      ctx.save();
      // Center the visible imprint across the two rules of the last blank row.
      const sealWidth=210;
      ctx.translate(right-94,bottom-row/2);
      ctx.rotate(-12*Math.PI/180);
      ctx.globalCompositeOperation='multiply';
      const h=sealWidth*seal.naturalHeight/seal.naturalWidth;
      ctx.drawImage(seal,-sealWidth/2,-h/2,sealWidth,h);
      ctx.restore();
    }
    print('阅读器作品记录 · keyanrenshi.xyz',center,bottom+37,'13px '+serif,'center');
    if(pages>1)print((page+1)+' / '+pages,right,bottom+37,'13px '+typewriter,'right');
    const png=canvas.toDataURL('image/png');
    if(!png.startsWith('data:image/png'))throw Error('设备不支持此画布大小');
    return png;
  }

  // 6. 海报弹窗控制器 (Modal)
  let modalEl = null;

  function ensurePosterModal() {
    if (modalEl) return modalEl;

    modalEl = document.createElement('div');
    modalEl.className = 'fav-poster-modal';
    modalEl.id = 'favPosterModal';
    modalEl.innerHTML = `
      <div class="fav-poster-modal__backdrop" id="favPosterBackdrop"></div>
      <div class="fav-poster-modal__dialog">
        <div class="fav-poster-modal__header">
          <div>
            <h3 class="fav-poster-modal__title">心选清单手账长图</h3>
            <p class="fav-poster-modal__hint">长按图片直接存储到手机相册，或点击下方按钮下载</p>
          </div>
          <button type="button" class="fav-poster-modal__close" id="favPosterClose" aria-label="关闭">✕</button>
        </div>

        <div class="fav-poster-modal__body">
          <div class="fav-poster-loading" id="favPosterLoading">
            <div class="fav-poster-loading__spinner"></div>
            <p>正在生成手账长图海报…</p>
          </div>
          <div class="fav-poster-preview" id="favPosterPreview" hidden>
            <img id="favPosterImg" src="" alt="心选书单长图" class="fav-poster-img">
          </div>
        </div>

        <div class="fav-poster-modal__footer">
          <label id="favPosterPages" hidden>长图分段 <select id="favPosterPage" aria-label="长图分段"></select></label>
          <a id="favPosterDownloadBtn" href="#" download="我的心选清单长图.png" class="fav-poster-action-btn fav-poster-action-btn--primary">
            下载手账长图 (PNG)
          </a>
          <button type="button" id="favPosterDismissBtn" class="fav-poster-action-btn">
            关闭
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modalEl);

    // 绑定关闭
    const close = () => {
      modalEl.classList.remove('is-open');
      document.body.style.overflow = '';
    };

    modalEl.querySelector('#favPosterBackdrop').addEventListener('click', close);
    modalEl.querySelector('#favPosterClose').addEventListener('click', close);
    modalEl.querySelector('#favPosterDismissBtn').addEventListener('click', close);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modalEl.classList.contains('is-open')) close();
    });

    return modalEl;
  }

  async function openPosterModal() {
    const list = window.ArchiveFavorites ? window.ArchiveFavorites.getFavoritesList() : [];
    if (list.length === 0) {
      alert('你的心选清单里还没有作品哦！先点亮几部心动的故事再来生成海报吧~');
      return;
    }

    const modal = ensurePosterModal();
    const loading = modal.querySelector('#favPosterLoading');
    const preview = modal.querySelector('#favPosterPreview');
    const img = modal.querySelector('#favPosterImg');
    const downloadBtn = modal.querySelector('#favPosterDownloadBtn');

    const pager=modal.querySelector('#favPosterPage'),pages=Math.ceil(list.length/PAGE_SIZE);
    pager.replaceChildren(...Array.from({length:pages},(_,i)=>new Option('第 '+(i+1)+' / '+pages+' 张',String(i))));
    modal.querySelector('#favPosterPages').hidden=pages<=1;
    let request=0;
    async function drawPage(){
      const token=++request;
      loading.innerHTML='<div class="fav-poster-loading__spinner"></div><p>正在生成手账长图海报…</p>';
      loading.hidden=false;preview.hidden=true;downloadBtn.removeAttribute('href');downloadBtn.setAttribute('aria-disabled','true');
      try{
        const dataUrl=await renderPosterCanvas(list,Number(pager.value));
        if(token!==request)return;
        img.src=dataUrl;downloadBtn.href=dataUrl;downloadBtn.removeAttribute('aria-disabled');
        downloadBtn.download=`我的心选清单长图-${new Date().toISOString().slice(0,10)}${pages>1?'-'+(Number(pager.value)+1):''}.png`;
        loading.hidden=true;preview.hidden=false;
      }catch(err){if(token===request){console.error('海报生成失败',err);loading.textContent='长图生成失败，请切换分段或重新打开。'}}
    }
    pager.onchange=drawPage;
    modal.classList.add('is-open');
    document.body.style.overflow = 'hidden';

    await drawPage();
  }

  // 挂载到全局
  window.ArchivePosterGenerator = {
    renderPosterCanvas,
    openPosterModal,
    ensurePosterModal
  };
})();

