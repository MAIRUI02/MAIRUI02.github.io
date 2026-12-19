(() => {
  const inWorksDir = /\/works\/work-\d+\.html$/i.test(location.pathname);
  const root = inWorksDir ? "../" : "./";
  const mappingUrl = root + "new-cover-mapping.json";
  const overridesUrl = root + "cover-overrides.json";
  const coverDir = root + "assets/covers/";
  const cacheKey = Date.now().toString();

  function workIdFromHref(href) {
    const match = (href || "").match(/work-(\d+)\.html/i);
    return match ? "work-" + match[1] : null;
  }

  function applyCrop(img, override) {
    if (!img || !override) return;
    const x = Number.isFinite(Number(override.x)) ? Number(override.x) : 50;
    const y = Number.isFinite(Number(override.y)) ? Number(override.y) : 50;
    const zoom = Number.isFinite(Number(override.zoom)) ? Number(override.zoom) : 100;
    img.style.objectPosition = x + "% " + y + "%";
    img.style.transformOrigin = x + "% " + y + "%";
    img.style.transform = "scale(" + (zoom / 100) + ")";
  }

  function setCover(cover, workId, entry, override) {
    if (!cover) return;
    if (!entry || !entry.file) {
      applyCrop(cover.querySelector("img"), override);
      return;
    }
    let img = cover.querySelector("img");
    if (!img) {
      cover.innerHTML = "";
      img = document.createElement("img");
      img.alt = workId + " 封面";
      cover.appendChild(img);
    }
    img.src = coverDir + encodeURIComponent(entry.file) + "?v=" + cacheKey;
    img.loading = "lazy";
    // 映射封面为原图（如 66rpg 原封面），清除 HTML 中遗留的手机截图裁剪样式
    img.style.objectPosition = "";
    img.style.transformOrigin = "";
    img.style.transform = "";
    applyCrop(img, override);
    cover.classList.remove("fallback");
    cover.classList.add("verified");
    cover.dataset.coverMapping = "true";
  }

  function applyCards(mapping, overrides) {
    document.querySelectorAll('a[href*="work-"][href$=".html"]').forEach(link => {
      const workId = workIdFromHref(link.getAttribute("href"));
      if (!workId) return;
      const card = link.closest(".card") || link;
      setCover(card.querySelector(".cover"), workId, mapping[workId], overrides[workId]);
    });
  }

  function applyDetail(mapping, overrides) {
    const match = location.pathname.match(/\/(work-\d+)\.html$/i);
    if (!match) return;
    setCover(document.querySelector(".work-head .cover"), match[1], mapping[match[1]], overrides[match[1]]);
  }

  async function fetchJson(url, fallback = {}) {
    try {
      const response = await fetch(url + "?v=" + cacheKey, { cache: "no-store" });
      if (!response.ok) return fallback;
      return await response.json();
    } catch (_) {
      return fallback;
    }
  }

  async function init() {
    const [mapping, overrides] = await Promise.all([
      fetchJson(mappingUrl, {}),
      fetchJson(overridesUrl, {})
    ]);
    applyCards(mapping, overrides);
    applyDetail(mapping, overrides);
    // 把作品页实际使用的封面地址暴露给首页（最近更新、抽签彩蛋、随手翻一部），
    // 保证这些位置显示与作品页一致的封面。
    window.archiveCoverSrc = function (workId) {
      const entry = mapping[workId];
      return entry && entry.file ? coverDir + encodeURIComponent(entry.file) + "?v=" + cacheKey : "";
    };
    window.__archiveCoversApplied = true;
    document.dispatchEvent(new Event("archive:covers-applied"));
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

/* Repo badges: generated from the original Notion database's Repo URL property. */
(() => {
  if (window.__archiveRepoBadges) return;
  window.__archiveRepoBadges = true;
  const scriptUrl = document.currentScript?.src || new URL('cover-mapping.js', location.href).href;
  const mappingUrl = new URL('repo-mapping.json', scriptUrl);

  function apply(mapping) {
    if (!mapping || typeof mapping !== 'object' || Array.isArray(mapping)) return;
    const style = document.createElement('style');
    style.textContent = `
      .card.repo-marked .card-link { position: relative; display: block; }
      .card.repo-marked { --repo-light: #83a766; --repo-dark: #48663b; --repo-ink: #fffce8; }
      .masterpiece-gallery .card.repo-marked {
        --repo-light: #85483e; --repo-dark: #48221e; --repo-ink: #f6d998;
      }
      .celebrity-salon .card.repo-marked, [data-archive-view="celebrity"] .card.repo-marked {
        --repo-light: #edacc8; --repo-dark: #ba5889; --repo-ink: #fff8fc;
      }
      .card.repo-marked .card-body { padding-bottom: 80px !important; }
      .card .repo-badge { position: absolute; right: 0; bottom: 0;
        display: block; width: 72px; height: 72px; padding: 0; border: 0;
        clip-path: polygon(100% 0, 100% 100%, 0 100%);
        background: linear-gradient(135deg, var(--repo-light), var(--repo-dark));
        color: var(--repo-ink); pointer-events: none; }
      .card .repo-badge::before { content: ''; position: absolute; inset: 0;
        background: linear-gradient(135deg, transparent 48%, #ffffff55 49%, transparent 51%); }
      .card .repo-badge__label { position: absolute; right: 6px; bottom: 10px;
        font: 600 12px/1 Georgia, serif; letter-spacing: .06em;
        white-space: nowrap; text-shadow: 0 1px 1px #0003; }
    `;
    document.head.appendChild(style);
    function markCards() {
      document.querySelectorAll('.card .card-link[href]').forEach(link => {
        const id = new URL(link.getAttribute('href'), location.href).pathname.match(/\/(work-\d+)\.html$/i)?.[1];
        const entry = id && mapping[id];
        if (!entry || typeof entry.url !== 'string' || !/^https?:\/\//i.test(entry.url)) return;
        if (link.querySelector('.repo-badge')) return;
        const badge = document.createElement('span');
        badge.className = 'repo-badge';
        const label = document.createElement('span');
        label.className = 'repo-badge__label';
        label.textContent = 'repo';
        label.setAttribute('aria-hidden', 'true');
        badge.appendChild(label);
        badge.title = '已写 Repo';
        badge.setAttribute('aria-label', '已写 Repo');
        link.closest('.card').classList.add('repo-marked');
        link.appendChild(badge);
      });
    }
    markCards();
    let queued = false;
    new MutationObserver(() => {
      if (queued) return;
      queued = true;
      queueMicrotask(() => { queued = false; markCards(); });
    }).observe(document.querySelector('main') || document.body, { childList: true, subtree: true });
  }
  async function init() {
    try {
      const response = await fetch(mappingUrl, { cache: 'no-store' });
      if (!response.ok) throw Error('HTTP ' + response.status);
      apply(await response.json());
    } catch (error) { console.warn('Repo 标记加载失败：', error); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once:true });
  else init();
})();

/* Global finishing touch: faint vintage paper grain + floating back-to-top button. */
(() => {
  if (window.__gardenPaperFinish) return;
  window.__gardenPaperFinish = true;
  const noise = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='p'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23p)'/%3E%3C/svg%3E\")";
  const style = document.createElement('style');
  style.textContent = `
    body::after{content:"";position:fixed;inset:0;z-index:9998;pointer-events:none;opacity:.03;background-image:${noise};background-size:180px 180px}
    .garden-top-btn{position:fixed;right:22px;bottom:26px;z-index:9997;display:grid;place-items:center;width:46px;height:46px;padding:0;border:1px solid #d9b8b4;border-radius:50%;background:#fffbf5;color:#a06b74;box-shadow:0 6px 18px #7850542e;cursor:pointer;opacity:0;visibility:hidden;transform:translateY(10px);transition:opacity .3s ease,transform .3s ease,box-shadow .3s ease}
    .garden-top-btn.is-visible{opacity:1;visibility:visible;transform:none}
    .garden-top-btn:hover{box-shadow:0 10px 24px #78505447;transform:translateY(-2px)}
    .garden-top-btn:focus-visible{outline:2px solid #c97b84;outline-offset:2px}
    @media (max-width:768px){.garden-top-btn{right:14px;bottom:16px;width:40px;height:40px}body::after{background-size:140px 140px}}
    @media (prefers-reduced-motion:reduce){.garden-top-btn{transition:none}}
  `;
  document.head.appendChild(style);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'garden-top-btn';
  btn.setAttribute('aria-label', '回到顶部');
  btn.title = '回到顶部';
  btn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 4c-6 0-11 3-13 9-1 3-1 5-1 7 2 0 4 0 7-1 6-2 9-7 9-13 0-1 0-1-2-2z"/><path d="M7 20c1-4 4-7 8-9"/></svg>';
  const mount = () => { if (!document.body.contains(btn)) document.body.appendChild(btn); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once:true });
  else mount();
  let ticking = false;
  const sync = () => { ticking = false; btn.classList.toggle('is-visible', window.scrollY > 360); };
  window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(sync); } }, { passive:true });
  sync();
  btn.addEventListener('click', () => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top:0, behavior: reduce ? 'auto' : 'smooth' });
  });
})();

/* Work detail pages: breadcrumb returns along the path you actually arrived from. */
(() => {
  if (!/\/works\/work-\d+\.html$/i.test(location.pathname)) return;
  const link = [...document.querySelectorAll('nav.top a')].find(a => a.textContent.includes('返回作品记录'));
  if (!link) return;
  link.addEventListener('click', (event) => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    let cameFromThisSite = false;
    try {
      const ref = document.referrer ? new URL(document.referrer) : null;
      cameFromThisSite = Boolean(ref && ref.origin === location.origin && ref.pathname !== location.pathname);
    } catch (_) {}
    if (cameFromThisSite && history.length > 1) history.back();
    else location.href = new URL('../works.html', location.href).href;
  });
})();

/* Work detail pages: render title reminder words (⚠️ / 🈲nzd …) as a pink pill. */
(() => {
  if (!/\/works\/work-\d+\.html$/i.test(location.pathname)) return;
  const start = () => {
    const h1 = document.querySelector('.work-head h1');
    if (!h1) return;
    const text = h1.textContent;
    const match = text.match(/[⚠🈲]/);
    if (!match) return;
    const title = text.slice(0, match.index).trim();
    const flag = text.slice(match.index).trim();
    if (!title || !flag) return;
    h1.textContent = title;
    const pill = document.createElement('span');
    pill.className = 'work-flag';
    pill.textContent = flag;
    h1.appendChild(pill);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once:true });
  else start();
})();

/* Work detail pages: highlight dialogue wrapped in “ ” so lines stand out from the prose. */
(() => {
  if (!/\/works\/work-\d+\.html$/i.test(location.pathname)) return;
  const start = () => {
    const repo = document.querySelector('.detail .repo');
    if (!repo) return;
    const walker = document.createTreeWalker(repo, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || node.nodeValue.indexOf('“') === -1) return NodeFilter.FILTER_REJECT;
        if (node.parentNode && node.parentNode.closest('.kicker, .repo-dialogue')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    const targets = [];
    while (walker.nextNode()) targets.push(walker.currentNode);
    for (const node of targets) {
      const text = node.nodeValue;
      const pattern = /“[\s\S]*?”/g;
      const frag = document.createDocumentFragment();
      let last = 0, match, changed = false;
      while ((match = pattern.exec(text))) {
        changed = true;
        if (match.index > last) frag.appendChild(document.createTextNode(text.slice(last, match.index)));
        const span = document.createElement('span');
        span.className = 'repo-dialogue';
        span.textContent = match[0];
        frag.appendChild(span);
        last = match.index + match[0].length;
      }
      if (!changed) continue;
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      node.parentNode.replaceChild(frag, node);
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once:true });
  else start();
})();
