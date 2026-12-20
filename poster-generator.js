/**
 * VISITOR'S FAVORITES SHARE POSTER GENERATOR (心选清单长图分享生成器)
 * 复古借阅卡与水彩拼贴风长图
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

  // 辅助：带圆角的矩形
  function roundRect(ctx, x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  // 辅助：文字单行截断
  function truncateText(ctx, text, maxWidth) {
    if (ctx.measureText(text).width <= maxWidth) return text;
    let t = text;
    while (t.length > 0 && ctx.measureText(t + '…').width > maxWidth) {
      t = t.slice(0, -1);
    }
    return t + '…';
  }

  // 辅助：格式化日期（如 "9月26日 18:25"）
  function formatPosterDate(ts) {
    const d = ts ? new Date(ts) : new Date();
    const m = d.getMonth() + 1;
    const date = d.getDate();
    const h = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${m}月${date}日 ${h}:${min}`;
  }

  // 核心：在 Canvas 上渲染复古借阅卡长图
  const PAGE_SIZE = 12; // safe, high-resolution canvas size even on mobile.
  async function renderPosterCanvas(favoritesList, page = 0) {
    const width=750, pad=36, header=260, rowHeight=236, gap=16, footer=160;
    const pages=Math.max(1,Math.ceil(favoritesList.length/PAGE_SIZE));
    page=Math.min(pages-1,Math.max(0,Number(page)||0));
    const list=favoritesList.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE);
    const height=header+list.length*(rowHeight+gap)+footer;
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d');
    const root=/\/works\/work-\d+\.html$/.test(location.pathname)?'../':'';
    // Use installed CJK fonts first, then the repository font as a portable fallback.
    if(typeof FontFace==='function'&&document.fonts&&![...document.fonts].some(f=>f.family==='ArchivePosterCJK')){
      try{const face=new FontFace('ArchivePosterCJK','url('+root+'FZLTSJW.TTF)');
        await Promise.race([face.load().then(f=>document.fonts.add(f)),new Promise(resolve=>setTimeout(resolve,2500))])
      }catch{}
    }
    let map={};
    try{const r=await fetch(root+'new-cover-mapping.json',{cache:'no-store',signal:AbortSignal.timeout(2500)});if(r.ok)map=await r.json()}catch{}
    const [background,art,...covers]=await Promise.all([
      loadImage(root+'assets/favorites/favoriteslibrary_card_bg.jpg'),
      Promise.all(Array.from({length:14},(_,i)=>loadImage(root+'assets/favorites/stickers_cut_v2/sticker_'+String(i+1).padStart(2,'0')+'.png'))),
      ...list.map(async w=>{
        const file=map[w.id]?.file;
        const fallback=window.gardenCover?.(w.id);
        const src=file?root+'assets/covers/'+encodeURIComponent(file):fallback?root+fallback:'';
        return (src&&await loadImage(src)) || await loadImage(root+'assets/covers/'+w.id+'.png') || await loadImage(root+'assets/covers/'+w.id+'.jpg')
      })
    ]);
    const [oval,tag,tape,wax,flower,clip,leaves,stars,angled,solid,hollow,heart,stamp,tiny]=art;
    const line=(x,y,x2,y2,color='#d7c7b2',lineWidth=1)=>{ctx.strokeStyle=color;ctx.lineWidth=lineWidth;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke()};
    const imageFit=(img,x,y,w,h,angle=0)=>{
      if(!img)return;
      const ratio=Math.min(w/img.naturalWidth,h/img.naturalHeight),iw=img.naturalWidth*ratio,ih=img.naturalHeight*ratio;
      ctx.save();ctx.translate(x+w/2,y+h/2);ctx.rotate(angle);ctx.globalCompositeOperation='multiply';ctx.drawImage(img,-iw/2,-ih/2,iw,ih);ctx.restore();
    };
    // Cotton paper, tiled without stretching a supplied image; ruled fallback.
    ctx.fillStyle='#f8f1e5';ctx.fillRect(0,0,width,height);
    if(background){
      const tileH=width*background.naturalHeight/background.naturalWidth;
      ctx.save();ctx.globalAlpha=.20;
      for(let y=23;y<height;y+=tileH)ctx.drawImage(background,0,y,width,tileH);
      ctx.restore();
    }
    if(!background)for(let y=36;y<height;y+=32)line(22,y,width-22,y,'#e0d3bf');
    ctx.strokeStyle='#b9a68c';ctx.lineWidth=2;ctx.strokeRect(17,17,width-34,height-34);
    line(25,header-20,width-25,header-20,'#8a514c',2);
    ctx.textAlign='left';ctx.fillStyle='#824741';ctx.font='bold 21px Georgia, serif';ctx.fillText("MY BOOKMARKS",pad,62);
    ctx.fillStyle='#322b24';ctx.font='bold 43px "Noto Serif SC", "Songti SC", "Noto Serif CJK SC", SimSun, ArchivePosterCJK, serif';ctx.fillText('我的心选清单',pad,117);
    ctx.fillStyle='#5a6251';ctx.font='24px "Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", ArchivePosterCJK, sans-serif';
    ctx.fillText('共 '+favoritesList.length+' 部'+(pages>1?' · 第 '+(page+1)+' / '+pages+' 页':''),pad,166);
    // Keep the date inside the printable part of the stamp or tag.
    const date=new Date(), useTag=tag && (page%2 || !stamp);
    if(useTag){ctx.save();ctx.beginPath();ctx.rect(428,18,74,212);ctx.clip();imageFit(tag,422,18,90,212);ctx.restore()}
    else {ctx.save();ctx.beginPath();ctx.rect(375,48,174,159);ctx.clip();imageFit(stamp,375,33,174,174);ctx.restore();}
    ctx.save();ctx.textAlign='center';ctx.fillStyle='#644332';
    ctx.font='bold 19px Georgia,serif';
    const cx=useTag?467:462,cy=useTag?188:120;
    if(useTag)ctx.font='bold 15px Georgia,serif';ctx.fillText(String(date.getFullYear()),cx,cy-5);
    ctx.font=useTag?'bold 15px Georgia,serif':'bold 20px Georgia,serif';
    ctx.fillText(String(date.getMonth()+1).padStart(2,'0')+' / '+String(date.getDate()).padStart(2,'0'),cx,cy+21);
    ctx.restore();
    imageFit(flower,546,24,156,200,.09);
    imageFit(stars,302,59,76,76,.08);
    imageFit([solid,hollow,heart,tiny][page%4],282,119,45,45,-.1);
    const fasteners=[tape,clip,leaves,angled];
    for(let i=0;i<list.length;i++){
      const item=list[i],y=header+i*(rowHeight+gap),x=pad,w=width-2*pad;
      // Individual lending slip with a discreet paper shadow.
      ctx.fillStyle='#d8c9b580';ctx.fillRect(x+4,y+5,w,rowHeight);
      ctx.fillStyle='#fffaf0';ctx.fillRect(x,y,w,rowHeight);ctx.strokeStyle='#dac9b3';ctx.lineWidth=1.5;ctx.strokeRect(x,y,w,rowHeight);
      line(x+194,y+16,x+194,y+rowHeight-16,'#dfd0bb');
      const px=x+18,py=y+21,pw=154,ph=181;
      ctx.save();ctx.shadowColor='#392b1d30';ctx.shadowBlur=9;ctx.shadowOffsetY=4;ctx.fillStyle='#fffdf6';ctx.fillRect(px,py,pw,ph);ctx.restore();
      const ix=px+4,iy=py+4,iw=pw-8,ih=ph-8,img=covers[i];
      ctx.fillStyle='#e9dfcc';ctx.fillRect(ix,iy,iw,ih);
      if(img){
        const ratio=Math.max(iw/img.naturalWidth,ih/img.naturalHeight),sw=iw/ratio,sh=ih/ratio;
        ctx.drawImage(img,(img.naturalWidth-sw)/2,(img.naturalHeight-sh)/2,sw,sh,ix,iy,iw,ih);
      }else{ctx.fillStyle='#8b7964';ctx.font='20px "Noto Serif CJK SC", SimSun, ArchivePosterCJK, serif';ctx.textAlign='center';ctx.fillText('待补封面',ix+iw/2,iy+ih/2)}
      const k=i%4;
      if(fasteners[k]){
        ctx.save();
        const fx=k%2?px+pw-50:px-17,fy=py-25;
        ctx.translate(fx+34,fy+35);ctx.rotate(k%2 ? .1 :-Math.PI/18);
        // The original cutouts include small remnants at the edges.
        ctx.beginPath();ctx.rect(-35,k===2?-30:-35,70,70);ctx.clip();
        const f=fasteners[k],r=Math.min(68/f.naturalWidth,70/f.naturalHeight);
        ctx.drawImage(f,-f.naturalWidth*r/2,-f.naturalHeight*r/2,f.naturalWidth*r,f.naturalHeight*r);
        ctx.restore();
      }
      const tx=x+212,mw=w-232;ctx.textAlign='left';
      ctx.fillStyle='#776657';ctx.font='22px "Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", ArchivePosterCJK, sans-serif';ctx.fillText(truncateText(ctx,[item.platform||'同人',item.status].filter(Boolean).join(' · '),mw),tx,y+42);
      ctx.fillStyle='#352b23';ctx.font='bold 30px "Noto Serif SC", "Songti SC", "Noto Serif CJK SC", SimSun, ArchivePosterCJK, serif';
      let title=String(item.name||'未命名作品'),first=title;
      while(first.length>1&&ctx.measureText(first).width>mw)first=first.slice(0,-1);
      ctx.fillText(first,tx,y+85);
      if(first.length<title.length)ctx.fillText(truncateText(ctx,title.slice(first.length),mw),tx,y+119);
      ctx.fillStyle='#8a5241';ctx.font='23px "Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", ArchivePosterCJK, sans-serif';ctx.fillText(truncateText(ctx,item.rating||'暂无评分',mw),tx,y+151);
      ctx.fillStyle='#736c55';ctx.font='20px "Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", ArchivePosterCJK, sans-serif';ctx.fillText(truncateText(ctx,(item.tags||[]).slice(0,3).join(' · '),mw),tx,y+180);
      ctx.fillStyle='#826d58';ctx.font='20px "Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", ArchivePosterCJK, sans-serif';ctx.fillText('收藏于 '+(item.addedAt?formatPosterDate(item.addedAt):'未记录'),tx,y+211);
    }
    const fy=height-footer;line(pad,fy+14,width-pad,fy+14,'#9f8b71',1.5);
    ctx.fillStyle='#65584b';ctx.textAlign='left';ctx.font='bold 24px "Noto Serif SC", "Noto Serif CJK SC", "Songti SC", SimSun, ArchivePosterCJK, serif';ctx.fillText('閲読器作品記録 · 访客私人心选',pad,fy+72);
    ctx.font='20px Georgia, serif';ctx.fillStyle='#8a7968';ctx.fillText('keyanrenshi.xyz',pad,fy+108);
    ctx.save();ctx.globalAlpha=.58;imageFit(oval,437,fy+34,146,97,-.09);ctx.restore();
    ctx.save();ctx.beginPath();ctx.rect(568,fy+13,134,121);ctx.clip();imageFit(wax,568,fy+13,134,132,-Math.PI/15);ctx.restore();
    const png=canvas.toDataURL('image/png');if(png==='data:,')throw Error('设备不支持此画布大小');return png;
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

