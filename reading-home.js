(() => {
  const catalog = document.getElementById('catalog');
  const cards = [...catalog.querySelectorAll('.card')];
  const metadata = new Map(WORKS.map(w => [w.id, w]));
  let limit=12, view='covers', ready=false;
  const selected=new Set();
  const controls=['search','platform','status','rating','garden-order'];
  const byId=id=>document.getElementById(id);
  const tagButtons=[...document.querySelectorAll('[data-tag]')];
  const views=[...document.querySelectorAll('[data-view]')];
  function updateControls(){
    tagButtons.forEach(b=>{
      const on=b.dataset.tag?selected.has(b.dataset.tag):!selected.size;
      b.classList.toggle('active',on);b.setAttribute('aria-pressed',on);
    });
    catalog.classList.toggle('room-list',view==='list');
    catalog.classList.toggle('shelf-source',view==='shelf');
    views.forEach(b=>b.setAttribute('aria-pressed',b.dataset.view===view));
    catalog.dispatchEvent(new Event('shelfchange'));
    if(!ready)return;
    const url=new URL(location.href);
    for(const key of controls){
      const val=byId(key).value;
      if(val && val!=='date')url.searchParams.set(key==='search'?'q':key,val);
      else url.searchParams.delete(key==='search'?'q':key);
    }
    url.searchParams.delete('tag');
    url.searchParams.delete('tags');
    selected.forEach(t=>url.searchParams.append('tags',t));
    url.searchParams.set('view',view);
    if(limit!==12)url.searchParams.set('limit',limit);else url.searchParams.delete('limit');
    history.replaceState(history.state,'',url);
  }
  const idOf = card => card.querySelector('a')?.getAttribute('href')?.match(/(work-\d+)\.html/)?.[1];
  cards.forEach(card => {
    catalog.append(card);
    const id = idOf(card), excerpt = window.WORK_EXCERPTS?.[id];
    if (excerpt) { const p = document.createElement('p'); p.className = 'room-excerpt'; p.textContent = /^\[/.test(excerpt) ? '查看完整 Repo 与作品资料。' : excerpt; card.querySelector('.stars')?.after(p); }
  });
  function refresh() {
    const q = document.getElementById('search').value.trim().toLowerCase();
    const platform = document.getElementById('platform').value;
    const status = document.getElementById('status').value;
    const rating = document.getElementById('rating').value;
    let count = 0;
    cards.forEach(card => {
      const w = metadata.get(idOf(card));
      const matches = w && (!q || window.storyTerms(w).includes(q)) && (!platform || w.platform === platform) && (!status || w.status === status) && (!rating || w.rating === rating) && [...selected].every(t=>w.tags.includes(t)) && (!window.ArchiveReadingProgress || window.ArchiveReadingProgress.matchesFilter(w));
      card.hidden = !matches || ++count > limit;
      if(!card.hidden) card.querySelectorAll('img').forEach(img=>img.loading='eager');
    });
    document.getElementById('count').textContent = `找到 ${count} 部作品 · 已显示 ${Math.min(count,limit)} 部`;
    document.getElementById('room-more').hidden = count <= limit;
    let empty = document.getElementById('room-empty');
    if (!empty) { empty = document.createElement('p'); empty.id = 'room-empty'; empty.innerHTML = '<img class="room-empty-sticker" src="assets/stickers/common/desk_06.png" alt="" aria-hidden="true"><span>花园里暂时还没找到这本，换个关键词试试？</span>'; catalog.after(empty); }
    empty.hidden = count !== 0 || view==="shelf";
    updateControls();
  }
  ['search','platform','status','rating'].forEach(id => document.getElementById(id).addEventListener(id === 'search' ? 'input' : 'change', () => {limit=12;refresh();}));
  document.getElementById('room-more').onclick = () => {limit += 12;refresh();};
  tagButtons.forEach(b=>b.onclick=()=>{
    const t=b.dataset.tag;
    if(!t)selected.clear(); else if(selected.has(t))selected.delete(t);else selected.add(t);
    limit=12;refresh();
  });
  byId('room-clear').onclick=()=>{controls.slice(0,4).forEach(key=>byId(key).value='');selected.clear();limit=12;refresh()};
  views.forEach(b=>b.onclick=()=>{
    view=b.dataset.view;
    try{localStorage.setItem('garden.view',view)}catch{}
    refresh();
  });
  // ---- 「随便翻一部」抽签预览彩蛋：先摇签，再弹出迷你拍立得预览 ----
  let eggEl = null, eggWork = null;
  function eggPitch(w) {
    const map = window.WORK_EXCERPTS || {};
    if (map[w.id]) return map[w.id].replace(/^[“”"']+|[“”"']+$/g, '');
    const t = (w.tags || []).join(' ');
    if (t.includes('HP')) return '霍格沃茨的走廊里藏着未言的秘密与少年人的执拗。';
    if (t.includes('古风') || t.includes('武侠') || t.includes('修仙')) return '红尘路远，江湖未老，字里行间自有柔肠。';
    if (t.includes('恋综') || t.includes('恋爱') || t.includes('玛丽苏')) return '心动是一场无法预谋的冒险。';
    if (t.includes('悬疑') || t.includes('推理')) return '迷局环生，真相藏于重重谎言之下。';
    return '一段值得静下心来品读的故事，等你开启。';
  }
  function ensureEgg() {
    if (eggEl) return eggEl;
    eggEl = document.createElement('div');
    eggEl.className = 'garden-egg';
    eggEl.hidden = true;
    eggEl.innerHTML = `
      <div class="garden-egg__backdrop" data-egg-close></div>
      <div class="garden-egg__card" role="dialog" aria-label="随手翻到的一部作品">
        <span class="garden-egg__tape" aria-hidden="true"></span>
        <button type="button" class="garden-egg__close" data-egg-close aria-label="关闭">✕</button>
        <div class="garden-egg__photo"><img alt=""></div>
        <p class="garden-egg__kicker">今日随手一翻 · 缘分</p>
        <h3 class="garden-egg__title"></h3>
        <p class="garden-egg__pitch"></p>
        <div class="garden-egg__actions">
          <a class="garden-egg__go" href="#">去看看 →</a>
          <button type="button" class="garden-egg__again">再翻一次 ↻</button>
        </div>
      </div>`;
    document.body.appendChild(eggEl);
    eggEl.addEventListener('click', e => { if (e.target.closest('[data-egg-close]')) closeEgg(); });
    eggEl.querySelector('.garden-egg__again').addEventListener('click', rollEgg);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !eggEl.hidden) closeEgg(); });
    return eggEl;
  }
  function closeEgg() {
    if (!eggEl) return;
    eggEl.classList.remove('is-open');
    setTimeout(() => { eggEl.hidden = true; }, 220);
  }
  function rollEgg() {
    if (typeof WORKS === 'undefined' || !WORKS.length) return;
    let pool = WORKS;
    if (WORKS.length > 1 && eggWork) pool = WORKS.filter(w => w.id !== eggWork.id);
    const w = pool[Math.floor(Math.random() * pool.length)];
    eggWork = w;
    const el = ensureEgg();
    el.hidden = false;
    requestAnimationFrame(() => el.classList.add('is-open'));
    el.querySelector('.garden-egg__photo img').src = (window.archiveCoverSrc && window.archiveCoverSrc(w.id)) || (window.gardenCover && window.gardenCover(w.id)) || ('assets/covers/' + w.id + '.jpg');
    el.querySelector('.garden-egg__title').textContent = w.name;
    el.querySelector('.garden-egg__pitch').textContent = eggPitch(w);
    el.querySelector('.garden-egg__go').href = 'works/' + w.id + '.html';
    const card = el.querySelector('.garden-egg__card');
    card.classList.remove('is-draw');
    void card.offsetWidth;
    card.classList.add('is-draw');
  }
  function activateEgg(btn) {
    if (btn) {
      btn.classList.remove('is-rolling');
      void btn.offsetWidth;
      btn.classList.add('is-rolling');
      setTimeout(() => btn.classList.remove('is-rolling'), 520);
    }
    setTimeout(rollEgg, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 360);
  }
  document.querySelector('[data-room-random]').onclick = function () { activateEgg(this); };
  document.addEventListener('DOMContentLoaded', () => {
    const randomBtn = document.getElementById('random');
    if (randomBtn) randomBtn.onclick = function (e) { e.preventDefault(); activateEgg(this); };
  });
  document.getElementById('room-total').textContent = `${WORKS.length} 部游玩记录`;
  const order = document.getElementById('garden-order');
  const featured = new Set([...document.querySelectorAll('.masterpiece-gallery .card')].map(idOf));
  function score(card) {
    const work = metadata.get(idOf(card));
    if (order.value === 'picks') return Number(featured.has(idOf(card)));
    if (order.value === 'stars') return work?.rating?.match(/★/g)?.length || 0;
    const parts = work?.updated?.match(/\d+/g)?.map(Number);
    if (!parts || parts.length < 3) return 0;
    const [year, month, day, hour = 0, minute = 0] = parts;
    return Date.UTC(year, month - 1, day, hour, minute);
  }
  function sortShelf() {
    cards.sort((a,b) => score(b) - score(a) || idOf(b).localeCompare(idOf(a)));
    catalog.append(...cards);
    limit = 12;
    refresh();
  }
  order.addEventListener('change', sortShelf);
  sortShelf();
  const shelf = document.getElementById('room-updates');
  // 「最近更新」轮播的封面跟随作品页：等 cover-mapping 应用完新封面后再克隆卡片封面，
  // 否则会拿到 HTML 里残留的旧封面。
  function buildRecentUpdates() {
    if (!shelf || shelf.dataset.built === 'true') return;
    for (const card of cards) {
      const work = metadata.get(idOf(card));
      const image = card.querySelector('.cover img');
      if (!image || !work) continue;
      const link = document.createElement('a');
      link.href = card.querySelector('a').getAttribute('href');
      const tags = (work.tags || []).filter(Boolean).slice(0, 3);
      const details = tags.length ? tags : [work.platform, work.status].filter(Boolean);
      link.dataset.details = details.join(' · ') || work.updated;
      link.setAttribute('aria-label', [work.name, link.dataset.details].join('，'));
      const cover = image.cloneNode(false);
      cover.removeAttribute('style');
      cover.alt = work.name;
      cover.loading = shelf.childElementCount < 6 ? 'eager' : 'lazy';
      const frame = image.closest('.cover');
      if (frame.classList.contains('phone-banner')) {
        link.classList.add('phone-banner');
        for (const key of ['--banner-ratio', '--banner-offset']) {
          link.style.setProperty(key, frame.style.getPropertyValue(key));
        }
      }
      link.append(cover);
      shelf.append(link);
      if (shelf.childElementCount === 12) break;
    }
    shelf.dataset.built = 'true';
    window.__archiveRoomUpdatesReady = true;
    document.dispatchEvent(new Event('archive:room-updates-ready'));
  }
  if (window.__archiveCoversApplied) buildRecentUpdates();
  else {
    document.addEventListener('archive:covers-applied', buildRecentUpdates, { once: true });
    setTimeout(buildRecentUpdates, 4000);
  }
  // 最近更新：为最新收录的 3 部作品加上纸胶带 NEW 角标
  const newestIds = new Set(
    [...WORKS]
      .map(w => ({ id: w.id, parts: (w.updated || '').match(/\d+/g)?.map(Number) || [] }))
      .filter(x => x.parts.length >= 3)
      .sort((a, b) => Date.UTC(b.parts[0], b.parts[1] - 1, b.parts[2], b.parts[3] || 0, b.parts[4] || 0)
                    - Date.UTC(a.parts[0], a.parts[1] - 1, a.parts[2], a.parts[3] || 0, a.parts[4] || 0))
      .slice(0, 3)
      .map(x => x.id)
  );
  function markNewUpdates() {
    if (!newestIds.size) return;
    shelf.querySelectorAll('.recent-card').forEach(card => {
      const link = card.closest('a[href]') || card.querySelector('a[href]');
      const m = (link?.getAttribute('href') || '').match(/work-(\d+)\.html/i);
      if (m && newestIds.has('work-' + m[1])) card.classList.add('is-new');
    });
  }
  new MutationObserver(markNewUpdates).observe(shelf, { childList: true, subtree: true });
  markNewUpdates();
  const query = document.getElementById('garden-query');
  const search = document.getElementById('search');
  search.addEventListener('input', () => { query.value = search.value; });
  document.getElementById('room-clear').addEventListener('click', () => { query.value = ''; });
  document.getElementById('garden-search').addEventListener('submit', event => {
    event.preventDefault();
    const value = query.value.trim();
    document.getElementById('room-clear').click();
    search.value = value;
    search.dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('works').focus({ preventScroll: true });
    document.getElementById('works').scrollIntoView();
  });
  document.getElementById('garden-all').onclick = () => {
    document.getElementById('room-clear').click();
    order.value = 'date';
    sortShelf();
  };
  const updateSaved=()=>{document.getElementById('room-saved-count').textContent=window.ArchiveFavorites?.getFavoritesList().length || 0;};
  window.addEventListener('archive:favorites:changed',updateSaved);window.addEventListener('storage',updateSaved);document.addEventListener('DOMContentLoaded',updateSaved);

  const menus = document.querySelectorAll('.topic-menu');
  function showMenu(openMenu) {
    for (const menu of menus) {
      const expanded = menu === openMenu;
      menu.querySelector('button').setAttribute('aria-expanded', String(expanded));
      menu.querySelector('div').hidden = !expanded;
    }
  }
  for (const menu of menus) {
    const trigger = menu.querySelector('button');
    menu.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse') showMenu(menu);
    });
    menu.addEventListener('pointerleave', event => {
      if (event.pointerType === 'mouse') showMenu(null);
    });
    trigger.addEventListener('click', event => {
      const isOpen = trigger.getAttribute('aria-expanded') === 'true';
      showMenu(event.pointerType === 'mouse' || !isOpen ? menu : null);
    });
    menu.addEventListener('focusout', event => {
      if (!menu.contains(event.relatedTarget)) showMenu(null);
    });
    menu.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        showMenu(null);
        trigger.focus();
      }
    });
  }
  document.addEventListener('click', event => {
    if (!event.target.closest('.topic-menu') || event.target.closest('.topic-menu a')) showMenu(null);
  });

  // Tags have their own destinations, separate from the work detail link.
  for (const group of document.querySelectorAll('.card-link .chips')) {
    group.closest('.card-link').after(group);
    for (const chip of group.querySelectorAll('span')) {
      const tag = chip.textContent.trim();
      const link = document.createElement('a');
      link.textContent = tag;
      link.href = 'index.html?tag=' + encodeURIComponent(tag) + '#works';
      chip.replaceWith(link);
    }
  }
  const dialog=document.getElementById('room-topic-dialog');document.querySelectorAll('[data-topic]').forEach(button=>button.onclick=()=>{dialog.querySelector('h2').textContent=button.dataset.topic;dialog.showModal();});document.getElementById('room-topic-close').onclick=()=>dialog.close();dialog.querySelector('a').onclick=()=>dialog.close();
  function restore(){
    ready=false;
    const params=new URLSearchParams(location.search);
    let preference;
    try{preference=localStorage.getItem('garden.view')}catch{}
    const requested=params.get('view')||preference;
    view=views.find(b=>b.dataset.view===requested)?.dataset.view||'covers';
    selected.clear();
    params.getAll('tags').forEach(t=>{if(tagButtons.some(b=>b.dataset.tag===t))selected.add(t)});
    for(const key of controls){
      const input=byId(key);
      if(key==='search') input.value=params.get('q')||params.get('tag')||'';
      else {input.value=params.get(key)||'';if(input.selectedIndex<0)input.selectedIndex=0}
    }
    query.value=search.value;sortShelf();
    limit=Math.max(12,Math.min(144,Number(params.get('limit'))||12));
    refresh();ready=true;
  }
  window.addEventListener('archive:progress:filter', () => { limit = 12; refresh(); });
  window.addEventListener('archive:progress:changed', e => { if (!e.detail?.workId) refresh(); });
  restore();window.addEventListener('popstate',restore);window.addEventListener('pageshow',restore);updateSaved();
})();
