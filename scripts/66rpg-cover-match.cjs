/**
 * 66rpg（橙光）原始封面 — 匹配脚本
 *
 * 只做「查找 + 比对 + 下载到暂存目录」，不改动线上映射文件。
 *
 * 用法:
 *   node scripts/66rpg-cover-match.cjs                 # 预演：只搜索比对，不下载
 *   node scripts/66rpg-cover-match.cjs --download      # 同时把命中的原封面下载到 assets/covers/66rpg/
 *   node scripts/66rpg-cover-match.cjs --limit 10      # 只跑前 10 部橙光作品
 *   node scripts/66rpg-cover-match.cjs --id work-057   # 只跑指定作品
 *
 * 输出:
 *   scripts/66rpg-cover-match.json   机器可读结果
 *   scripts/66rpg-cover-match.md     人工核对清单
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const WORKS_FILE = path.join(ROOT, 'works-data.js');
const MAPPING_FILE = path.join(ROOT, 'new-cover-mapping.json');
const OUT_JSON = path.join(ROOT, 'scripts', '66rpg-cover-match.json');
const OUT_MD = path.join(ROOT, 'scripts', '66rpg-cover-match.md');
const STAGE_DIR = path.join(ROOT, 'assets', 'covers', '66rpg');

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';

function loadWorks() {
  const raw = fs.readFileSync(WORKS_FILE, 'utf8');
  return JSON.parse(raw.slice(raw.indexOf('['), raw.lastIndexOf(']') + 1));
}
function loadJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    return {};
  }
}

/** 归一化：去书名号/空白/标点，便于比对 */
function norm(s) {
  return String(s || '')
    .replace(/[《》【】\[\]（）(){}·・．.,、，:：;；!！?？'"“”‘’`~\-—–_/\\|+*#@$%^&]/g, '')
    .replace(/\s+/g, '')
    .toLowerCase();
}

/** 生成候选检索词（按优先级排序） */
function queries(rawName) {
  let name = String(rawName || '');
  name = name.replace(/⚠️.*$/u, '');
  name = name.replace(/作者明确表示.*$/u, '');
  name = name.replace(/《|》/g, '').trim();
  const out = [];
  const push = (v) => {
    const t = String(v || '').replace(/\s+/g, ' ').trim();
    if (t && !out.includes(t)) out.push(t);
  };
  const stripBrackets = (v) => v.replace(/[【\[（(][^】\]）)]*[】\]）)]/gu, '');
  const stripSuffix = (v) => v.replace(/[\s]*[上中下]\s*$/u, '').trim();

  push(name);
  push(stripSuffix(name));
  push(stripBrackets(name).replace(/\s+/g, ' ').trim());
  push(stripSuffix(stripBrackets(name)).replace(/\s+/g, ' ').trim());
  push(name.replace(/^[【\[（(][^】\]）)]*[】\]）)]\s*/u, '').trim());
  // 分隔符版本：•、·、・ 等换成空格 / 直接去掉
  push(name.replace(/[•·・]/gu, ' ').replace(/\s+/g, ' ').trim());
  push(name.replace(/[•·・\s]/gu, '').trim());
  // 括号内出现的引用书名，例如 《传奇》【旧《If I Die Young》】
  // 注意：排除开头的分类标签（如 【HP】、【GL】），否则会拿 "HP" 这种通用词乱匹配。
  for (const m of String(rawName).matchAll(/[【\[（(]([^】\]）)]{2,})[】\]）)]/gu)) {
    if (m.index === 0) continue;
    const inner = m[1].replace(/《|》/g, '').trim();
    if (isMeaningful(inner)) push(inner);
  }
  return out.filter(Boolean).filter(isMeaningful);
}

const hasCJK = (s) => /[\u3400-\u9fff\uf900-\ufaff]/.test(s);

/** 检索词是否有意义：中文标题≥2字；纯拉丁/数字≥3位（排除 HP、GL 这类通用标签） */
function isMeaningful(v) {
  const n = norm(v);
  if (n.length < 2) return false;
  if (hasCJK(n)) return true;
  return n.length >= 3;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': UA,
      Referer: 'https://www.66rpg.com/',
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json, text/javascript, */*; q=0.01',
    },
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return JSON.parse(await res.text());
}

function pick(list) {
  return list.map((it) => ({
    gindex: it.gindex,
    name: it.name,
    author: it.author_name,
    icon: String(it.icon || '').replace(/\\\//g, '/'),
    playTimes: it.play_times,
    wordNum: it.word_num,
  }));
}

async function search(word) {
  const url = 'https://www.66rpg.com/ajax/search/s.json?word=' + encodeURIComponent(word);
  const data = await fetchJson(url);
  const games = (data && data.data && data.data.games) || {};
  return { total: games.total || 0, list: pick(games.list || []) };
}
async function searchRecommend(word) {
  const url = 'https://www.66rpg.com/ajax/search/recommend.json?word=' + encodeURIComponent(word);
  const data = await fetchJson(url);
  const d = (data && data.data) || {};
  return { total: d.total || 0, list: pick(d.list || []) };
}

/** 名称相似度：0~1 */
function similarity(query, candidate) {
  const a = norm(query);
  const b = norm(candidate);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a === b.replace(/[上中下]$/u, '') || b === a.replace(/[上中下]$/u, '')) return 0.98;
  if (a.includes(b) || b.includes(a)) {
    const short = Math.min(a.length, b.length);
    const long = Math.max(a.length, b.length);
    return 0.75 + 0.2 * (short / long);
  }
  // 字符重叠率（兼容繁简差异，如 头七/頭七）
  const setA = new Set(a.split(''));
  let hit = 0;
  for (const ch of new Set(b.split(''))) if (setA.has(ch)) hit += 1;
  const ratio = hit / Math.max(a.length, new Set(b).size);
  return ratio * 0.7;
}

function classify(score) {
  if (score >= 0.99) return 'exact';
  if (score >= 0.86) return 'probable';
  if (score >= 0.6) return 'review';
  return 'none';
}

async function download(url, dest) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Referer: 'https://www.66rpg.com/' } });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(dest, buf);
  return buf.length;
}

async function main() {
  const args = process.argv.slice(2);
  const doDownload = args.includes('--download');
  const limitIdx = args.indexOf('--limit');
  const limit = limitIdx >= 0 ? Number(args[limitIdx + 1]) : null;
  const idIdx = args.indexOf('--id');
  const onlyId = idIdx >= 0 ? args[idIdx + 1] : null;

  const works = loadWorks();
  const mapping = loadJson(MAPPING_FILE);
  let targets = works.filter((w) => w.platform === '橙光');
  if (onlyId) targets = targets.filter((w) => w.id === onlyId);
  if (limit) targets = targets.slice(0, limit);
  if (doDownload) fs.mkdirSync(STAGE_DIR, { recursive: true });

  const results = [];
  for (const w of targets) {
    const rec = {
      id: w.id,
      name: w.name,
      currentFile: (mapping[w.id] && mapping[w.id].file) || null,
      status: 'none',
      gindex: null,
      matchedName: null,
      author: null,
      coverUrl: null,
      score: 0,
      query: null,
      saved: null,
      candidates: [],
    };
    const qs = queries(w.name);
    let bestOverall = null; // 跨所有检索词的最佳命中
    for (const q of qs) {
      let searchResult;
      try {
        searchResult = await search(q);
        if (!searchResult.list.length) searchResult = await searchRecommend(q);
      } catch (e) {
        rec.error = String(e.message || e);
        await sleep(400);
        continue;
      }
      if (!searchResult.list.length) {
        await sleep(300);
        continue;
      }
      const ranked = searchResult.list
        .map((it) => Object.assign({}, it, { score: similarity(q, it.name) }))
        .sort((a, b) => b.score - a.score);
      const attempt = {
        query: q,
        candidates: ranked.slice(0, 4),
        best: ranked[0],
      };
      if (!bestOverall || attempt.best.score > bestOverall.best.score) bestOverall = attempt;
      if (ranked[0].score >= 0.6) break;
      await sleep(300);
    }

    if (bestOverall) {
      rec.query = bestOverall.query;
      rec.candidates = bestOverall.candidates.map((c) => ({
        gindex: c.gindex,
        name: c.name,
        author: c.author,
        score: Number(c.score.toFixed(3)),
        icon: c.icon,
      }));
      const best = bestOverall.best;
      rec.status = classify(best.score);
      rec.gindex = best.gindex;
      rec.matchedName = best.name;
      rec.author = best.author;
      rec.coverUrl = best.icon;
      rec.score = Number(best.score.toFixed(3));
    }

    if (doDownload && rec.coverUrl && rec.status !== 'none') {
      const ext = /\.png($|\?)/i.test(rec.coverUrl) ? '.png' : '.jpg';
      const dest = path.join(STAGE_DIR, rec.id + ext);
      try {
        const size = await download(rec.coverUrl, dest);
        rec.saved = path.relative(ROOT, dest).replace(/\\/g, '/') + ' (' + Math.round(size / 1024) + 'KB)';
      } catch (e) {
        rec.saved = 'ERR ' + e.message;
      }
    }

    console.log(
      [rec.status.padEnd(9), rec.id, String(rec.score).padEnd(5), (rec.matchedName || '-').padEnd(30), w.name].join(' ')
    );
    results.push(rec);
    await sleep(320);
  }

  fs.writeFileSync(OUT_JSON, JSON.stringify(results, null, 2), 'utf8');

  const tally = results.reduce((a, r) => ((a[r.status] = (a[r.status] || 0) + 1), a), {});
  const lines = ['# 66rpg 原封面匹配清单', ''];
  lines.push('橙光作品共 ' + results.length + ' 部。状态统计：' + JSON.stringify(tally));
  lines.push('');
  lines.push('| 状态 | 作品 | 现有封面 | 匹配到的橙光作品 (gindex) | 作者 | 相似度 |');
  lines.push('| --- | --- | --- | --- | --- | --- |');
  for (const r of results) {
    lines.push(
      `| ${r.status} | ${r.name} (${r.id}) | ${r.currentFile || '—'} | ${r.matchedName || '—'} ${r.gindex ? '(' + r.gindex + ')' : ''} | ${r.author || '—'} | ${r.score || '—'} |`
    );
  }
  lines.push('');
  lines.push('## 需要人工核对的条目（review / 候选多于一个）');
  for (const r of results.filter((r) => r.status === 'review' || r.candidates.length > 1)) {
    lines.push('');
    lines.push('- **' + r.name + '** (' + r.id + ') 检索词：' + (r.query || r.name));
    for (const c of r.candidates) {
      lines.push(`  - ${c.score} | ${c.name} | ${c.author} | ${c.gindex} | ${c.icon}`);
    }
  }
  fs.writeFileSync(OUT_MD, lines.join('\n'), 'utf8');

  console.log('\n=== 统计 ===\n' + JSON.stringify(tally, null, 2));
  console.log('JSON: ' + path.relative(ROOT, OUT_JSON));
  console.log('MD  : ' + path.relative(ROOT, OUT_MD));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
