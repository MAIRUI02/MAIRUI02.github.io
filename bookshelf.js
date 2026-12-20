/* Works shelf: the existing catalog remains the source for links and live covers. */
(() => {
  const integrated = document.body.classList.contains('reading-home');
  if (!integrated && document.body.dataset.archiveView !== 'works') return;
  const catalog = document.getElementById('catalog');
  if (!catalog || !window.WORKS) return;
  const finder = document.getElementById('works');
  const cards = new Map([...catalog.querySelectorAll('.card')].map(card => [card.querySelector('a')?.getAttribute('href')?.match(/(work-\d+)\.html/)?.[1], card]));
  const shelf = document.createElement('div');
  shelf.className = 'book-library';
  shelf.setAttribute('aria-label', '按标签分区的作品书架');
  catalog.before(shelf);
  if (integrated) { shelf.hidden = !catalog.classList.contains('shelf-source'); } else {
  catalog.classList.add('shelf-source');
  finder.classList.add('bookshelf-finder');
  finder.querySelector('.section-heading h2').textContent = '故事，等你抽出一本。';
  const hint = document.createElement('p');
  hint.className = 'shelf-hint';
  hint.textContent = '指尖掠过书脊，故事便露出一角。轻触一本，翻阅完整记录。';
  finder.querySelector('.section-heading').append(hint);
  }
  document.getElementById('count').setAttribute('role', 'status');
  ['platform', 'status', 'rating'].forEach((id, i) => document.getElementById(id).setAttribute('aria-label', ['筛选平台', '筛选作品状态', '筛选推荐指数'][i]));

  const groups = ['古风区', '现代区', '光影区', '真人区', '其他作品'];
  // 莫兰迪复古色循环：鼠尾草绿 · 豆沙粉 · 雾霾蓝 · 奶杏色 · 暗酒红
  const morandi = ['#8b9a80', '#b98f8c', '#8697a6', '#c6a97f', '#8a5759'];
  const lifts = [0, 8, -8, 4, -4];
  function category(work) {
    const tags = work.tags || [];
    // Explicit area tags take precedence over setting tags on adaptations.
    for (const area of ['光影区', '真人区', '古风区', '现代区']) if (tags.includes(area)) return area;
    if (tags.includes('古风')) return '古风区';
    return '其他作品';
  }
  const records = WORKS.filter(w => cards.has(w.id)).map((work, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'shelf-book';
    button.dataset.workId = work.id;
    const seed = Number(work.id.replace('work-', '')) || i;
    const tone = seed % morandi.length;
    button.style.setProperty('--book-color', morandi[tone]);
    button.style.setProperty('--book-height', `${210 + lifts[tone]}px`);
    button.style.setProperty('--book-width', `${46 + seed % 4 * 6}px`);
    button.style.setProperty('--book-lean', seed % 9 === 0 ? '-3deg' : seed % 11 === 0 ? '2deg' : '0deg');
    button.dataset.binding = ['cloth', 'lines', 'plain'][seed % 3];
    button.setAttribute('aria-label', `抽出${work.name}`);
    button.setAttribute('aria-haspopup', 'dialog');
    button.title = work.name;
    const title = document.createElement('span');
    title.className = 'shelf-spine-title';
    title.textContent = work.name.trim().replace(/^《([^》]+)》.*$/, '$1');
    const platform = document.createElement('span');
    platform.className = 'shelf-spine-platform';
    platform.textContent = work.platform || '作品记录';
    const volume = document.createElement('span');
    volume.className = 'shelf-volume';
    const spine = document.createElement('span');
    spine.className = 'shelf-spine';
    const glow = document.createElement('span');
    glow.className = 'shelf-spine-glow';
    glow.setAttribute('aria-hidden', 'true');
    spine.append(glow, title, platform);
    const face = document.createElement('span');
    face.className = 'shelf-front';
    face.setAttribute('aria-hidden', 'true');
    const pages = document.createElement('span');
    pages.className = 'shelf-pages';
    pages.setAttribute('aria-hidden', 'true');
    volume.append(spine, face, pages);
    if (work.rating === '★★★★★') {
      const ribbon = document.createElement('span');
      ribbon.className = 'shelf-ribbon';
      ribbon.textContent = '荐';
      ribbon.setAttribute('aria-hidden', 'true');
      spine.append(ribbon);
    }
    if (title.textContent.length > 13) button.classList.add('has-long-title');
    button.append(volume);
    button.addEventListener('click', () => openBook(work, button));
    return { work, button, face, glow, category: category(work), coverSignature: '', width: 46 + seed % 4 * 6 };
  });
  const empty = document.createElement('p');
  empty.className = 'shelf-empty';
  empty.textContent = '没有找到符合条件的作品，试试其他关键词或筛选条件。';
  const sections = groups.map(name => {
    const section = document.createElement('section');
    section.className = 'shelf-section';
    const heading = document.createElement('h3');
    heading.className = 'shelf-heading';
    const rows = document.createElement('div');
    rows.className = 'shelf-rows';
    section.append(heading, rows);
    shelf.append(section);
    return { name, section, heading, rows };
  });
  shelf.append(empty);
  let columns = 0;
  // 仅使用有平底的摆件贴纸（茶杯 · 灯笼 · 茶壶盆栽 · 咖啡壶花瓶书堆），去掉悬空的圆形花环贴纸。
  const propStickers = ['desk_05.png', 'books_04.png', 'books_03.png', 'books_02.png'];
  function shelfProp(file) {
    const prop = document.createElement('span');
    prop.className = 'shelf-prop';
    prop.setAttribute('aria-hidden', 'true');
    const image = document.createElement('img');
    image.src = `assets/stickers/common/${file}`;
    image.alt = '';
    image.loading = 'lazy';
    prop.append(image);
    return prop;
  }
  function render() {
    if(shelf.hidden)return;
    const nextColumns = Math.max(1, Math.floor((shelf.clientWidth - 32) / 76));
    columns = nextColumns;
    let total = 0;
    let propIndex = 0;
    sections.forEach(({ name, section, heading, rows }) => {
      const visible = records.filter(r => r.category === name && !cards.get(r.work.id).hidden).sort((a,b)=>cards.get(a.work.id).compareDocumentPosition(cards.get(b.work.id)) & 4 ? -1 : 1);
      total += visible.length;
      section.hidden = !visible.length;
      heading.textContent = `${name} · ${visible.length} 部`;
      // 书少时整排居中，不再死板贴左。
      rows.classList.toggle('is-centered', visible.length <= 5);
      rows.replaceChildren();
      let lastRow = null;
      let lastRowWidth = 0;
      for (let i = 0; i < visible.length; i += columns) {
        const row = document.createElement('div');
        row.className = 'shelf-rack';
        const rowRecords = visible.slice(i, i + columns);
        rowRecords.forEach((r, index) => {
          r.button.classList.toggle('is-edge', index >= rowRecords.length - 2);
          // 每排最后一本微微歪靠，像自然倚在书架上。
          r.button.classList.toggle('is-leaning', index === rowRecords.length - 1);
        });
        row.append(...rowRecords.map(r => r.button));
        rows.append(row);
        lastRow = row;
        lastRowWidth = rowRecords.reduce((sum, r) => sum + r.width, 0) + Math.max(0, rowRecords.length - 1) * 6;
      }
      // 书本 ≥ 7 本的分区不放摆件，把空间留给书。
      if (lastRow && visible.length < 7 && shelf.clientWidth - 32 - lastRowWidth >= 164) lastRow.append(shelfProp(propStickers[propIndex++ % propStickers.length]));
    });
    empty.hidden = total > 0;
  }
  catalog.addEventListener('shelfchange',()=>{shelf.hidden=!catalog.classList.contains('shelf-source');render()});
  new MutationObserver(render).observe(catalog, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
  new ResizeObserver(() => {
    const n = Math.max(1, Math.floor((shelf.clientWidth - 32) / 76));
    if (n !== columns) render();
  }).observe(shelf);

  const dialog = document.createElement('dialog');
  dialog.className = 'shelf-dialog';
  dialog.setAttribute('aria-labelledby', 'shelf-detail-title');
  dialog.innerHTML = '<button type="button" class="shelf-close" aria-label="关闭作品详情">×</button><div class="shelf-detail-layout"><div class="shelf-cover-slot"></div><div class="shelf-detail-copy"><p class="shelf-detail-category"></p><h2 id="shelf-detail-title"></h2><p class="shelf-detail-meta"></p><p class="shelf-detail-rating"></p><div class="shelf-detail-tags"></div><p class="shelf-detail-excerpt"></p><a class="shelf-open-work">打开作品 · 阅读完整 Repo</a></div></div>';
  document.body.append(dialog);
  const favorite = document.createElement('button');
  favorite.type = 'button';
  favorite.className = 'shelf-favorite';
  if (integrated) {
    const actions = document.createElement('div');
    actions.className = 'shelf-detail-actions';
    actions.append(dialog.querySelector('.shelf-open-work'), favorite);
    dialog.querySelector('.shelf-detail-layout').append(actions);
  } else {
    dialog.querySelector('.shelf-detail-copy').append(favorite);
  }
  let selected = null;
  let opener = null;
  let openingTimer;
  let closing = false;
  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function syncSpineCovers() {
    records.forEach(record => {
      const original = cards.get(record.work.id).querySelector('.cover img');
      const signature = original ? original.src + original.getAttribute('style') : 'fallback';
      if (signature === record.coverSignature) return;
      record.coverSignature = signature;
      record.glow.style.setProperty('--spine-cover', original ? `url("${original.src}")` : 'none');
      const image = original?.cloneNode(true);
      if (image) {
        image.loading = 'lazy';
        image.alt = '';
        image.removeAttribute('id');
        record.face.replaceChildren(image);
      } else {
        const fallback = document.createElement('span');
        fallback.className = 'shelf-front-fallback';
        fallback.textContent = record.work.name;
        record.face.replaceChildren(fallback);
      }
    });
  }
  function syncFavorite() {
    const saved = !!(selected && window.ArchiveFavorites?.isFavorited(selected.id));
    favorite.textContent = saved ? '已收藏 · 点击取消' : '加入心选收藏';
    favorite.setAttribute('aria-pressed', String(saved));
    favorite.hidden = !window.ArchiveFavorites;
  }
  favorite.onclick = () => {
    if (selected) window.ArchiveFavorites?.toggleFavorite(selected.id, selected);
    syncFavorite();
  };
  window.addEventListener('archive:favorites:changed', syncFavorite);
  function syncCover() {
    if (!selected) return;
    const original = cards.get(selected.id).querySelector('.cover');
    const slot = dialog.querySelector('.shelf-cover-slot');
    if (original) {
      const cover = original.cloneNode(true);
      cover.querySelectorAll('small').forEach(el => el.remove());
      const image = cover.querySelector('img');
      if (image) { image.loading = 'eager'; image.alt = selected.name + '封面'; }
      slot.replaceChildren(cover);
    } else slot.textContent = selected.name;
  }
  // Cover mappings may arrive after the user opens a book.
  new MutationObserver(() => { syncSpineCovers(); if (dialog.open) syncCover(); }).observe(catalog, { subtree: true, childList: true, attributes: true, attributeFilter: ['src', 'style'] });
  function openBook(work, button) {
    clearTimeout(openingTimer);
    if (closing) return;
    opener?.classList.remove('is-pulled');
    selected = work;
    syncFavorite();
    opener = button;
    button.classList.add('is-pulled');
    dialog.querySelector('#shelf-detail-title').textContent = work.name;
    dialog.querySelector('.shelf-detail-category').textContent = category(work);
    dialog.querySelector('.shelf-detail-meta').textContent = [work.platform, work.status, work.playStatus].filter(Boolean).join(' · ');
    dialog.querySelector('.shelf-detail-rating').textContent = work.rating ? `推荐指数 ${work.rating}` : '暂未评分';
    window.ArchiveReadingProgress?.renderDialogWidget(dialog.querySelector('.shelf-detail-layout'), work);
    const tags = dialog.querySelector('.shelf-detail-tags');
    tags.replaceChildren(...(work.tags || []).map(tag => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = tag;
      b.onclick = () => {
        dialog.close();
        const input = document.getElementById('search');
        input.value = tag;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.focus();
      };
      return b;
    }));
    const raw = window.WORK_EXCERPTS?.[work.id] || '';
    const excerpt = raw.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/https?:\/\/\S+/g, '').trim();
    const decoder = document.createElement('textarea');
    decoder.innerHTML = excerpt;
    dialog.querySelector('.shelf-detail-excerpt').textContent = decoder.value || (work.characters ? `攻略角色：${work.characters}` : '作品详情与阅读记录，收录在完整 Repo 中。');
    dialog.querySelector('.shelf-open-work').href = cards.get(work.id).querySelector('a').getAttribute('href');
    syncCover();
    openingTimer = setTimeout(() => {
      if (!dialog.open) {
        dialog.showModal();
        dialog.scrollTop = 0;
        document.documentElement.classList.add('shelf-modal-open');
        animateCover(false);
      }
    }, reducedMotion() || !button.matches('.shelf-book') ? 0 : 360);
  }
  function animateCover(returning) {
    const cover = dialog.querySelector('.shelf-cover-slot');
    if (reducedMotion() || !cover || !opener?.isConnected || !opener.matches('.shelf-book')) return null;
    const from = opener.getBoundingClientRect();
    const to = cover.getBoundingClientRect();
    const transform = `translate(${from.left - to.left}px,${from.top - to.top}px) scale(${from.width / to.width},${from.height / to.height}) rotateY(-70deg)`;
    return cover.animate(returning ? [{ transform: 'none', opacity: 1 }, { transform, opacity: 0 }] : [{ transform, opacity: 0.3 }, { transform: 'none', opacity: 1 }], { duration: returning ? 260 : 520, easing: 'cubic-bezier(.2,.75,.2,1)', fill: 'none' });
  }
  async function closeBook() {
    if (closing || !dialog.open) return;
    closing = true;
    dialog.classList.add('is-closing');
    const animation = animateCover(true);
    if (animation) await animation.finished.catch(() => {});
    dialog.close();
    dialog.classList.remove('is-closing');
    closing = false;
  }
  dialog.querySelector('.shelf-close').onclick = closeBook;
  dialog.addEventListener('cancel', event => { event.preventDefault(); closeBook(); });
  dialog.addEventListener('click', e => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeBook();
  });
  dialog.addEventListener('close', () => { document.documentElement.classList.remove('shelf-modal-open'); opener?.classList.remove('is-pulled'); opener?.focus(); selected = null; });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !dialog.open) { clearTimeout(openingTimer); opener?.classList.remove('is-pulled'); }
  });
  if (integrated) {
    const works = new Map(window.WORKS.map(work => [work.id, work]));
    cards.forEach((card, id) => {
      const link = card.querySelector('.card-link');
      if (!link || !works.has(id)) return;
      link.setAttribute('aria-haspopup', 'dialog');
      link.addEventListener('click', event => {
        if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.target.closest('button')) return;
        event.preventDefault();
        openBook(works.get(id), link);
      });
    });
    window.addEventListener('archive:open-book', ({ detail }) => {
      if (works.has(detail.id) && cards.has(detail.id)) openBook(works.get(detail.id), detail.trigger);
    });
  }

  function syncAllProgressSpines() {
    records.forEach(r => window.ArchiveReadingProgress?.decorateSpine(r.button, r.work.id));
  }
  window.addEventListener('archive:progress:changed', e => {
    const id = e.detail?.workId;
    if (id) {
      const rec = records.find(r => r.work.id === id);
      if (rec) window.ArchiveReadingProgress?.decorateSpine(rec.button, id);
    } else {
      syncAllProgressSpines();
    }
  });
  syncSpineCovers();
  render();
  syncAllProgressSpines();
})();
