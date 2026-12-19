/**
 * 应用 66rpg 原封面替换
 *
 * 读取 scripts/66rpg-cover-match.json 中的匹配结果，把命中（exact/probable/review）
 * 的封面从暂存目录 assets/covers/66rpg/ 复制为独立文件 assets/covers/<id>-66rpg.<ext>，
 * 写入 new-cover-mapping.json，并清除 cover-overrides.json 中对应的旧裁剪参数。
 *
 * 不改动作品原始封面文件，可随时回滚。
 *
 * 用法:
 *   node scripts/apply-66rpg-covers.cjs --dry-run   # 只打印将要执行的动作
 *   node scripts/apply-66rpg-covers.cjs             # 实际执行
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const STAGE_DIR = path.join(ROOT, 'assets', 'covers', '66rpg');
const COVERS_DIR = path.join(ROOT, 'assets', 'covers');
const MATCH_FILE = path.join(ROOT, 'scripts', '66rpg-cover-match.json');
const MAPPING_FILE = path.join(ROOT, 'new-cover-mapping.json');
const OVERRIDES_FILE = path.join(ROOT, 'cover-overrides.json');

const ACCEPT = new Set(['exact', 'probable', 'review']);

const dryRun = process.argv.includes('--dry-run');

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    return fallback;
  }
}

function main() {
  const results = readJson(MATCH_FILE, []);
  const mapping = readJson(MAPPING_FILE, {});
  const overrides = readJson(OVERRIDES_FILE, {});

  const accepted = results.filter((r) => ACCEPT.has(r.status) && r.coverUrl);
  const skipped = results.filter((r) => !ACCEPT.has(r.status));

  // 安全检查：现有 mapping 的每一项都应该在本次替换范围内，否则不应误清其裁剪参数
  const mappingNotAccepted = Object.keys(mapping).filter((id) => !accepted.some((r) => r.id === id));

  const report = { copied: [], missing: [], mappingNotAccepted, skipped: skipped.map((r) => r.id + ' ' + r.name) };

  for (const r of accepted) {
    const ext = /\.png($|\?)/i.test(r.coverUrl) ? '.png' : '.jpg';
    const staged = path.join(STAGE_DIR, r.id + ext);
    if (!fs.existsSync(staged)) {
      report.missing.push(r.id + ' (' + staged + ')');
      continue;
    }
    const destName = r.id + '-66rpg' + ext;
    if (!dryRun) {
      fs.copyFileSync(staged, path.join(COVERS_DIR, destName));
      mapping[r.id] = { file: destName };
      if (Object.prototype.hasOwnProperty.call(overrides, r.id)) delete overrides[r.id];
    }
    report.copied.push(r.id + ' -> ' + destName);
  }

  if (!dryRun) {
    fs.writeFileSync(MAPPING_FILE, JSON.stringify(mapping, null, 2) + '\n', 'utf8');
    fs.writeFileSync(OVERRIDES_FILE, JSON.stringify(overrides, null, 2) + '\n', 'utf8');
  }

  console.log('模式:', dryRun ? 'DRY-RUN' : 'APPLY');
  console.log('命中替换:', report.copied.length, '部');
  console.log('缺少暂存文件:', report.missing.length ? report.missing.join(', ') : '无');
  console.log('mapping 中未命中的项:', report.mappingNotAccepted.length ? report.mappingNotAccepted.join(', ') : '无');
  console.log('跳过(未命中):', report.skipped.join(' | ') || '无');
  console.log('剩余 mapping 条目:', Object.keys(mapping).length);
  console.log('剩余 overrides 条目:', Object.keys(overrides).length);
  if (dryRun) console.log('\n前 10 条:\n' + report.copied.slice(0, 10).join('\n'));
}

main();
