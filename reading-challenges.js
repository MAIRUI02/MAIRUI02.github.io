/**
 * Reading Challenges Module (收藏夹关联挑战)
 * Pure client-side localStorage persistence, integrates with:
 * - Direct browser JSONP for 66rpg.com favorites folders (uses visitor's own login)
 * - window.ArchiveFavorites (站内「我的书签」)
 * - window.ArchiveReadingProgress (progress sync + challenge.mp3 sound)
 */
(() => {
  'use strict';

  const STORAGE_KEY = 'archive_reading_challenges';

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

  function loadJsonp(url, timeoutMs = 8000) {
    return new Promise((resolve, reject) => {
      const cbName = '__rp66rpg_' + Date.now() + '_' + Math.floor(Math.random() * 1e6);
      const script = document.createElement('script');
      let done = false;
      const cleanup = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        delete window[cbName];
        script.remove();
      };
      const timer = setTimeout(() => { cleanup(); reject(new Error('请求橙光接口超时')); }, timeoutMs);
      window[cbName] = (data) => { cleanup(); resolve(data); };
      script.onerror = () => { cleanup(); reject(new Error('无法直连橙光接口')); };
      script.src = url.replace('__CB__', cbName);
      document.head.append(script);
    });
  }

  // Also serialized into the bookmarklet. Keep all dependencies inside this function.
  async function readFolder(folderId, request, favFrom = '') {
    async function get(endpoint, params) {
      const query = new URLSearchParams({ folder: folderId, ...params, _: Date.now() });
      const res = await request('/ajax/friend/' + endpoint + '.json?' + query);
      if (Number(res?.status) !== 1 || !res.data) {
        throw new Error(res?.msg || '无法读取收藏夹，请检查登录状态和访问权限');
      }
      return res.data;
    }

    const info = await get('get_fav_folder', {});
    const owner = info.owner === true || Number(info.owner) === 1;
    const games = new Map();
    let expected = Number(info.f_count) || 0;

    async function collect(shared) {
      for (let page = 1; ; page++) {
        const params = { page, limit: 20 };
        const data = shared
          ? await get('get_friend_user_share_fav_game_list', { ...params, f_uid: info.uid, fav_from: favFrom })
          : await get('game_infos', { ...params, sort: 1, search: '' });
        expected = Math.max(expected, Number(data.count) || 0);
        const rows = data.games ?? data.list;
        if (!Array.isArray(rows)) throw new Error('第 ' + page + ' 页缺少作品列表');
        if (!rows.length) break;
        const before = games.size;
        for (const g of rows) {
          if (!g?.gindex || !g.gname) continue;
          const id = String(g.gindex);
          games.set(id, {
            id, name: String(g.gname).trim(),
            author: String(g.author_name || g.author_info?.uname || '').trim(),
            thumb: String(g.real_thumb || '').replace(/\\\//g, '/').replace(/^http:/i, 'https:'),
            updated: String(g.time_ymd || '').trim(),
            complete: String(g.is_complete) === '1',
            url: 'https://www.66rpg.com/game/' + id,
          });
        }
        if (games.size === before) {
          if (!expected || games.size < expected) throw new Error('第 ' + page + ' 页重复，已读取 ' + games.size + ' 部');
          break;
        }
        if (Number(info.f_count) > 0 && games.size >= expected) break;
      }
    }

    if (owner || !info.uid) {
      try {
        await collect(false);
      } catch (error) {
        if (!info.uid || Number(info.share) !== 1) throw error;
        games.clear();
      }
      if (info.uid && Number(info.share) === 1 && (!games.size || games.size < expected)) {
        games.clear();
        await collect(true);
      }
    } else {
      await collect(true);
    }
    if (games.size < expected) throw new Error('只读取到 ' + games.size + ' / ' + expected + ' 部，请检查橙光页面后重试');
    if (!games.size) throw new Error('收藏夹中没有可读取的作品');
    return {
      folderId, title: info.f_name || info.fname || info.name || info.folder_name || info.info?.name || '橙光收藏夹 #' + folderId,
      owner: info.uname || info.author_name || info.info?.uname || '',
      sourceUrl: 'https://www.66rpg.com/favorites?folder=' + folderId,
      count: games.size, games: [...games.values()],
    };
  }

  async function fetch66rpgFolder(rawInput) {
    const folderId = extractFolderId(rawInput);
    if (!folderId) throw new Error('请输入有效的橙光收藏夹链接（包含 folder=数字）或纯数字 ID。');
    return readFolder(folderId, path => loadJsonp('https://www.66rpg.com' + path + '&jsonCallBack=__CB__'));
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
      title.title = '双击可修改名称';
      const tag = document.createElement('span');
      tag.className = 'rc-source-tag';
      tag.textContent = sourceLabel(ch.source);
      head.append(title, tag);
      card.append(head);

      const startRename = () => {
        if (head.querySelector('.rc-name-input')) return;
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'rc-name-input';
        input.value = ch.title;
        input.maxLength = 60;
        input.setAttribute('aria-label', '修改挑战名称');
        let finished = false;
        const finish = (save) => {
          if (finished) return;
          finished = true;
          const next = input.value.trim();
          if (save && next && next !== ch.title) {
            ch.title = next;
            saveChallenges(list);
          }
          render();
        };
        input.onkeydown = (ev) => {
          if (ev.key === 'Enter') { ev.preventDefault(); finish(true); }
          else if (ev.key === 'Escape') { ev.preventDefault(); finish(false); }
        };
        input.onblur = () => finish(true);
        title.replaceWith(input);
        input.focus();
        input.select();
      };
      title.ondblclick = startRename;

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
          img.src = String(it.thumb).replace(/^http:/i, 'https:');
          img.alt = it.name;
          img.loading = 'lazy';
          img.referrerPolicy = 'no-referrer';
          img.onerror = () => { img.style.display = 'none'; };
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

      const right = document.createElement('div');
      right.className = 'rc-right-actions';

      const renameBtn = document.createElement('button');
      renameBtn.type = 'button';
      renameBtn.className = 'rp-tool-btn';
      renameBtn.textContent = '改名';
      renameBtn.onclick = startRename;
      right.append(renameBtn);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'rp-tool-btn';
      delBtn.textContent = '移除';
      delBtn.onclick = () => {
        if (!confirm(`确定移除挑战「${ch.title}」吗？（不会影响你的单本阅读进度）`)) return;
        saveChallenges(getChallenges().filter(x => x.id !== ch.id));
        render();
      };
      right.append(delBtn);
      actions.append(right);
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
            window.ArchiveReadingProgress?.playSound?.(cb.checked ? 'tick' : 'undo');
            saveChallenges(list);
            render();
          };
          const span = document.createElement('span');
          span.textContent = it.name;
          label.append(cb, span);
          row.append(label);

          const targetUrl = it.workId ? `works/${it.workId}.html` : it.url;
          const isOwnerMode = window.ArchiveReadingProgress?.getMode?.() === 'owner';
          if (isOwnerMode && !it.workId) {
            const addLink = document.createElement('a');
            addLink.className = 'rc-item-link rc-item-add';
            const params = new URLSearchParams({
              tab: 'create',
              rc_name: it.name || '',
              rc_platform: ch.source === '66rpg' || ch.source === 'owner' ? '橙光' : '其他',
              rc_url: it.url || '',
              rc_thumb: it.thumb || '',
              rc_id: it.id && /^\d+$/.test(String(it.id)) ? String(it.id) : '',
              rc_complete: it.complete ? '1' : '0',
            });
            addLink.href = 'studio.html?' + params.toString();
            addLink.target = '_blank';
            addLink.rel = 'noopener noreferrer';
            addLink.title = '打开馆主工作台预填并录入作品库（需馆主口令）';
            addLink.textContent = '+入库';
            row.append(addLink);
          }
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

  async function extractOn66rpg(read) {
    try {
      const query = new URLSearchParams(location.search);
      const id = query.get('folder');
      if (!/^\d+$/.test(id || '')) throw new Error('请在橙光收藏夹页面运行');
      if (location.hostname.startsWith('m.')) {
        const u = location.href.replace('//m.', '//www.');
        if (confirm('当前是橙光手机版页面，该页面没有列表接口。\n点「确定」自动切到电脑版，再运行一次脚本即可！')) {
          location.href = u;
        }
        return;
      }
      const result = await read(id, async path => {
        const response = await fetch(path, {
          credentials: 'same-origin', cache: 'no-store',
          headers: { 'X-Requested-With': 'XMLHttpRequest' },
        });
        if (!response.ok) throw new Error('橙光请求失败 ' + response.status);
        const ct = response.headers.get('content-type') || '';
        if (!ct.includes('json')) throw new Error('未返回 JSON 数据，请确认已登录并处于电脑版橙光收藏夹页');
        return response.json();
      }, query.get('fav_from') || '');
      const text = JSON.stringify(result);
      let copied = false;
      try { await navigator.clipboard.writeText(text); copied = true; } catch {}
      if (!copied) {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.append(ta);
        ta.select();
        try { copied = document.execCommand('copy'); } catch {} finally { ta.remove(); }
      }
      if (copied) {
        alert('已复制「' + result.title + '」共 ' + result.count + ' 部作品，请回到私人阅览室粘贴导入。');
        return;
      }
      window.__rcExport = text;
      const oldBtn = document.getElementById('rc-copy-float');
      if (oldBtn) oldBtn.remove();
      const btn = document.createElement('button');
      btn.id = 'rc-copy-float';
      btn.type = 'button';
      btn.textContent = '点我复制全部 ' + result.count + ' 部';
      btn.style.cssText = 'position:fixed;top:24px;left:24px;z-index:999999;padding:12px 20px;font-size:15px;font-weight:600;background:#5e7054;color:#fff;border:none;border-radius:10px;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.28)';
      btn.onclick = () => {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.append(ta);
        ta.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch {} finally { ta.remove(); }
        btn.remove();
        if (ok) alert('已复制全部 ' + result.count + ' 部作品，请回到私人阅览室粘贴导入。');
        else alert('复制仍受限，请在控制台手动执行 copy(window.__rcExport)');
      };
      document.body.append(btn);
      alert('已抓齐「' + result.title + '」共 ' + result.count + ' 部！请点击页面左上角绿色按钮复制。');
    } catch (error) {
      alert('提取失败：' + error.message);
    }
  }

  function get66rpgExtractorScript() {
    return ('(' + extractOn66rpg + ')(' + readFolder + ');').replace(/\n\s*/g, ' ');
  }

  function mergeFolder(list, parsed) {
    const existing = parsed.folderId && list.find(ch =>
      ch.source === '66rpg' && String(ch.folderId) === String(parsed.folderId));
    if (!existing) {
      list.unshift({ id: 'ch-' + Date.now(), ...parsed, completedAt: 0 });
      return;
    }
    const items = new Map(existing.items.map(item => [String(item.id), item]));
    for (const item of parsed.items) {
      const old = items.get(item.id);
      items.set(item.id, old ? { ...old, ...item, done: old.done || item.done, workId: old.workId || item.workId } : item);
    }
    if (items.size > existing.items.length) existing.completedAt = 0;
    existing.items = [...items.values()];
    if (existing.title === '橙光收藏夹 #' + parsed.folderId) existing.title = parsed.title;
  }

  function parseImportedPayload(raw, fallbackTitle, defaultSource) {
    const text = String(raw || '').trim();
    if (!text) return null;
    if (text.startsWith('{') || text.startsWith('[')) {
      const parsed = JSON.parse(text);
      const arr = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed.games)
          ? parsed.games
          : Array.isArray(parsed.items)
            ? parsed.items
            : [];
      const items = arr
        .filter((g) => g && (g.name || g.gname))
        .map((g, idx) => {
          const name = String(g.name || g.gname).trim();
          const gid = String(g.id || g.gindex || `j-${Date.now()}-${idx}`);
          return {
            id: gid,
            name,
            author: String(g.author || g.author_name || '').trim(),
            thumb: String(g.thumb || g.real_thumb || '').replace(/\\\//g, '/'),
            url: String(g.url || ''),
            workId: g.workId || findMatchingWorkId(name),
            done: Boolean(g.done),
          };
        });
      if (!items.length) return null;
      return {
        title: (fallbackTitle && fallbackTitle.trim()) || (!Array.isArray(parsed) && parsed.title) || '导入的收藏夹',
        source: defaultSource || (!Array.isArray(parsed) && parsed.folderId ? '66rpg' : 'manual'),
        sourceUrl: (!Array.isArray(parsed) && parsed.sourceUrl) || '',
        folderId: (!Array.isArray(parsed) && parsed.folderId) || '',
        items,
      };
    }
    const lines = text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    if (!lines.length) return null;
    return {
      title: (fallbackTitle && fallbackTitle.trim()) || '我的清坑清单',
      source: 'manual',
      sourceUrl: '',
      folderId: '',
      items: lines.map((name, idx) => ({
        id: `m-${Date.now()}-${idx}`,
        name,
        author: '',
        thumb: '',
        url: '',
        workId: findMatchingWorkId(name),
        done: false,
      })),
    };
  }

  function ensureDialog() {
    if (dialogEl) return dialogEl;
    dialogEl = document.createElement('dialog');
    dialogEl.className = 'rc-dialog';
    dialogEl.setAttribute('aria-label', '新建收藏夹挑战');
    document.body.append(dialogEl);

    let mode = 'favorites';

    function draw() {
      dialogEl.innerHTML = `
        <h3>新建收藏夹阅读挑战</h3>
        <div class="rc-tabs">
          <button type="button" class="rc-tab" data-rc-tab="favorites" aria-pressed="${mode === 'favorites'}">关联我的书签</button>
          <button type="button" class="rc-tab" data-rc-tab="66rpg" aria-pressed="${mode === '66rpg'}">橙光收藏夹导入</button>
          <button type="button" class="rc-tab" data-rc-tab="manual" aria-pressed="${mode === 'manual'}">粘贴书名 / JSON</button>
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
        const scriptCode = get66rpgExtractorScript();
        body.innerHTML = `
          <p class="rc-hint">请在橙光收藏夹页面运行新版提取脚本（旧书签需重新拖入）。<strong>再次导入同一收藏夹会补充作品，保留打卡进度。</strong></p>
          <div class="rc-tool-row">
            <button type="button" class="rp-tool-btn" data-rc-copy-script>复制橙光提取脚本</button>
            <a class="rc-bookmarklet" href="javascript:${encodeURIComponent(scriptCode)}" title="拖到浏览器书签栏，在橙光收藏夹页点一下即可提取">拖到书签栏：提取橙光收藏夹</a>
          </div>
          <p class="rc-hint rc-steps">① 在橙光收藏夹页按 <code>F12</code> 打开控制台并粘贴运行（或直接点书签栏工具）<br>② 切回本页粘贴到下方框内，点击「生成挑战」</p>
          <label class="rc-field">粘贴提取结果（支持带封面的 JSON 或纯书名）
            <textarea name="payload" rows="4" placeholder='{"title":"我的收藏夹","games":[...]}'></textarea>
          </label>`;
        submitBtn.disabled = false;
        const copyBtn = body.querySelector('[data-rc-copy-script]');
        copyBtn.onclick = async () => {
          let ok = false;
          try { await navigator.clipboard.writeText(scriptCode); ok = true; } catch {}
          if (!ok) {
            const ta = document.createElement('textarea');
            ta.value = scriptCode;
            document.body.append(ta);
            ta.select();
            try { ok = document.execCommand('copy'); } catch {}
            ta.remove();
          }
          copyBtn.textContent = ok ? '已复制脚本 ✓' : '复制失败，请拖动书签';
          setTimeout(() => { copyBtn.textContent = '复制橙光提取脚本'; }, 2400);
        };
        submitBtn.onclick = () => {
          errEl.hidden = true;
          const raw = body.querySelector('[name="payload"]').value;
          try {
            const parsed = parseImportedPayload(raw, '', '66rpg');
            if (!parsed) {
              errEl.textContent = '请先粘贴从橙光提取的 JSON 或作品名列表。';
              errEl.hidden = false;
              return;
            }
            const list = getChallenges();
            mergeFolder(list, parsed);
            saveChallenges(list);
            dialogEl.close();
            render();
          } catch {
            errEl.textContent = 'JSON 格式不完整，请重新复制橙光提取结果后粘贴。';
            errEl.hidden = false;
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
          <label class="rc-field">挑战名称（粘贴 JSON 时可留空自动识别）
            <input name="title" placeholder="例如：寒假清坑清单">
          </label>
          <label class="rc-field">作品列表（一行一个书名，或直接粘贴橙光提取 JSON）
            <textarea name="names" rows="5" placeholder="姻缘劫
安乐颂
弥赛亚"></textarea>
          </label>
          <p class="rc-hint">粘贴纯书名会自动匹配站内作品库；粘贴 JSON 会自动还原封面、作者与跳转链接。</p>`;
        submitBtn.disabled = false;
        submitBtn.onclick = () => {
          errEl.hidden = true;
          const titleVal = body.querySelector('[name="title"]').value.trim();
          const raw = body.querySelector('[name="names"]').value;
          try {
            const parsed = parseImportedPayload(raw, titleVal, 'manual');
            if (!parsed) {
              errEl.textContent = '请至少填写一部作品名称或有效的 JSON。';
              errEl.hidden = false;
              return;
            }
            const list = getChallenges();
            list.unshift({ id: 'ch-' + Date.now(), ...parsed, completedAt: 0 });
            saveChallenges(list);
            dialogEl.close();
            render();
          } catch {
            errEl.textContent = 'JSON 格式不完整，请检查后重试。';
            errEl.hidden = false;
          }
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

  window.ArchiveReadingChallenges = { mount, render, fetch66rpgFolder };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(mount, 50));
  } else {
    setTimeout(mount, 50);
  }
})();
