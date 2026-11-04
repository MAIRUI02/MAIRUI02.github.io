(() => {
  const catalog = document.getElementById('catalog');
  const cards = [...catalog.querySelectorAll('.card')];
  const metadata = new Map(WORKS.map(w => [w.id, w]));
  let limit = 12, selectedTag = '';
  const esc = value => String(value || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const idOf = card => card.querySelector('a')?.getAttribute('href')?.match(/(work-\d+)\.html/)?.[1];
  cards.sort((a,b) => idOf(a).localeCompare(idOf(b))).forEach(card => {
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
      const matches = w && (!q || [w.name, ...(w.tags || []), w.characters].join(' ').toLowerCase().includes(q)) && (!platform || w.platform === platform) && (!status || w.status === status) && (!rating || w.rating === rating) && (!selectedTag || w.tags.includes(selectedTag));
      card.hidden = !matches || ++count > limit;
      if(!card.hidden) card.querySelectorAll('img').forEach(img=>img.loading='eager');
    });
    document.getElementById('count').textContent = `找到 ${count} 部作品 · 已显示 ${Math.min(count,limit)} 部`;
    document.getElementById('room-more').hidden = count <= limit;
    let empty = document.getElementById('room-empty');
    if (!empty) { empty = document.createElement('p'); empty.id = 'room-empty'; empty.textContent = '没有找到对应的作品，试试其他关键词或清除筛选。'; catalog.after(empty); }
    empty.hidden = count !== 0;
  }
  ['search','platform','status','rating'].forEach(id => document.getElementById(id).addEventListener(id === 'search' ? 'input' : 'change', () => {limit=12;refresh();}));
  document.getElementById('room-more').onclick = () => {limit += 12;refresh();};
  document.querySelectorAll('[data-tag]').forEach(button => button.onclick = () => {selectedTag=button.dataset.tag;limit=12;document.querySelectorAll('[data-tag]').forEach(b=>b.classList.toggle('active',b===button));refresh();});
  document.getElementById('room-clear').onclick = () => {['search','platform','status','rating'].forEach(id=>document.getElementById(id).value='');selectedTag='';limit=12;document.querySelectorAll('[data-tag]').forEach(b=>b.classList.toggle('active',b.dataset.tag===''));refresh();};
  document.querySelectorAll('[data-view]').forEach(button=>button.onclick=()=>{catalog.classList.toggle('room-list',button.dataset.view==='list');document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));});
  document.querySelector('[data-room-random]').onclick=()=>document.getElementById('random').click();
  document.getElementById('room-total').textContent = `${WORKS.length} 部游玩记录 · 喜欢与不喜欢，都留在这里`;
  const parseDate = value => Date.parse(String(value).replace(/年|月/g,'/').replace('日','')) || 0;
  const updates = [...WORKS].filter(w=>window.WORK_EXCERPTS?.[w.id] && !/^- |^\[/.test(window.WORK_EXCERPTS[w.id])).sort((a,b)=>parseDate(b.updated)-parseDate(a.updated)).slice(0,3);
  document.getElementById('room-updates').innerHTML=updates.map(w=>{const card=cards.find(c=>idOf(c)===w.id);const img=card?.querySelector('img');const thumbnail=img?.getAttribute('src') || ({'work-120':'assets/reading-room/work-120.png','work-088':'assets/reading-room/work-088.png'}[w.id]);return `<a class="room-update" href="works/${esc(w.id)}.html">${thumbnail?`<img src="${esc(thumbnail)}" alt="${esc(w.name)}封面">`:''}<div><time>${esc(w.updated)}</time><h3>${esc(w.name)}</h3><p>${esc(window.WORK_EXCERPTS[w.id])}</p></div></a>`;}).join('');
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
      const sections = {HP: 'hogwarts.html', '真人区': 'celebrity.html'};
      link.href = sections[tag] || 'works.html?tag=' + encodeURIComponent(tag);
      chip.replaceWith(link);
    }
  }
  const dialog=document.getElementById('room-topic-dialog');document.querySelectorAll('[data-topic]').forEach(button=>button.onclick=()=>{dialog.querySelector('h2').textContent=button.dataset.topic;dialog.showModal();});document.getElementById('room-topic-close').onclick=()=>dialog.close();dialog.querySelector('a').onclick=()=>dialog.close();
  refresh();updateSaved();
})();
