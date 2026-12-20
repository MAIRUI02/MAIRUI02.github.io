// Shared public navigation and reading state. Works from file:// and static hosting.
(() => {
  const $ = s => document.querySelector(s);
  const all = s => [...document.querySelectorAll(s)];
  const base = '';
  const page = location.pathname.split('/').pop().replace('.html','') || 'index';
  const names = {index:'首页',works:'作品库',masterworks:'殿堂级',profile:'关于馆主',hogwarts:'霍格沃茨特快',celebrity:'真人区',favorites:'我的书签',search:'故事检索室',random:'花园抽签'};
  const params = new URLSearchParams(location.search);
  const el = (tag,text,cls) => {const node=document.createElement(tag);node.textContent=text; if(cls)node.className=cls;return node};
  const link = (text,url,cls) => {const node=el('a',text,cls);node.href=url;return node};
  const works = window.WORKS || [];
  const meta = new Map(works.map(w=>[w.id,w]));
  const body=document.body;
  body.dataset.garden=page;
  document.title=(page==='index'?'私人阅览室':names[page])+'｜磕研人士';
  const home=base+'index.html';
  const nav=el('header','','garden-nav');
  nav.innerHTML=`<a class="gn-brand" href="${home}"><img src="${base}assets/stickers/common/lotus_logo.png" width="42" height="34" alt="">磕研人士</a>
  <nav aria-label="主导航" id="gn-links">
    <a data-page="index" href="${home}">首页</a>
    <a data-page="works" href="${home}#works">作品库</a>
    <a data-page="masterworks" href="${base}masterworks.html">殿堂级</a>
    <div class="gn-sections">
      <button type="button" class="gn-trigger" aria-expanded="false" aria-controls="gn-panel">分区专栏</button>
      <div id="gn-panel" inert><div class="gn-options">
      <span class="gn-glide" aria-hidden="true"></span>
      <a data-page="hogwarts" href="${base}hogwarts.html">霍格沃茨特快<small>按学院和世代选故事</small></a>
      <a data-page="celebrity" href="${base}celebrity.html">真人区<small>人物与团体索引</small></a>
      <a href="${home}#topics">专题预告</a>
      </div></div>
    </div>
    <a data-page="profile" href="${base}profile.html">关于馆主</a>
  </nav>
  <a data-page="search" href="${base}search.html" aria-label="故事检索室" class="gn-search"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg></a>
  <a data-page="favorites" href="${base}favorites.html" class="gn-saved">♡ 我的书签 <span id="room-saved-count"></span></a>
  <button aria-label="阅读目录" aria-expanded="false" aria-controls="gn-links" class="gn-menu">☰</button>`;
  const old=$('.room-header,nav.archive-nav,nav.top');
  if(old)old.replaceWith(nav);else body.prepend(nav);
  const menu=$('.gn-menu'), sections=$('.gn-sections');
  const trigger=$('.gn-trigger'), panel=$('#gn-panel'), options=$('.gn-options'), glide=$('.gn-glide');
  const desktop=matchMedia('(min-width:956px)');
  let leaveTimer;
  options.querySelectorAll('a').forEach((item,i)=>item.style.setProperty('--delay',35+i*42+'ms'));
  function moveGlide(item){
    if(item){
      glide.style.transform='translateY('+item.offsetTop+'px)';
      glide.style.height=item.offsetHeight+'px';
    }
    glide.classList.toggle('visible',!!item);
  }
  function setSections(open){
    clearTimeout(leaveTimer);
    trigger.setAttribute('aria-expanded',String(open));
    panel.inert=!open;
    moveGlide(open ? options.querySelector('[aria-current]') : null);
  }
  sections.addEventListener('pointerenter',e=>{
    if(desktop.matches && e.pointerType==='mouse')setSections(true);
  });
  sections.addEventListener('pointerleave',()=>{
    if(desktop.matches && !sections.querySelector(':focus-visible')){
      leaveTimer=setTimeout(()=>setSections(false),110);
    }
  });
  sections.addEventListener('focusin',e=>{
    clearTimeout(leaveTimer);
    if(e.target===trigger && trigger.matches(':focus-visible'))setSections(true);
    else if(e.target.matches('a'))moveGlide(e.target);
  });
  sections.addEventListener('focusout',e=>{
    if(!sections.contains(e.relatedTarget))setSections(false);
  });
  // 桌面鼠标移入已经展开，紧接着的单击不应把菜单关掉。
  trigger.onclick=e=>setSections(panel.inert || (desktop.matches && e.pointerType==='mouse'));
  options.addEventListener('pointerover',e=>{
    const item=e.target.closest('a');
    if(item)moveGlide(item);
  });
  options.addEventListener('pointerleave',()=>moveGlide(options.querySelector('a:focus-visible') || options.querySelector('[aria-current]')));
  function close(){nav.classList.remove('expanded');menu.setAttribute('aria-expanded','false');setSections(false)}
  menu.onclick=()=>{
    if(nav.classList.contains('expanded'))close();
    else {nav.classList.add('expanded');menu.setAttribute('aria-expanded','true')}
  };
  desktop.addEventListener('change',close);
  document.addEventListener('click',e=>{if(!nav.contains(e.target)||e.target.closest('a'))close()});
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape')return;
    if(!panel.inert){trigger.focus();setSections(false)}
    else if(nav.classList.contains('expanded')){close();menu.focus()}
  });
  function highlight(){
    const current=page==='index'&&location.hash==='#works'?'works':page;
    nav.querySelectorAll('[data-page]').forEach(a=>a.dataset.page===current?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  }
  highlight();window.addEventListener('hashchange',highlight);
  function count(){ $('#room-saved-count').textContent=window.ArchiveFavorites?.getFavoritesList().length||0 }
  window.addEventListener('storage',count);window.addEventListener('archive:favorites:changed',count);window.addEventListener('pageshow',count);count();
  const foot=$('body > footer') || body.appendChild(el('footer',''));
  foot.id='garden-foot';
  foot.replaceChildren(link('磕研人士 · 私人阅览室',home),link('回到顶部 ↑','#top'));
  if(page!=='hogwarts'){
    const separator=el('img','','art-sticker');
    separator.src=base+'assets/stickers/common/books_06.png';
    separator.alt='';
    foot.firstChild.after(separator);
  }
  if(!body.id)body.id='top';
  if(page==='hogwarts'){
    const choices=all('[data-house]');
    const hpRoles = work => Array.isArray(work?.hpCharacters) ? work.hpCharacters : [];
    const houseIds = new Set(all('[data-house-results] .card-link').map(link => link.href.match(/work-\d+/)?.[0]));
    const fields=el('div','','gn-filters');
    const controls=['世代','作品状态','角色'].map((name,i)=>{
      const input=el('select','');input.setAttribute('aria-label',name);
      const values=i===0?['亲世代','子世代']:i===1?['完结','连载中','断更']:
        [...new Set(works.filter(w=>houseIds.has(w.id)).flatMap(hpRoles))];
      input.add(new Option('全部'+name,''));values.forEach(v=>input.add(new Option(v,v)));fields.append(input);return input;
    });
    const feedback=el('span','');fields.append(feedback);
    $('#express-hint').after(fields);fields.hidden=true;
    function filter(){
      const current=$('[data-house-results]:not([hidden])');
      if(!current)return;
      fields.hidden=false;
      const [era,status,character]=controls.map(input=>input.value);
      let n=0;
      for(const card of current.querySelectorAll('.card')){
        const work=meta.get(card.querySelector('a').href.match(/work-\d+/)?.[0]);
        card.hidden=Boolean((era&&!work?.tags?.includes(era))||(status&&work?.status!==status)||(character&&!hpRoles(work).includes(character)));
        if(!card.hidden)n++;
      }
      feedback.textContent=n?'共 '+n+' 部':'暂无匹配，请放宽筛选';
      const count=current.querySelector('.express-results__heading p:last-child');if(count)count.textContent=feedback.textContent;
      const url=new URL(location.href);
      url.searchParams.set('house',current.dataset.houseResults);
      controls.forEach((input,i)=>input.value?url.searchParams.set('hp'+i,input.value):url.searchParams.delete('hp'+i));
      history.replaceState(history.state,'',url);
    }
    controls.forEach((input,i)=>{input.value=params.get('hp'+i)||'';input.onchange=filter});
    document.addEventListener('garden:house',()=>{filter();fields.scrollIntoView({block:'start'})});
    document.addEventListener('DOMContentLoaded',()=>choices.find(b=>b.dataset.house===params.get('house'))?.click());
  }
  if(page==='masterworks'){
    const head=$('#masterworks .section-heading');
    head.querySelector('h2').setAttribute('id','gallery-title');
    const dots=el('nav','','gallery-dots');
    dots.setAttribute('aria-label','镇馆之宝快捷导航');
    const cards=all('#masterworks .card');
    cards.forEach((card,i)=>{
      const a=card.querySelector('.card-link'), wid=a.getAttribute('href').match(/work-\d+/)[0];
      const text=window.WORK_EXCERPTS?.[wid];
      const copy=a.querySelector('.card-body');
      const label='NO.'+String(i+1).padStart(2,'0');
      const number=el('small',label,'gn-number');
      copy.prepend(number);
      const cover=a.querySelector('.cover');
      const surround=el('div','','gilt');
      cover.before(surround);surround.append(cover);
      if(text&&!/^\[|^- /.test(text))copy.append(el('p',text,'gn-quote'));
      copy.append(el('span','阅读馆主手记 →','gn-more'));
      const work=meta.get(wid);
      if(work?.rating==='★★★★★'){
        const h3=card.querySelector('h3');
        if(h3)h3.after(el('span','馆主私藏 · 永久陈列','gn-keepsake'));
      }
      card.id='gallery-item-'+String(i+1).padStart(2,'0');
      const dot=el('button',label,'gallery-dots__dot');
      dot.type='button';
      dot.setAttribute('aria-label','前往 '+label);
      dot.onclick=()=>card.scrollIntoView({behavior:motion.matches?'auto':'smooth',block:'start'});
      dots.append(dot);
    });
    if(dots.children.length)$('#masterworks').append(dots);
    if(dots.children.length){
      const dotBtns=[...dots.children];
      let ticking=false;
      const syncDots=()=>{
        ticking=false;
        let current=0;
        cards.forEach((c,i)=>{if(c.getBoundingClientRect().top<=140)current=i});
        dotBtns.forEach((b,i)=>b.classList.toggle('is-current',i===current));
      };
      addEventListener('scroll',()=>{if(!ticking){ticking=true;requestAnimationFrame(syncDots)}},{passive:true});
      syncDots();
    }
  }
  if(page==='profile'){
    $('.profile-titlebar').textContent='A LETTER FROM THE CURATOR';
    $('.profile-copy .kicker').textContent='关于馆主';
    const stats=el('p','已收录 '+works.length+' 部作品　·　'+works.filter(w=>w.rating==='★★★★★').length+' 部五星推荐','gn-stats');
    $('#profile').append(stats);
  }
  if(page==='favorites'){
    const tools=$('.favorites-controls__right'), manage=el('details','','gn-manage');
    tools.before(manage);manage.append(el('summary','管理书签'),tools);
  }
  if(page==='index'){
    const filters=$('.filters');
    const trigger=el('button','筛选与排序','gn-filter-open');
    const done=el('button','查看结果','gn-filter-done');
    const shade=el('button','','gn-shade');shade.setAttribute('aria-label','关闭筛选');
    filters.before(trigger,shade);filters.append(done);
    function toggle(open){
      filters.classList.toggle('shown',open);
      shade.classList.toggle('shown',open);
      trigger.setAttribute('aria-expanded',String(open));
      if(open)filters.querySelector('button').focus();else trigger.focus();
    }
    trigger.onclick=()=>toggle(true);
    shade.onclick=done.onclick=()=>toggle(false);
    filters.addEventListener('keydown',e=>{if(e.key==='Escape')toggle(false)});
    const chips=el('div','','gn-active');
    trigger.after(chips);
    const summarize=()=>{
      chips.replaceChildren();
      for(const b of all('.room-tags [data-tag].active'))if(b.dataset.tag){
        const x=el('button',b.dataset.tag+' ×');x.onclick=()=>b.click();chips.append(x)
      }
      for(const input of all('.filters select'))if(input.value&&input.value!=='date'){
        const x=el('button',input.selectedOptions[0].text+' ×');
        x.onclick=()=>{input.selectedIndex=0;input.dispatchEvent(new Event('change',{bubbles:true}))};chips.append(x)
      }
      done.textContent='查看结果 · '+$('#count').textContent.split(' · ')[0];
    };
    new MutationObserver(summarize).observe($('#count'),{childList:true});summarize();
  }
  if(page==='search'||page==='index'){
    const hints=el('datalist','');hints.id='story-hints';
    const options=new Set(works.flatMap(w=>[w.name,...(w.characters||'').split(/[,，、]/),...(w.tags||[])]).map(s=>s.trim()).filter(x=>x&&x!=='暂无'));
    options.forEach(t=>hints.append(new Option(t,t)));body.append(hints);
    $('#story-query, #garden-query')?.setAttribute('list',hints.id);
  }
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  if(!motion.matches && 'IntersectionObserver' in window && ['index','masterworks'].includes(page)){
    const targets=all(page==='index'?'main > section:not([hidden])':'#masterworks .card');
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries){
        if(!entry.isIntersecting)continue;
        entry.target.classList.remove('reveal-pending');
        observer.unobserve(entry.target);
      }
    });
    for(const node of targets){
      if(!node.getClientRects().length || node.getBoundingClientRect().top<innerHeight)continue;
      node.classList.add('scroll-reveal','reveal-pending');
      observer.observe(node);
    }
    motion.addEventListener('change',()=>{
      observer.disconnect();
      targets.forEach(node=>node.classList.remove('reveal-pending','scroll-reveal'));
    },{once:true});
  }
})();
