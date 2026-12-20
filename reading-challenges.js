/**
 * Reading Challenges Module (收藏夹关联挑战)
 * Pure client-side localStorage persistence, integrates with:
 * - Cloudflare Worker proxy for 66rpg.com public favorites folders
 * - window.ArchiveFavorites (站内「我的书签」)
 * - window.ArchiveReadingProgress (progress sync + challenge.mp3 sound)
 */
(() => {
  'use strict';

  const STORAGE_KEY = 'archive_reading_challenges';
  const WORKER_KEY = 'archive_66rpg_worker_url';
  // Deploy cloudflare/66rpg-worker.js and fill your Worker URL here so all visitors can paste links directly:
  const DEFAULT_WORKER_URL = '';

  const OWNER_PRESET = {
    id: 'preset-66rpg-25557927',
    title: '剧情向/正在玩/追更',
    source: 'owner',
    sourceUrl: 'https://www.66rpg.com/favorites?folder=25557927',
    folderId: '25557927',
    items: [
      { id: '1677542', name: '（完结）姻缘劫', author: '我是YT', url: 'https://www.66rpg.com/game/1677542', thumb: 'https://pic.cgyouxi.com/orange/title/1768797700_3981.gif', workId: '', done: false },
      { id: '1570878', name: '【逃殺解谜】安乐颂', author: '清如城山露', url: 'https://www.66rpg.com/game/1570878', thumb: 'https://plat.cgyouxi.com/pic/thumb/36b9372e1369c26c8afb7f23f9cc1b40.jpg', workId: 'work-089', done: false },
      { id: '1621547', name: '老师，我可以喜欢你吗？', author: '咕咕精意呆布丁', url: 'https://www.66rpg.com/game/1621547', thumb: 'https://plat.cgyouxi.com/pic/thumb/3d6a560477e72907e1db16ae4cef8b3a.png', workId: '', done: false },
      { id: '1685185', name: '【完结】弥赛亚', author: 'Jkhyun1', url: 'https://www.66rpg.com/game/1685185', thumb: 'https://plat.cgyouxi.com/pic/thumb/ffff798a0740ed14cb30579663024a43.jpg', workId: '', done: false },
      { id: '1599538', name: '故意亲密❀全文完结', author: '不见烟楼子', url: 'https://www.66rpg.com/game/1599538', thumb: 'https://plat.cgyouxi.com/pic/thumb/e5081c055ad247d53aab3f2050cddeb7.jpg', workId: '', done: false },
      { id: '1076893', name: '并不十分娱乐圈2', author: '姬少倾在写版', url: 'https://www.66rpg.com/game/1076893', thumb: 'https://pic.cgyouxi.com/orange/upload/202608/112450496_f5a8f25cce5b9ee205c3bb2fac5d19c0.jpg', workId: '', done: false },
      { id: '1682645', name: '【HP】你想活出怎样的人生', author: '三打气泡水', url: 'https://www.66rpg.com/game/1682645', thumb: 'https://pic.cgyouxi.com/orange/title/5419b8b8a07e4f9c29d9880cfe38e340_81.jpg', workId: '', done: false },
      { id: '1657481', name: 'Fxxk this man-欧美', author: '小游不会游泳', url: 'https://www.66rpg.com/game/1657481', thumb: 'https://pic.cgyouxi.com/orange/title/1785446179_6273.gif', workId: '', done: false },
      { id: '1632646', name: '【HP】第八夜', author: '慎之介君', url: 'https://www.66rpg.com/game/1632646', thumb: 'https://plat.cgyouxi.com/pic/thumb/510883d5e6d62452a00e246200f19b83.png', workId: '', done: false },
      { id: '1677363', name: '【完结·GL】所言非虚', author: '夕与朝', url: 'https://www.66rpg.com/game/1677363', thumb: 'https://plat.cgyouxi.com/pic/thumb/999b67b5a864687138382c9fa649c49c.jpg', workId: '', done: false },
    ],
    completedAt: 0,
  };

  function safeRead(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }
  function safeWrite(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {}
  }

  function getWorkerUrl() {
    return (localStorage.getItem(WORKER_KEY) || DEFAULT_WORKER_URL || '').trim().replace(/\/+$/, '');
  }

  function getChallenges() {
    const list = safeRead(STORAGE_KEY, null);
    return Array.isArray(list) ? list : [];
  }
  function saveChallenges(list) {
    safeWrite(STORAGE_KEY, list);
  }

  function normalizeTitle(s) {
    return String(s || '')
      .replace(/[《》【】（）()❀·\-—\s]/g, '')
      .replace(/完结|全文|逃杀解谜|逃殺解谜|GL|HP/gi, '')
      .toLowerCase();
  }

  function findMatchingWorkId(name) {
    const works = window.WORKS || window.WORKS_DATA || [];
    const target = normalizeTitle(name);
    if (!target || target.length < 2) return '';
    for (const w of works) {
      const wn = normalizeTitle(w.name);
      if (wn && (wn === target || wn.includes(target) || target.includes(wn))) {
        return w.id;
      }
    }
    return '';
  }

  function extractFolderId(input) {
    const s = String(input || '').trim();
    if (/^\d{4,15}$/.test(s)) return s;
    const m = s.match(/[?&]folder=(\d{4,15})/);
    return m ? m[1] : '';
  }

  function isItemDone(item) {
    if (item.done) return true;
    if (item.workId && window.ArchiveReadingProgress) {
      const rec = window.ArchiveReadingProgress.getRecord(item.workId, 'visitor');
      if (rec && (rec.status === 'done' || rec.status === 'caught')) return true;
    }
    return false;
  }

  function checkCompletion(ch) {
    if (!ch.items.length) return false;
    const doneCount = ch.items.filter(isItemDone).length;
    const allDone = doneCount === ch.items.length;
    if (allDone && !ch.completedAt) {
      ch.completedAt = Date.now();
      window.ArchiveReadingProgress?.playSound?.('challenge');
      showChallengeBanner(`合集通关！「${ch.title}」全部 ${ch.items.length} 部已落印`);
      return true;
    }
    if (!allDone && ch.completedAt) {
      ch.completedAt = 0;
      return true;
    }
    return false;
  }

  function showChallengeBanner(msg) {
    const existing = document.querySelector('.rp-toast');
    if (existing) {
      existing.classList.add('is-achievement', 'is-show');
      existing.replaceChildren();
      const img = document.createElement('img');
      img.className = 'rp-toast-badge';
      img.src = 'assets/stickers/read/set3_08.png';
      img.alt = '';
      const span = document.createElement('span');
      span.textContent = msg;
      existing.append(img, span);
      setTimeout(() => existing.classList.remove('is-show'), 4500);
    }
  }

  async function fetch66rpgFolder(rawInput) {
    const folderId = extractFolderId(rawInput);
    if (!folderId) throw new Error('请输入有效的橙光收藏夹链接（包含 folder=数字）或纯数字 ID。');
    const worker = getWorkerUrl();
    if (!worker) throw new Error('尚未配置 Cloudflare Worker 地址。你可以先在下方填入已部署的 Worker URL，或改用「粘贴书名」创建。');
    const resp = await fetch(`${worker}/?folder=${encodeURIComponent(folderId)}`);
    const data = await resp.json().catch(() => null);
    if (!resp.ok || !data || !Array.isArray(data.games)) {
      throw new Error(data?.error || '未能读取该橙光收藏夹，请确认它是公开状态。');
    }
    return data;
  }

  // ---------- UI ----------
  let sectionEl = null;
  let dialogEl = null;
  const expanded = new Set();

  function sourceLabel(src) {
    if (src === '66rpg') return '橙光收藏夹';
    if (src === 'favorites') return '我的书签';
    if (src === 'owner') return '馆主示例';
    return '自建清单';
  }

  function render() {
    if (!sectionEl) return;
    const grid = sectionEl.querySelector('.rc-grid');
    grid.replaceChildren();
    const list = getChallenges();
    let dirty = false;

    if (!list.length) {
      const empty = document.createElement('p');
      empty.className = 'rc-empty';
      empty.textContent = '还没有关联的阅读挑战。点右上角「加入馆主示例」或「新建挑战」，把你的橙光收藏夹 / 站内书签变成清坑清单吧。';
      grid.append(empty);
      return;
    }

    for (const ch of list) {
      if (checkCompletion(ch)) dirty = true;
      const doneCount = ch.items.filter(isItemDone).length;
      const total = ch.items.length;
      const pct = total ? Math.round((doneCount / total) * 100) : 0;

      const card = document.createElement('div');
      card.className = 'rc-card' + (ch.completedAt ? ' is-complete' : '');

      const head = document.createElement('div');
      head.className = 'rc-card-head';
      const title = document.createElement('h4');
      title.className = 'rc-card-name';
      title.textContent = ch.title;
      const tag = document.createElement('span');
      tag.className = 'rc-source-tag';
      tag.textContent = sourceLabel(ch.source);
      head.append(title, tag);
      card.append(head);

      const meta = document.createElement('div');
      meta.className = 'rc-meta';
      meta.innerHTML = `<span>已完成 ${doneCount} / ${total} 部</span><span>${pct}%</span>`;
      card.append(meta);

      const bar = document.createElement('div');
      bar.className = 'rc-bar';
      bar.innerHTML = `<span style="width:${pct}%"></span>`;
      card.append(bar);

      const thumbs = ch.items.filter(it => it.thumb).slice(0, 6);
      if (thumbs.length) {
        const row = document.createElement('div');
        row.className = 'rc-thumbs';
        for (const it of thumbs) {
          const img = document.createElement('img');
          img.src = it.thumb;
          img.alt = it.name;
          img.loading = 'lazy';
          img.referrerPolicy = 'no-referrer';
          row.append(img);
        }
        card.append(row);
      }

      if (ch.completedAt) {
        const stamp = document.createElement('span');
        stamp.className = 'rc-stamp';
        stamp.textContent = '合集通关';
        card.append(stamp);
      }

      const actions = document.createElement('div');
      actions.className = 'rc-card-actions';
      const left = document.createElement('div');
      left.className = 'rc-left-actions';

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'rp-tool-btn';
      const isOpen = expanded.has(ch.id);
      toggleBtn.textContent = isOpen ? '收起清单' : '展开打卡';
      toggleBtn.onclick = () => {
        if (expanded.has(ch.id)) expanded.delete(ch.id);
        else expanded.add(ch.id);
        render();
      };
      left.append(toggleBtn);

      if (ch.sourceUrl) {
        const a = document.createElement('a');
        a.className = 'rc-link';
        a.href = ch.sourceUrl;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = '原收藏夹 ↗';
        left.append(a);
      }
      actions.append(left);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'rp-tool-btn';
      delBtn.textContent = '移除';
      delBtn.onclick = () => {
        if (!confirm(`确定移除挑战「${ch.title}」吗？（不会影响你的单本阅读进度）`)) return;
        saveChallenges(getChallenges().filter(x => x.id !== ch.id));
        render();
      };
      actions.append(delBtn);
      card.append(actions);

      if (isOpen) {
        const ul = document.createElement('div');
        ul.className = 'rc-list';
        for (const it of ch.items) {
          const itemDone = isItemDone(it);
          const row = document.createElement('div');
          row.className = 'rc-item' + (itemDone ? ' is-done' : '');
          const label = document.createElement('label');
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.checked = itemDone;
          cb.onchange = () => {
            it.done = cb.checked;
            if (!cb.checked && it.workId) {
              // keep linked record untouched, just uncheck local flag
            }
            window.ArchiveReadingProgress?.playSound?.(cb.checked ? 'tick' : 'undo');
            saveChallenges(list);
            render();
          };
          const span = document.createElement('span');
          span.textContent = it.name;
          label.append(cb, span);
          row.append(label);

          const targetUrl = it.workId ? `works/${it.workId}.html` : it.url;
          if (targetUrl) {
            const lk = document.createElement('a');
            lk.className = 'rc-item-link';
            lk.href = targetUrl;
            if (!it.workId) { lk.target = '_blank'; lk.rel = 'noopener noreferrer'; }
            lk.textContent = it.workId ? '站内' : '直达↗';
            row.append(lk);
          }
          ul.append(row);
        }
        card.append(ul);
      }

      grid.append(card);
    }

    if (dirty) saveChallenges(list);
  }

  function ensureDialog() {
    if (dialogEl) return dialogEl;
    dialogEl = document.createElement('dialog');
    dialogEl.className = 'rc-dialog';
    dialogEl.setAttribute('aria-label', '新建收藏夹挑战');
    document.body.append(dialogEl);

    let mode = '66rpg'; // 66rpg | favorites | manual

    function draw() {
      dialogEl.innerHTML = `
        <h3>新建收藏夹阅读挑战</h3>
        <div class="rc-tabs">
          <button type="button" class="rc-tab" data-rc-tab="66rpg" aria-pressed="${mode === '66rpg'}">橙光收藏夹链接</button>
          <button type="button" class="rc-tab" data-rc-tab="favorites" aria-pressed="${mode === 'favorites'}">关联我的书签</button>
          <button type="button" class="rc-tab" data-rc-tab="manual" aria-pressed="${mode === 'manual'}">粘贴书名清单</button>
        </div>
        <div class="rc-body"></div>
        <p class="rc-error" hidden></p>
        <div class="rc-dialog-actions">
          <button type="button" class="rp-tool-btn" data-rc-cancel>取消</button>
          <button type="button" class="rp-tool-btn rp-tool-btn--primary" data-rc-submit>生成挑战</button>
        </div>`;

      const body = dialogEl.querySelector('.rc-body');
      const errEl = dialogEl.querySelector('.rc-error');
      const submitBtn = dialogEl.querySelector('[data-rc-submit]');

      dialogEl.querySelectorAll('[data-rc-tab]').forEach(t => {
        t.onclick = () => { mode = t.dataset.rcTab; draw(); };
      });
      dialogEl.querySelector('[data-rc-cancel]').onclick = () => dialogEl.close();

      if (mode === '66rpg') {
        const wUrl = getWorkerUrl();
        body.innerHTML = `
          <label class="rc-field">橙光公开精选集链接（或 folder ID）
            <input name="folder" placeholder="https://www.66rpg.com/favorites?folder=25557927">
          </label>
          <label class="rc-field">Cloudflare Worker 代理地址（一次配置，永久有效）
            <input name="worker" value="${wUrl}" placeholder="https://your-worker.your-name.workers.dev">
          </label>
          <p class="rc-hint">部署仓库里的 <code>cloudflare/66rpg-worker.js</code> 后填入地址，访客粘贴任意公开橙光收藏夹即可自动同步作品列表与封面。</p>`;
        submitBtn.onclick = async () => {
          errEl.hidden = true;
          const folderVal = body.querySelector('[name="folder"]').value.trim();
          const workerVal = body.querySelector('[name="worker"]').value.trim();
          if (workerVal) localStorage.setItem(WORKER_KEY, workerVal);
          submitBtn.disabled = true;
          submitBtn.textContent = '读取中...';
          try {
            const data = await fetch66rpgFolder(folderVal);
            const items = data.games.map(g => ({
              id: g.id,
              name: g.name,
              author: g.author || '',
              thumb: g.thumb || '',
              url: g.url || '',
              workId: findMatchingWorkId(g.name),
              done: false,
            }));
            const list = getChallenges();
            list.unshift({
              id: 'ch-' + Date.now(),
              title: data.title || `橙光收藏夹 #${data.folderId}`,
              source: '66rpg',
              sourceUrl: data.sourceUrl,
              folderId: data.folderId,
              items,
              completedAt: 0,
            });
            saveChallenges(list);
            dialogEl.close();
            render();
          } catch (e) {
            errEl.textContent = e.message || '导入失败';
            errEl.hidden = false;
          } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = '生成挑战';
          }
        };
      } else if (mode === 'favorites') {
        const favs = window.ArchiveFavorites?.getFavoritesList?.() || [];
        body.innerHTML = `
          <label class="rc-field">挑战名称
            <input name="title" value="我的书签清坑挑战">
          </label>
          <p class="rc-hint">当前「我的书签」共有 <strong>${favs.length}</strong> 部作品，将自动同步站内阅读进度（读完自动勾选）。</p>`;
        submitBtn.disabled = !favs.length;
        submitBtn.onclick = () => {
          const titleVal = body.querySelector('[name="title"]').value.trim() || '我的书签清坑挑战';
          const items = favs.map(f => ({
            id: f.id,
            name: f.name || f.id,
            thumb: '',
            url: `works/${f.id}.html`,
            workId: f.id,
            done: false,
          }));
          const list = getChallenges();
          list.unshift({ id: 'ch-' + Date.now(), title: titleVal, source: 'favorites', sourceUrl: '', items, completedAt: 0 });
          saveChallenges(list);
          dialogEl.close();
          render();
        };
      } else {
        body.innerHTML = `
          <label class="rc-field">挑战名称
            <input name="title" placeholder="例如：寒假清坑清单">
          </label>
          <label class="rc-field">作品列表（一行一个书名）
            <textarea name="names" rows="5" placeholder="姻缘劫&#10;安乐颂&#10;弥赛亚"></textarea>
          </label>
          <p class="rc-hint">会自动尝试与站内作品库匹配；未收录的也可以直接手动勾选打卡。</p>`;
        submitBtn.disabled = false;
        submitBtn.onclick = () => {
          const titleVal = body.querySelector('[name="title"]').value.trim() || '我的清坑清单';
          const lines = body.querySelector('[name="names"]').value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
          if (!lines.length) {
            errEl.textContent = '请至少填写一部作品名称。';
            errEl.hidden = false;
            return;
          }
          const items = lines.map((name, idx) => ({
            id: `m-${Date.now()}-${idx}`,
            name,
            thumb: '',
            url: '',
            workId: findMatchingWorkId(name),
            done: false,
          }));
          const list = getChallenges();
          list.unshift({ id: 'ch-' + Date.now(), title: titleVal, source: 'manual', sourceUrl: '', items, completedAt: 0 });
          saveChallenges(list);
          dialogEl.close();
          render();
        };
      }
    }

    dialogEl._draw = draw;
    return dialogEl;
  }

  function addOwnerPreset() {
    const list = getChallenges();
    if (list.some(x => x.id === OWNER_PRESET.id)) {
      render();
      return;
    }
    const copy = JSON.parse(JSON.stringify(OWNER_PRESET));
    copy.items.forEach(it => {
      if (!it.workId) it.workId = findMatchingWorkId(it.name);
    });
    list.unshift(copy);
    saveChallenges(list);
    window.ArchiveReadingProgress?.playSound?.('tick');
    render();
  }

  function mount() {
    const hub = document.querySelector('.rp-hub');
    if (!hub || hub.querySelector('.rc-section')) return;
    sectionEl = document.createElement('div');
    sectionEl.className = 'rc-section';
    sectionEl.innerHTML = `
      <div class="rc-head">
        <h4 class="rc-title">收藏夹阅读挑战</h4>
        <div class="rc-head-actions">
          <button type="button" class="rp-tool-btn" data-rc-preset>加入馆主示例（橙光）</button>
          <button type="button" class="rp-tool-btn rp-tool-btn--primary" data-rc-new>+ 新建 / 导入收藏夹</button>
        </div>
      </div>
      <div class="rc-grid"></div>`;
    hub.append(sectionEl);

    sectionEl.querySelector('[data-rc-preset]').onclick = addOwnerPreset;
    sectionEl.querySelector('[data-rc-new]').onclick = () => {
      const d = ensureDialog();
      d._draw();
      d.showModal();
    };

    window.addEventListener('archive:progress:changed', render);
    render();
  }

  window.ArchiveReadingChallenges = { mount, render, fetch66rpgFolder, getWorkerUrl };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(mount, 50));
  } else {
    setTimeout(mount, 50);
  }
})();
