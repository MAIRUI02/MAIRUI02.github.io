(() => {
  const find = id => document.getElementById(id);
  const tray = find('stamp-tray');
  const toggle = find('bunnyTab04');
  const stamp = find('paletasActiveStamp');
  const photo = find('celebrityHeroBanner');
  const items = tray.querySelector('.tray-items');
  const deskState = (window.celebrityDeskState && window.celebrityDeskState.read()) || {};
  function openTray(open) {
    tray.hidden = !open;
    toggle.setAttribute('aria-expanded',String(open));
    if(open) {
      find('paletasFortuneCard').hidden = true;
      find('close-tray').focus({preventScroll:true});
    }
    else toggle.focus({preventScroll:true});
  }
  function apply(theme,btn) {
    stamp.innerHTML = theme?.svg || '';
    photo.className = theme?.filterClass || '';
    for(const item of items.children) item.setAttribute('aria-pressed',String(item===btn));
    if(window.celebrityDeskState) window.celebrityDeskState.write({stamp: theme?.name || ''});
  }
  const btnByName = {};
  for(const theme of [...stampThemes].sort((a,b)=>Number(b.svg.includes('wearable'))-Number(a.svg.includes('wearable')))){
    const btn=document.createElement('button');
    btn.title=theme.name;
    btn.setAttribute('aria-label',theme.name);
    btn.setAttribute('aria-pressed',String(theme.name==='火漆信'));
    btn.innerHTML=theme.svg;
    btn.onclick=()=>apply(theme,btn);
    items.append(btn);
    btnByName[theme.name]=btn;
  }
  // 刷新后自动恢复上次布置的贴纸与色调
  const savedStamp = deskState.stamp;
  if(savedStamp && btnByName[savedStamp]){
    const theme=[...stampThemes].find(t=>t.name===savedStamp);
    if(theme) apply(theme, btnByName[savedStamp]);
  }
  toggle.onclick=()=>openTray(tray.hidden);
  find('clear-stamp').onclick=()=>apply(null,null);
  find('close-tray').onclick=()=>openTray(false);
  find('bunnyTab01').addEventListener('click',()=>{tray.hidden=true;toggle.setAttribute('aria-expanded','false')});
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape')return;
    if(!tray.hidden)openTray(false);
    if(!find('paletasFortuneCard').hidden)find('paletasFortuneClose').click();
  });
  const wall=document.querySelector('.desk-wall');
  for(const [i,name] of ['pink_07','pink_02','journal_02','ballet_08'].entries()){
    const img=new Image();
    img.src='assets/stickers/celebrity/'+name+'.png';
    img.alt='';
    img.className='art-sticker desk-edge';
    img.style.setProperty('--y',(150+i*213+Math.random()*68)+'px');
    wall.append(img);
  }

  // 卡片墙：稀疏随机小贴纸点缀（每行最多 1~2 张，其余保持干净）
  const cardStickers=['pink_10','journal_14','ballet_02','pink_08','journal_12','ballet_04','pink_04'];
  for(const grid of document.querySelectorAll('.desk-wall .celebrity-grid')){
    [...grid.children].forEach((card,i)=>{
      if(!card.classList.contains('card'))return;
      if(i%3===2)return;                 // 每行第 3 张保持干净
      if(Math.random()<0.42)return;      // 再随机留白一部分
      const src=cardStickers[Math.floor(Math.random()*cardStickers.length)];
      card.classList.add('has-sticker');
      card.style.setProperty('--sticker-src','url(assets/stickers/celebrity/'+src+'.png)');
      card.style.setProperty('--sticker-size',(28+Math.round(Math.random()*8))+'px');
      card.style.setProperty('--sticker-top',(-(9+Math.round(Math.random()*7)))+'px');
      card.style.setProperty(Math.random()<0.5?'--sticker-left':'--sticker-right',(-(8+Math.round(Math.random()*7)))+'px');
      card.style.setProperty('--sticker-rotate',(Math.random()*44-22).toFixed(1)+'deg');
    });
  }
})();