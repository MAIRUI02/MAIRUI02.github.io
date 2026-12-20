// Pure-frontend Notion importer for Play Notes (Repo) in Studio.
// Converts pasted Notion rich-text HTML, Markdown text, or exported .html/.md files
// into play-notes.js block HTML compatible with safeRepo().
(() => {
  const ALLOWED_IMG_DATA = /^data:image\/(png|jpeg|gif|webp|avif);base64,[\w+/]+=*$/i;
  const EXPIRING_IMG_RE = /(prod-files-secure\.s3\.us-west-2\.amazonaws\.com|secure\.notion-static\.com|s3\.us-west-2\.amazonaws\.com\/secure\.notion-static\.com|X-Amz-Signature=|notion\.so\/image\/)/i;
  const NOTION_COLOR_MAP = {
    gray: '#88756a', grey: '#88756a',
    brown: '#815839',
    orange: '#b36b32',
    yellow: '#9c7c2c',
    green: '#405f50',
    blue: '#526e85',
    purple: '#6f5578',
    pink: '#a15c6d',
    red: '#923f39'
  };
  const NOTION_BG_MAP = {
    gray: '#e4e1de', grey: '#e4e1de',
    brown: '#efe4ce',
    orange: '#f5dfb6',
    yellow: '#f7ecc7',
    green: '#dae5ce',
    blue: '#d8e3eb',
    purple: '#e8dfec',
    pink: '#f2dde3',
    red: '#eed4d1'
  };

  function safeUrl(raw, isImg = false) {
    if (!raw) return '';
    const s = String(raw).trim();
    const compact = s.replace(/[\s\u0000-\u001f]/g, '');
    if (isImg && ALLOWED_IMG_DATA.test(s)) return s;
    if (/^https?:\/\//i.test(compact)) return s;
    if (!isImg && /^mailto:/i.test(compact)) return s;
    return '';
  }

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function pickTone(icon, text) {
    const sample = `${icon || ''} ${text || ''}`;
    if (/剧透|警示|避雷|排雷|⚠️|🌹|🚨|❗/.test(sample)) return 0;
    if (/安利|推荐|高光|✨|⭐|🌟|🔥|💡/.test(sample)) return 1;
    if (/碎碎念|吐槽|随笔|☕|💭|🍵|🌿/.test(sample)) return 2;
    return 3;
  }

  function extractIconAndBody(el) {
    let icon = '';
    const clone = el.cloneNode(true);
    const first = clone.firstElementChild;
    if (first && (first.matches('.icon, .notion-callout-icon, [class*="icon"]') || /^\s*[\p{Extended_Pictographic}\u2600-\u27BF]\s*$/u.test(first.textContent || ''))) {
      icon = first.textContent.trim();
      first.remove();
    } else {
      const m = (clone.textContent || '').trimStart().match(/^([\p{Extended_Pictographic}\u2600-\u27BF])\s+/u);
      if (m) {
        icon = m[1];
        const walker = document.createTreeWalker(clone, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const t = walker.currentNode;
          if (t.nodeValue.trimStart().startsWith(icon)) {
            t.nodeValue = t.nodeValue.replace(new RegExp(`^\\s*${icon.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*`), '');
            break;
          }
        }
      }
    }
    return { icon: icon || '📖', body: sanitizeInline(clone) };
  }

  function cleanStyle(raw) {
    if (!raw || /url\s*\(|expression|@|\\|\/\*|position\s*:/i.test(raw)) return '';
    const keep = [];
    for (const part of raw.split(';')) {
      const idx = part.indexOf(':');
      if (idx < 0) continue;
      const k = part.slice(0, idx).trim().toLowerCase();
      const v = part.slice(idx + 1).trim();
      if (!v) continue;
      if (k === 'color' || k === 'background-color' || k === 'text-align' || k === 'font-weight' || k === 'font-style' || k === 'text-decoration') {
        if (k === 'font-weight' && /^(400|normal)$/i.test(v)) continue;
        if (k === 'color' && /^(inherit|initial|rgb\(55,\s*53,\s*47\)|#37352f|rgb\(0,\s*0,\s*0\)|#000000)$/i.test(v)) continue;
        if (k === 'background-color' && /^(transparent|rgba\(0,\s*0,\s*0,\s*0\)|inherit|initial|rgb\(255,\s*255,\s*255\)|#ffffff)$/i.test(v)) continue;
        keep.push(`${k}:${v}`);
      }
    }
    return keep.join(';');
  }

  function classColorStyle(el) {
    const cls = typeof el.className === 'string' ? el.className : '';
    const styles = [];
    const bgMatch = cls.match(/highlight-([a-z]+)_background|notion-([a-z]+)_background/i);
    const fgMatch = cls.match(/highlight-([a-z]+)(?!_background)|notion-([a-z]+)(?!_background)/i);
    if (bgMatch) {
      const name = (bgMatch[1] || bgMatch[2] || '').toLowerCase();
      if (NOTION_BG_MAP[name]) styles.push(`background-color:${NOTION_BG_MAP[name]}`);
    }
    if (fgMatch) {
      const name = (fgMatch[1] || fgMatch[2] || '').toLowerCase();
      if (NOTION_COLOR_MAP[name]) styles.push(`color:${NOTION_COLOR_MAP[name]}`);
    }
    return styles.join(';');
  }

  function sanitizeInline(node) {
    let out = '';
    for (const child of node.childNodes) {
      if (child.nodeType === 3) {
        out += escapeHtml(child.nodeValue);
        continue;
      }
      if (child.nodeType !== 1) continue;
      const tag = child.tagName.toLowerCase();
      if (/^(script|style|meta|link|noscript|svg|iframe|object|embed)$/.test(tag)) continue;
      if (tag === 'br') {
        out += '<br>';
        continue;
      }
      if (tag === 'img') {
        const src = safeUrl(child.getAttribute('src'), true);
        if (src) {
          const alt = escapeHtml(child.getAttribute('alt') || '');
          out += `<img src="${escapeHtml(src)}" alt="${alt}">`;
        }
        continue;
      }
      const inner = sanitizeInline(child);
      if (tag === 'a') {
        const href = safeUrl(child.getAttribute('href'), false);
        if (href) {
          out += `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${inner || escapeHtml(href)}</a>`;
        } else {
          out += inner;
        }
        continue;
      }
      if (/^(strong|b|em|i|u|s|del|strike|code|mark|sub|sup)$/.test(tag)) {
        const mapped = tag === 'b' ? 'strong' : tag === 'i' ? 'em' : (tag === 'del' || tag === 'strike') ? 's' : tag;
        const st = cleanStyle(child.getAttribute('style') || '');
        out += `<${mapped}${st ? ` style="${escapeHtml(st)}"` : ''}>${inner}</${mapped}>`;
        continue;
      }
      if (tag === 'span') {
        const st = [classColorStyle(child), cleanStyle(child.getAttribute('style') || '')].filter(Boolean).join(';');
        out += st ? `<span style="${escapeHtml(st)}">${inner}</span>` : inner;
        continue;
      }
      if (tag === 'p' || tag === 'div') {
        if (inner.trim()) out += (out && !out.endsWith('<br>') ? '<br>' : '') + inner;
        continue;
      }
      out += inner;
    }
    return out;
  }

  function hasMeaningfulHtml(html) {
    return Boolean(html && (html.replace(/<br\s*\/?>|&nbsp;|\s+/gi, '') || /<img\b/i.test(html)));
  }

  function makePhotoFigure(src, alt = '', caption = '') {
    return `<figure class="pn-photo" data-size="100" data-center="true"><img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}"><figcaption>${caption}</figcaption></figure>`;
  }

  function convertBlockNode(node, blocks) {
    if (node.nodeType === 3) {
      const t = node.nodeValue.trim();
      if (t) blocks.push(`<p>${escapeHtml(t)}</p>`);
      return;
    }
    if (node.nodeType !== 1) return;
    const tag = node.tagName.toLowerCase();
    if (/^(script|style|meta|link|noscript|header|nav|footer|svg|iframe|button)$/.test(tag)) return;

    const cls = typeof node.className === 'string' ? node.className : '';

    // Notion export wrapper: article / main / div.page-body
    if (tag === 'article' || tag === 'main' || tag === 'body' || tag === 'section' || (tag === 'div' && /\b(page-body|notion-page-content|notion-selectable)\b/i.test(cls) && !/\b(notion-callout|callout|column-list|notion-column_list)\b/i.test(cls))) {
      for (const ch of node.childNodes) convertBlockNode(ch, blocks);
      return;
    }

    // Two-column layout
    if (/\b(column-list|notion-column_list|pn-cols)\b/i.test(cls)) {
      const colEls = [...node.children].filter(el => el.nodeType === 1);
      if (colEls.length >= 2) {
        const renderedCols = colEls.slice(0, 2).map(col => {
          const sub = [];
          for (const ch of col.childNodes) convertBlockNode(ch, sub);
          return `<div class="pn-text">${sub.join('') || '<br>'}</div>`;
        });
        blocks.push(`<div class="pn-cols">${renderedCols.join('')}</div>`);
        return;
      }
    }

    // Divider
    if (tag === 'hr') {
      blocks.push('<hr class="pn-line pn-line0">');
      return;
    }

    // Image / Figure
    if (tag === 'img') {
      const src = safeUrl(node.getAttribute('src'), true);
      if (src) blocks.push(makePhotoFigure(src, node.getAttribute('alt') || ''));
      return;
    }
    if (tag === 'figure') {
      if (/\b(callout|notion-callout)\b/i.test(cls)) {
        const { icon, body } = extractIconAndBody(node);
        const tone = pickTone(icon, body);
        blocks.push(`<aside class="pn-call" data-tone="${tone}"><span class="pn-icon">${escapeHtml(icon)}</span><div class="pn-text">${body || '<br>'}</div></aside>`);
        return;
      }
      const img = node.querySelector('img');
      if (img) {
        const src = safeUrl(img.getAttribute('src'), true);
        if (src) {
          const capEl = node.querySelector('figcaption');
          const cap = capEl ? sanitizeInline(capEl) : '';
          blocks.push(makePhotoFigure(src, img.getAttribute('alt') || '', cap));
          return;
        }
      }
      for (const ch of node.childNodes) convertBlockNode(ch, blocks);
      return;
    }

    // Callout
    if (tag === 'aside' || node.getAttribute('role') === 'note' || /\b(callout|notion-callout|pn-call)\b/i.test(cls)) {
      const { icon, body } = extractIconAndBody(node);
      const tone = pickTone(icon, body);
      blocks.push(`<aside class="pn-call" data-tone="${tone}"><span class="pn-icon">${escapeHtml(icon)}</span><div class="pn-text">${body || '<br>'}</div></aside>`);
      return;
    }

    // Toggle / Details
    if (tag === 'details') {
      const sumEl = node.querySelector(':scope > summary');
      const summaryText = sumEl ? escapeHtml(sumEl.textContent.trim() || '展开内容') : '展开内容';
      const subBlocks = [];
      for (const ch of node.childNodes) {
        if (ch === sumEl) continue;
        convertBlockNode(ch, subBlocks);
      }
      blocks.push(`<details class="pn-toggle"><summary>${summaryText}</summary><div class="pn-text">${subBlocks.join('') || '<br>'}</div></details>`);
      return;
    }

    // Headings
    if (/^h[1-6]$/.test(tag)) {
      const level = Math.min(3, Number(tag[1]));
      const inner = sanitizeInline(node);
      if (hasMeaningfulHtml(inner)) {
        const align = node.style?.textAlign;
        blocks.push(`<h${level}${align === 'center' ? ' style="text-align:center"' : ''}>${inner}</h${level}>`);
      }
      return;
    }

    // Blockquote
    if (tag === 'blockquote') {
      const inner = sanitizeInline(node);
      if (hasMeaningfulHtml(inner)) blocks.push(`<blockquote>${inner}</blockquote>`);
      return;
    }

    // Preformatted code block
    if (tag === 'pre') {
      const text = node.textContent || '';
      if (text.trim()) blocks.push(`<blockquote><code>${escapeHtml(text).replace(/\n/g, '<br>')}</code></blockquote>`);
      return;
    }

    // Checklist / Lists
    if (tag === 'ul' || tag === 'ol') {
      // Notion HTML exports to-do lists as <ul class="to-do-list"><li><div class="checkbox checkbox-on/off"></div><span class="...">text</span></li></ul>
      if (/\bto-do-list\b/i.test(cls) || node.querySelector('input[type="checkbox"], .checkbox')) {
        for (const li of node.querySelectorAll(':scope > li')) {
          const cb = li.querySelector('input[type="checkbox"]');
          const divCb = li.querySelector('.checkbox');
          const checked = cb ? cb.checked || cb.hasAttribute('checked') : Boolean(divCb && /checkbox-on|checked/i.test(divCb.className));
          const liClone = li.cloneNode(true);
          liClone.querySelectorAll('input[type="checkbox"], .checkbox').forEach(x => x.remove());
          const inner = sanitizeInline(liClone);
          if (hasMeaningfulHtml(inner)) {
            blocks.push(`<div class="pn-check"><input type="checkbox" disabled${checked ? ' checked' : ''}><div class="pn-text">${inner}</div></div>`);
          }
        }
        return;
      }
      const items = [...node.querySelectorAll(':scope > li')].map(li => {
        const inner = sanitizeInline(li);
        return hasMeaningfulHtml(inner) ? `<li>${inner}</li>` : '';
      }).filter(Boolean);
      if (items.length) blocks.push(`<${tag}>${items.join('')}</${tag}>`);
      return;
    }

    // Standalone checkbox row (Notion clipboard copy)
    if (/\b(pn-check|to-do|notion-to_do-block)\b/i.test(cls)) {
      const cb = node.querySelector('input[type="checkbox"]');
      const checked = Boolean(cb && (cb.checked || cb.hasAttribute('checked')));
      const clone = node.cloneNode(true);
      clone.querySelectorAll('input[type="checkbox"], .checkbox').forEach(x => x.remove());
      const inner = sanitizeInline(clone);
      if (hasMeaningfulHtml(inner)) {
        blocks.push(`<div class="pn-check"><input type="checkbox" disabled${checked ? ' checked' : ''}><div class="pn-text">${inner}</div></div>`);
      }
      return;
    }

    // Paragraph
    if (tag === 'p') {
      // If a <p> wraps only block-level media like <img>, promote it to a figure.
      const onlyImg = node.children.length === 1 && node.firstElementChild.tagName.toLowerCase() === 'img' && !node.textContent.trim();
      if (onlyImg) {
        const img = node.firstElementChild;
        const src = safeUrl(img.getAttribute('src'), true);
        if (src) {
          blocks.push(makePhotoFigure(src, img.getAttribute('alt') || ''));
          return;
        }
      }
      const inner = sanitizeInline(node);
      if (hasMeaningfulHtml(inner)) {
        const align = node.style?.textAlign;
        blocks.push(`<p${align === 'center' ? ' style="text-align:center"' : ''}>${inner}</p>`);
      }
      return;
    }

    // Generic div: recurse if it contains block children, else treat as paragraph
    if (tag === 'div') {
      const hasBlockChild = [...node.children].some(ch => /^(p|div|h[1-6]|ul|ol|blockquote|pre|hr|aside|details|figure|section|article|table|img)$/i.test(ch.tagName));
      if (hasBlockChild) {
        for (const ch of node.childNodes) convertBlockNode(ch, blocks);
      } else {
        const inner = sanitizeInline(node);
        if (hasMeaningfulHtml(inner)) blocks.push(`<p>${inner}</p>`);
      }
      return;
    }

    // Table fallback: flatten rows into readable paragraphs
    if (tag === 'table') {
      for (const tr of node.querySelectorAll('tr')) {
        const cells = [...tr.children].map(td => sanitizeInline(td).trim()).filter(Boolean);
        if (cells.length) blocks.push(`<p>${cells.join(' ｜ ')}</p>`);
      }
      return;
    }

    // Any other wrapper
    const inner = sanitizeInline(node);
    if (hasMeaningfulHtml(inner)) blocks.push(`<p>${inner}</p>`);
  }

  function parseHtmlToBlocks(html) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const blocks = [];
    // Skip Notion's page title header duplicate only if inside .page-body we already have body
    const root = doc.querySelector('.page-body') || doc.body;
    for (const ch of root.childNodes) convertBlockNode(ch, blocks);
    return blocks;
  }

  function mdInline(text) {
    let s = escapeHtml(text);
    // Inline images inside text lines
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, url) => {
      const clean = safeUrl(url, true);
      return clean ? `<img src="${escapeHtml(clean)}" alt="${alt}">` : '';
    });
    // Links [text](url)
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => {
      const clean = safeUrl(url, false);
      return clean ? `<a href="${escapeHtml(clean)}" target="_blank" rel="noopener noreferrer">${label}</a>` : label;
    });
    // Inline code
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    // Bold + Italic
    s = s.replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    s = s.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
    s = s.replace(/~~([^~]+)~~/g, '<s>$1</s>');
    s = s.replace(/==([^=]+)==/g, '<mark>$1</mark>');
    return s;
  }

  function parseMarkdownToBlocks(text) {
    const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
    const blocks = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) { i++; continue; }

      // Fenced code block
      if (/^```/.test(trimmed)) {
        const buf = [];
        i++;
        while (i < lines.length && !/^```/.test(lines[i].trim())) {
          buf.push(escapeHtml(lines[i]));
          i++;
        }
        i++;
        if (buf.length) blocks.push(`<blockquote><code>${buf.join('<br>')}</code></blockquote>`);
        continue;
      }

      // Raw HTML <aside> or <details> pasted from Notion markdown export
      if (/^<(aside|details)\b/i.test(trimmed)) {
        const tag = trimmed.match(/^<(aside|details)/i)[1].toLowerCase();
        const closeRe = new RegExp(`</${tag}>`, 'i');
        const chunk = [line];
        while (i + 1 < lines.length && !closeRe.test(chunk.join('\n'))) {
          i++;
          chunk.push(lines[i]);
        }
        i++;
        blocks.push(...parseHtmlToBlocks(chunk.join('\n')));
        continue;
      }

      // Horizontal rule
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
        blocks.push('<hr class="pn-line pn-line0">');
        i++;
        continue;
      }

      // Standalone image line
      const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
      if (imgMatch) {
        const src = safeUrl(imgMatch[2], true);
        if (src) blocks.push(makePhotoFigure(src, imgMatch[1]));
        i++;
        continue;
      }

      // Heading
      const hMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
      if (hMatch) {
        const level = Math.min(3, hMatch[1].length);
        blocks.push(`<h${level}>${mdInline(hMatch[2].trim())}</h${level}>`);
        i++;
        continue;
      }

      // Checklist: - [ ] or - [x]
      const todoMatch = trimmed.match(/^[-*]\s+\[([ xX])\]\s+(.*)$/);
      if (todoMatch) {
        const checked = todoMatch[1].toLowerCase() === 'x';
        blocks.push(`<div class="pn-check"><input type="checkbox" disabled${checked ? ' checked' : ''}><div class="pn-text">${mdInline(todoMatch[2]) || '<br>'}</div></div>`);
        i++;
        continue;
      }

      // Blockquote (consecutive > lines)
      if (/^>\s?/.test(trimmed)) {
        const qLines = [];
        while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
          qLines.push(lines[i].trim().replace(/^>\s?/, ''));
          i++;
        }
        const joined = qLines.join('\n').trim();
        // If starts with emoji, promote to callout
        const emojiCall = joined.match(/^([\p{Extended_Pictographic}\u2600-\u27BF])\s+([\s\S]+)$/u);
        if (emojiCall && qLines.length >= 1 && /[\p{Extended_Pictographic}]/u.test(emojiCall[1])) {
          const icon = emojiCall[1];
          const bodyHtml = emojiCall[2].split('\n').map(mdInline).join('<br>');
          blocks.push(`<aside class="pn-call" data-tone="${pickTone(icon, emojiCall[2])}"><span class="pn-icon">${escapeHtml(icon)}</span><div class="pn-text">${bodyHtml}</div></aside>`);
        } else {
          blocks.push(`<blockquote>${qLines.map(mdInline).join('<br>')}</blockquote>`);
        }
        continue;
      }

      // Unordered list
      if (/^[-*+]\s+/.test(trimmed)) {
        const items = [];
        while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim()) && !/^[-*]\s+\[([ xX])\]\s+/.test(lines[i].trim())) {
          items.push(`<li>${mdInline(lines[i].trim().replace(/^[-*+]\s+/, ''))}</li>`);
          i++;
        }
        if (items.length) blocks.push(`<ul>${items.join('')}</ul>`);
        continue;
      }

      // Ordered list
      if (/^\d+\.\s+/.test(trimmed)) {
        const items = [];
        while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
          items.push(`<li>${mdInline(lines[i].trim().replace(/^\d+\.\s+/, ''))}</li>`);
          i++;
        }
        if (items.length) blocks.push(`<ol>${items.join('')}</ol>`);
        continue;
      }

      // Paragraph (accumulate until blank line or block starter)
      const pLines = [];
      while (i < lines.length) {
        const t = lines[i].trim();
        if (!t) break;
        if (pLines.length && (/^(#{1,6}\s|>\s?|[-*+]\s|\d+\.\s|```|(-{3,}|\*{3,}|_{3,})$|!\[.*\]\(|<(aside|details)\b)/i.test(t))) break;
        pLines.push(mdInline(t));
        i++;
      }
      if (pLines.length) blocks.push(`<p>${pLines.join('<br>')}</p>`);
    }
    return blocks;
  }

  function analyze(html) {
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    const blocks = tmp.children.length;
    const chars = Array.from((tmp.textContent || '').replace(/\s/g, '')).length;
    const imgs = [...tmp.querySelectorAll('img')];
    const expiring = imgs.filter(img => EXPIRING_IMG_RE.test(img.getAttribute('src') || '')).length;
    return { blocks, chars, imgs: imgs.length, expiring };
  }

  function open({ notes, toast }) {
    const dialog = document.createElement('dialog');
    dialog.className = 'studioCoverPicker notion-import-dialog';
    dialog.innerHTML = `
      <div class="pickerHead">
        <strong>从 Notion 导入 Repo</strong>
        <button type="button" class="studio-btn" data-close>关闭</button>
      </div>
      <p class="ni-hint">
        在 Notion 页面里按 <b>Ctrl+A</b> → <b>Ctrl+C</b>，直接粘贴到下方输入框；也可拖入 Notion 导出的 <code>.md</code> / <code>.html</code> 文件。自动保留标题、粗斜体、高亮、列表、待办、引用、提示框（Callout）、折叠块与分割线。
      </p>
      <div class="ni-drop" tabindex="0">
        <div class="ni-drop-row">
          <span>粘贴 Notion 内容（富文本或 Markdown）：</span>
          <div class="ni-drop-actions">
            <button type="button" class="studio-btn" data-pick>导入 .md / .html 文件</button>
            <button type="button" class="studio-btn" data-clear>清空</button>
            <input type="file" accept=".md,.markdown,.html,.htm,.txt,text/markdown,text/html,text/plain" hidden>
          </div>
        </div>
        <textarea class="ni-input" rows="6" placeholder="点击这里后按 Ctrl+V 粘贴 Notion 内容，或把导出的 .md / .html 文件拖到这里…"></textarea>
      </div>
      <div class="ni-stats" role="status" aria-live="polite"></div>
      <div class="ni-warn" hidden></div>
      <div class="ni-preview-wrap" hidden>
        <div class="ni-preview-label">排版预览（前台效果）</div>
        <div class="ni-preview pn"></div>
      </div>
      <div class="ni-actions">
        <button type="button" class="studio-btn" data-replace disabled>替换当前正文</button>
        <button type="button" class="studio-btn studio-btn--primary" data-append disabled>追加到末尾</button>
      </div>
    `;

    const q = s => dialog.querySelector(s);
    const input = q('.ni-input');
    const fileInput = q('input[type=file]');
    const drop = q('.ni-drop');
    const stats = q('.ni-stats');
    const warn = q('.ni-warn');
    const previewWrap = q('.ni-preview-wrap');
    const preview = q('.ni-preview');
    const btnAppend = q('[data-append]');
    const btnReplace = q('[data-replace]');

    let parsedHtml = '';

    function updatePreview(html, sourceLabel = '') {
      parsedHtml = html || '';
      const has = Boolean(parsedHtml.trim());
      btnAppend.disabled = btnReplace.disabled = !has;
      previewWrap.hidden = !has;
      if (!has) {
        stats.textContent = '';
        warn.hidden = true;
        preview.innerHTML = '';
        return;
      }
      preview.innerHTML = parsedHtml;
      const info = analyze(parsedHtml);
      stats.textContent = `${sourceLabel ? sourceLabel + ' · ' : ''}已解析 ${info.blocks} 个内容块 · ${info.chars} 字${info.imgs ? ` · ${info.imgs} 张图片` : ''}`;
      if (info.expiring > 0) {
        warn.hidden = false;
        warn.textContent = `⚠ 检测到 ${info.expiring} 张 Notion 临时签名图片链接（约 1 小时后会过期）。建议导入后在「手记图库」里替换成本地上传图片。`;
      } else {
        warn.hidden = true;
      }
    }

    // Intercept paste inside textarea so we capture Notion's rich HTML when available!
    input.addEventListener('paste', e => {
      const cd = e.clipboardData;
      if (!cd) return;
      const html = cd.getData('text/html');
      const plain = cd.getData('text/plain');
      if (html && /<(h[1-6]|p|ul|ol|li|blockquote|aside|details|hr|strong|b|em|i|mark|span|img|figure|div)/i.test(html)) {
        e.preventDefault();
        const blocks = parseHtmlToBlocks(html);
        if (blocks.length) {
          input.value = plain || '（已读取富文本内容，请查看下方预览）';
          updatePreview(blocks.join('\n'), '富文本 HTML');
          return;
        }
      }
      // Otherwise let plain text paste naturally and parse as Markdown on next tick
      setTimeout(() => {
        const blocks = parseMarkdownToBlocks(input.value);
        updatePreview(blocks.join('\n'), 'Markdown');
      }, 0);
    });

    input.addEventListener('input', () => {
      const val = input.value;
      if (!val.trim()) return updatePreview('');
      const blocks = parseMarkdownToBlocks(val);
      updatePreview(blocks.join('\n'), 'Markdown');
    });

    async function loadFile(file) {
      if (!file) return;
      try {
        const text = await file.text();
        const isHtml = /\.html?$/i.test(file.name) || /text\/html/i.test(file.type) || /^\s*<!doctype\s+html/i.test(text) || /<html[\s>]/i.test(text);
        const blocks = isHtml ? parseHtmlToBlocks(text) : parseMarkdownToBlocks(text);
        input.value = isHtml ? `（已读取文件：${file.name}）` : text;
        updatePreview(blocks.join('\n'), isHtml ? `HTML 文件` : `Markdown 文件`);
      } catch (err) {
        stats.textContent = '读取文件失败：' + (err?.message || err);
      }
    }

    q('[data-pick]').onclick = () => fileInput.click();
    fileInput.onchange = () => {
      loadFile(fileInput.files?.[0]);
      fileInput.value = '';
    };
    q('[data-clear]').onclick = () => {
      input.value = '';
      updatePreview('');
      input.focus();
    };
    drop.addEventListener('dragover', e => {
      e.preventDefault();
      drop.classList.add('is-drag');
    });
    drop.addEventListener('dragleave', () => drop.classList.remove('is-drag'));
    drop.addEventListener('drop', e => {
      e.preventDefault();
      drop.classList.remove('is-drag');
      const file = [...(e.dataTransfer?.files || [])].find(f => /\.(md|markdown|html?|txt)$/i.test(f.name) || /text\//i.test(f.type));
      if (file) loadFile(file);
    });

    function apply(mode) {
      if (!parsedHtml.trim()) return;
      if (mode === 'replace') {
        const cur = (notes.snapshot() || '').replace(/<p><br><\/p>/gi, '').trim();
        if (cur && !confirm('确认用导入的 Notion 内容替换当前手记正文？\n（导入后仍可按编辑器撤销按钮 ↶ 恢复）')) return;
        notes.restore(parsedHtml);
      } else {
        const cur = (notes.snapshot() || '').trim();
        const isEmpty = !cur || cur === '<p><br></p>' || cur === '<p></p>';
        notes.restore(isEmpty ? parsedHtml : cur + '\n' + parsedHtml);
      }
      dialog.close();
      if (toast) toast('已导入 Notion 内容（可点 ↶ 撤销）');
    }

    btnAppend.onclick = () => apply('append');
    btnReplace.onclick = () => apply('replace');
    q('[data-close]').onclick = () => dialog.close();
    dialog.addEventListener('close', () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
    input.focus();
  }

  window.StudioNotionImport = { open, parseHtmlToBlocks, parseMarkdownToBlocks };
})();
