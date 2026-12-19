import { safeRepo } from './repo-html.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from 'cheerio';
import { extraFacts, updateFacts, readWorksArray, writeWorksArray, saveCoverImage, syncWorkToCelebrity } from './admin-service.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const readMap = name => JSON.parse(fs.readFileSync(path.join(root, name), 'utf8'));
const writeMap = (name, data) => fs.writeFileSync(path.join(root, name), JSON.stringify(data, null, 2) + '\n');
export const playStatuses = ['待读清单', '在读', '追平', '通关单线但仍有心仪分线，等待下周目', '读完', '弃游'];
const fields = { platform: '平台', status: '作品状态', playStatus: '游玩状态', characters: '攻略角色', sexuality: '性向', house: '主角学院', playTime: '游玩时长', ...extraFacts };
const escape = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function readTagLibrary() {
  const file = path.join(root, 'studio-tags.json');
  const saved = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
  return [...new Set([...saved, ...readWorksArray().flatMap(w => w.tags || [])].map(t => String(t).trim()).filter(Boolean))].sort((a,b) => a.localeCompare(b, 'zh-CN'));
}
export function saveTag(tag) {
  const value = String(tag || '').trim();
  if (!value || value.length > 100) throw new Error('标签需要 1–100 个字符');
  const tags = [...new Set([...readTagLibrary(), value])];
  writeMap('studio-tags.json', tags);
  return tags;
}

export function readEditableWork(id) {
  const work = readWorksArray().find(w => w.id === id);
  if (!work) return null;
  const html = fs.readFileSync(path.join(root, 'works', id + '.html'), 'utf8');
  const $ = load(html);
  const result = { ...work };
  for (const [key, label] of Object.entries(fields)) {
    const dt = $('.facts dt').filter((i, el) => $(el).text().trim() === label).first();
    result[key] = dt.length ? dt.next('dd').text() : (work[key] || '');
  }
  const factValue = label => $('.facts dt').filter((_,el) => $(el).text().trim() === label).first().next('dd');
  const tags = factValue('游戏标签');
  if (tags.length) result.tags = tags.text().split(/[,，、]/).map(v => v.trim()).filter(v => v && v !== '暂无标签');
  if (!factValue('攻略角色').length && (result.originalRoles || result.playablePeople || work.generalRoles !== undefined))
    result.characters = work.generalRoles ?? '';
  const img = $('.work-head .cover img').first();
  const mapping = readMap('new-cover-mapping.json')[id];
  const style = img.attr('style') || '';
  const pos = style.match(/object-position:\s*([\d.]+)%\s+([\d.]+)%/);
  const scale = style.match(/scale\(([\d.]+)\)/);
  const crop = readMap('cover-overrides.json')[id] || {};
  result.cropX = crop.x ?? Number(pos?.[1] ?? 50);
  result.cropY = crop.y ?? Number(pos?.[2] ?? 20);
  result.zoom = crop.zoom ?? Math.round(Number(scale?.[1] ?? 1) * 100);
  result.coverUrl = mapping?.file ? 'assets/covers/' + encodeURIComponent(mapping.file) : (img.attr('src') || '').replace(/^\.\.\//, '');
  const repo = $('article.repo').first().clone();
  repo.children('.kicker').first().remove();
  repo.children('h1').first().remove();
  repo.find('p.empty').filter((_,el)=>$(el).text().includes('这部作品暂未导出详细 Repo')).remove();
  repo.find('p').filter((_,el)=>$(el).text().startsWith('馆主正在整理这部作品的深度 Repo 游玩手记与角色分线评述')).remove();
  result.repoHtml = repo.html() || '';
  return result;
}

export function editExistingWork(id, input) {
  const original = readEditableWork(id);
  if (!original) return { success: false, error: '未找到作品' };
  if (input.playStatus !== undefined && !playStatuses.includes(input.playStatus)) return { success: false, error: '请选择六种游玩状态之一' };
  const data = { ...original, ...input };
  if (!String(data.name).trim()) return { success: false, error: '作品名不能为空' };
  for (const [key, max] of [['cropX',100],['cropY',100],['zoom',155]]) {
    if (!Number.isFinite(Number(data[key])) || Number(data[key]) < (key === 'zoom' ? 100 : 0) || Number(data[key]) > max) return { success: false, error: '封面微调数值无效' };
  }
  const works = readWorksArray();
  const work = works.find(w => w.id === id);
  for (const key of ['name','platform','status','rating','tags','characters','playStatus','playTime','house','sexuality']) if (data[key] !== undefined) work[key] = data[key];
  const error = updateFacts(work, data, original);
  if (error) return {success:false,error};
  work.updated = new Date().toLocaleDateString('zh-CN');
  const mapping = readMap('new-cover-mapping.json');
  if (input.coverImageBase64) {
    const filename = saveCoverImage(id, input.coverImageBase64);
    mapping[id] = { file: filename };
    writeMap('new-cover-mapping.json', mapping);
    data.coverUrl = 'assets/covers/' + encodeURIComponent(filename);
  }
  const overrides = readMap('cover-overrides.json');
  const adjustCover = ['cropX','cropY','zoom','coverImageBase64'].some(key=>input[key]!=null);
  if (adjustCover) overrides[id] = { ...overrides[id],x:Number(data.cropX), y:Number(data.cropY), zoom:Number(data.zoom) };
  const detailPath = path.join(root, 'works', id + '.html');
  const cropStyle = coverStyle(data);
  const detail = renderDetail(fs.readFileSync(detailPath,'utf8'),work,data,input,original);
  const writes = [[detailPath, detail]];
  // Update existing placements without adding the work to unrelated categories.
  for (const filename of fs.readdirSync(root).filter(f => f.endsWith('.html') && f !== 'studio.html')) {
    const file = path.join(root, filename), html = fs.readFileSync(file, 'utf8');
    if (!html.includes('works/' + id + '.html')) continue;
    const page = load(html);
    page(`a[href="works/${id}.html"]`).each((i, el) => {
      const card = page(el).closest('.card');
      if (!card.length) return;
      card.find('h3').text(work.name);
      card.find('.eyebrow').text((work.platform || '') + ' · ' + (work.status || ''));
      card.find('.stars').text(work.rating || '').attr('aria-label', '推荐指数 ' + (work.rating || '暂无评分'));
      card.find('.chips').html((work.tags || []).map(t => '<span>' + escape(t) + '</span>').join(''));
      if (data.coverUrl) {
        const cover = card.find('.cover');
        if (!cover.find('img').length) cover.empty().append('<img>');
        cover.removeClass('fallback').addClass('verified').find('img').attr('src', data.coverUrl).attr('style', cropStyle);
      }
    });
    page('script:not([src])').each((i, el) => {
      const text = page(el).html() || '';
      const match = text.match(/^\s*window\.WORKS\s*=\s*(\[[\s\S]*\]);?\s*$/);
      if (match) {
        const items = JSON.parse(match[1]);
        const idx = items.findIndex(w => w.id === id);
        if (idx !== -1) items[idx] = work;
        page(el).text('window.WORKS=' + JSON.stringify(items).replace(/</g, '\\u003c') + ';');
      }
    });
    writes.push([file, page.html()]);
  }
  writeWorksArray(works);
  if(adjustCover) writeMap('cover-overrides.json', overrides);
  for (const [file, html] of writes) fs.writeFileSync(file, html);
  syncWorkToCelebrity(work, { cropX: data.cropX, cropY: data.cropY, zoom: data.zoom });
  return { success:true, work, detailUrl:'works/' + id + '.html' };
}

export function renderDetail(html,work,data,input,original) {
  const $ = load(html);
  $('title').text(work.name + '｜閲読器作品記録');
  $('.work-head h1').text(work.name);
  $('.work-head .stars').text(work.rating || '').attr('aria-label', '推荐指数 ' + (work.rating || '暂无评分'));
  $('.work-head .chips').html((work.tags || []).map(t => '<span>' + escape(t) + '</span>').join(''));
  for (const [key, label] of Object.entries({...fields, tags:'游戏标签'})) {
    const value = String(key === 'tags' ? (data.tags || []).join(', ') : (data[key] ?? '')).trim();
    const dt = $('.facts dt').filter((i, el) => $(el).text().trim() === label).first();
    if (!value) {
      dt.next('dd').remove();
      dt.remove();
    } else if (dt.length) dt.next('dd').text(value);
    else if (value) $('.facts').append('<dt>' + label + '</dt><dd>' + escape(value) + '</dd>');
  }
  const cropStyle = coverStyle(data);
  if (data.coverUrl) {
    const cover = $('.work-head .cover');
    if (!cover.find('img').length) cover.empty().append('<img>');
    cover.removeClass('fallback').addClass('verified').find('img').attr('src', '../' + data.coverUrl).attr('style', cropStyle);
  }
  // Leave the existing article untouched unless the editor changed its body.
  if (input.repoHtml !== undefined && input.repoHtml !== original.repoHtml) {
    if (!$('link[href="../play-notes.css"]').length) $('head').append('<link rel="stylesheet" href="../play-notes.css">');
    $('article.repo').html('<p class="kicker">REPO / PLAY NOTES</p><h1>' + escape(work.name) + ' Repo</h1>' + safeRepo(input.repoHtml));
  }
  if (!$('script[src="../cover-mapping.js"]').length) $('body').append('<script src="../cover-mapping.js"></script>');
  return $.html();
}

function coverStyle(data){
  return `object-position:${data.cropX}% ${data.cropY}%;transform-origin:${data.cropX}% ${data.cropY}%;transform:scale(${Number(data.zoom)/100});`;
}
