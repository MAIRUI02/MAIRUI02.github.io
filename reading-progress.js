/**
 * Reading Progress Positive-Feedback System (阅读进度正反馈系统)
 * Pure client-side localStorage persistence, dual-mode (visitor / owner),
 * ornate enamel achievement badges, 16-week Morandi heatmap, undo toast,
 * continue-reading quick strip, progress filter, backup reminder, and receipt generator.
 */
(() => {
  'use strict';

  const PROGRESS_KEY = 'archive_reading_progress';
  const LOG_KEY = 'archive_reading_log';
  const META_KEY = 'archive_reading_meta';
  const BADGE_KEY = 'archive_reading_badges';
  const ASSET_BASE = 'assets/stickers/read/';
  const UNITS = {
    chapter: { label: '章', short: '章', step: 1 },
    percent: { label: '百分比', short: '%', step: 5 },
    hour: { label: '小时', short: 'h', step: 0.5 },
    route: { label: '分线/结局', short: '线', step: 1 },
  };
  const STATUS_MAP = {
    unread: '待读',
    reading: '在读',
    caught: '追平',
    done: '读完',
  };

  // 24 Ornate Enamel Badges mapped to the sliced sheets in assets/stickers/read/
  const BADGES = [
    // Set 1: 坚持与累积 (s-3242382386)
    { id: 'first_open', group: '坚持与累积', name: '初阅启封', desc: '完成首次阅读打卡', img: 'set1_01.png', value: s => s.totalLogs, goal: 1, unit: '次' },
    { id: 'streak_3', group: '坚持与累积', name: '三日微光', desc: '连续阅读 3 天', img: 'set1_02.png', value: s => s.maxStreak, goal: 3, unit: '天' },
    { id: 'streak_7', group: '坚持与累积', name: '七日长明', desc: '连续阅读 7 天', img: 'set1_03.png', value: s => s.maxStreak, goal: 7, unit: '天' },
    { id: 'streak_14', group: '坚持与累积', name: '双周灯火', desc: '连续阅读 14 天', img: 'set1_04.png', value: s => s.maxStreak, goal: 14, unit: '天' },
    { id: 'logs_10', group: '坚持与累积', name: '十页手记', desc: '累计推进 10 次', img: 'set1_05.png', value: s => s.totalLogs, goal: 10, unit: '次' },
    { id: 'logs_30', group: '坚持与累积', name: '三十刻钟', desc: '累计推进 30 次', img: 'set1_06.png', value: s => s.totalLogs, goal: 30, unit: '次' },
    { id: 'done_1', group: '坚持与累积', name: '首卷落印', desc: '标记读完 1 部作品', img: 'set1_07.png', value: s => s.doneCount, goal: 1, unit: '部' },
    { id: 'done_5', group: '坚持与累积', name: '卷帙浩繁', desc: '标记读完 5 部作品', img: 'set1_08.png', value: s => s.doneCount, goal: 5, unit: '部' },
    // Set 2: 作息与氛围彩蛋 (s-2811733898)
    { id: 'night_owl', group: '作息与氛围', name: '守夜猫头鹰', desc: '23:00–04:00 间打卡', img: 'set2_01.png', value: s => Number(Boolean(s.flags.nightOwl)), goal: 1, unit: '次' },
    { id: 'candle_late', group: '作息与氛围', name: '烛下夜读', desc: '21:00–23:00 间打卡', img: 'set2_02.png', value: s => Number(Boolean(s.flags.eveningRead)), goal: 1, unit: '次' },
    { id: 'early_bird', group: '作息与氛围', name: '晨曦铃兰', desc: '05:00–09:00 间打卡', img: 'set2_03.png', value: s => Number(Boolean(s.flags.morningRead)), goal: 1, unit: '次' },
    { id: 'afternoon_tea', group: '作息与氛围', name: '午后茶歇', desc: '14:00–17:00 间打卡', img: 'set2_04.png', value: s => Number(Boolean(s.flags.afternoonRead)), goal: 1, unit: '次' },
    { id: 'weekend_sun', group: '作息与氛围', name: '假日晴窗', desc: '在周末推进阅读', img: 'set2_05.png', value: s => Number(Boolean(s.flags.weekendRead)), goal: 1, unit: '次' },
    { id: 'halfway_mark', group: '作息与氛围', name: '半卷回响', desc: '任一作品进度达 50%', img: 'set2_06.png', value: s => s.bestPercent, goal: 50, unit: '个百分点' },
    { id: 'sprint_mark', group: '作息与氛围', name: '终章冲刺', desc: '任一作品进度达 75%', img: 'set2_07.png', value: s => s.bestPercent, goal: 75, unit: '个百分点' },
    { id: 'month_15', group: '作息与氛围', name: '月下书签', desc: '本月累计推进 15 次', img: 'set2_08.png', value: s => s.monthLogs, goal: 15, unit: '次' },
    // Set 3: 分区/路线收集/破冰 (s-2654271571)
    { id: 'area_ancient', group: '分区与破冰', name: '折扇古韵', desc: '记录 1 部古风区作品', img: 'set3_01.png', value: s => s.areas['古风区'], goal: 1, unit: '部' },
    { id: 'area_ancient_3', group: '分区与破冰', name: '青玉藏珍', desc: '记录 3 部古风区作品', img: 'set3_02.png', value: s => s.areas['古风区'], goal: 3, unit: '部' },
    { id: 'area_modern', group: '分区与破冰', name: '现代奇谭', desc: '记录 1 部现代区作品', img: 'set3_03.png', value: s => s.areas['现代区'], goal: 1, unit: '部' },
    { id: 'area_film', group: '分区与破冰', name: '光影入场券', desc: '记录 1 部光影区作品', img: 'set3_04.png', value: s => s.areas['光影区'], goal: 1, unit: '部' },
    { id: 'area_real', group: '分区与破冰', name: '星光留影', desc: '记录 1 部真人区作品', img: 'set3_05.png', value: s => s.areas['真人区'], goal: 1, unit: '部' },
    { id: 'caught_up', group: '分区与破冰', name: '追平前线', desc: '标记追平 1 部连载', img: 'set3_06.png', value: s => s.caughtCount, goal: 1, unit: '部' },
    { id: 'route_lover', group: '分区与破冰', name: '多线旅人', desc: '记录 1 部含分线/结局的作品', img: 'set3_07.png', value: s => s.routeCount, goal: 1, unit: '部' },
    { id: 'explorer_all', group: '分区与破冰', name: '破茧全览', desc: '记录 5 部及以上不同作品', img: 'set3_08.png', value: s => s.trackedCount, goal: 5, unit: '部' },
  ];

  const BADGE_GROUPS = ['全部', '坚持与累积', '作息与氛围', '分区与破冰'];

  const worksList = () => window.WORKS || window.WORKS_DATA || [];
  const worksById = () => {
    const map = new Map();
    for (const w of worksList()) map.set(w.id, w);
    return map;
  };

  function safeRead(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function safeWrite(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      console.warn('localStorage write failed:', key, e);
    }
  }

  function pad2(n) { return String(n).padStart(2, '0'); }
  function dateKeyOf(d = new Date()) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }
  function monthPrefixOf(d = new Date()) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-`;
  }
  function cleanTitle(name) {
    return String(name || '').trim().replace(/^《([^》]+)》.*$/, '$1') || name || '';
  }
  function categoryOf(work) {
    const tags = work?.tags || [];
    for (const area of ['光影区', '真人区', '古风区', '现代区']) {
      if (tags.includes(area)) return area;
    }
    if (tags.includes('古风')) return '古风区';
    return '其他作品';
  }
  function reducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  // ---------- Storage Access ----------
  function getProgressMap() { return safeRead(PROGRESS_KEY, {}); }
  function saveProgressMap(m) { safeWrite(PROGRESS_KEY, m); }
  function getLogMap() { return safeRead(LOG_KEY, {}); }
  function saveLogMap(m) { safeWrite(LOG_KEY, m); }
  function getMeta() { return safeRead(META_KEY, { mode: 'visitor', lastExportAt: 0, flags: {} }); }
  function saveMeta(m) { safeWrite(META_KEY, m); }
  function getUnlockedBadges() { return safeRead(BADGE_KEY, {}); }
  function saveUnlockedBadges(b) { safeWrite(BADGE_KEY, b); }

  // ---------- Owner Static Record Parsing ----------
  function parseOwnerRecord(work) {
    if (!work) return null;
    const ps = String(work.playStatus || '').trim();
    const curCh = Number(work.currentChapter);
    const totCh = Number(work.totalChapters);
    const timeMatch = String(work.playTime || '').match(/(\d+(?:\.\d+)?)/);
    let status = 'unread';
    if (/读完|已完|通关/.test(ps) && !/单线|等待下周目/.test(ps)) status = 'done';
    else if (/追平/.test(ps)) status = 'caught';
    else if (/在读|进行|游玩中|单线/.test(ps) || curCh > 0) status = 'reading';

    if (curCh > 0 || totCh > 0) {
      return {
        status,
        unit: 'chapter',
        current: curCh || 0,
        total: totCh || 0,
        updatedAt: work.updated ? Date.parse(work.updated.replace(/\//g, '-')) || 0 : 0,
        fromOwner: true,
      };
    }
    if (/单线/.test(ps)) {
      return { status: 'reading', unit: 'route', current: 1, total: 2, updatedAt: 0, fromOwner: true };
    }
    if (timeMatch && (status === 'done' || status === 'reading')) {
      const h = Number(timeMatch[1]);
      return {
        status,
        unit: 'hour',
        current: h,
        total: status === 'done' ? h : 0,
        updatedAt: work.updated ? Date.parse(work.updated.replace(/\//g, '-')) || 0 : 0,
        fromOwner: true,
      };
    }
    if (status === 'done' || status === 'caught' || status === 'reading') {
      return {
        status,
        unit: 'percent',
        current: status === 'done' || status === 'caught' ? 100 : 0,
        total: 100,
        updatedAt: work.updated ? Date.parse(work.updated.replace(/\//g, '-')) || 0 : 0,
        fromOwner: true,
      };
    }
    return null;
  }

  let currentMode = getMeta().mode === 'owner' ? 'owner' : 'visitor';
  let activeFilter = 'all'; // all | reading | unread | done | tracked
  let activeBadgeTab = '全部';
  let lastUndo = null;
  let lastSlamWorkId = null;

  function getRecord(workId, mode = currentMode) {
    if (!workId) return null;
    if (mode === 'owner') {
      return parseOwnerRecord(worksById().get(workId));
    }
    const map = getProgressMap();
    return map[workId] || null;
  }

  function computePercent(rec) {
    if (!rec) return null;
    if (rec.status === 'done') return 100;
    if (rec.unit === 'percent') {
      if (rec.current > 0) return Math.min(100, Math.round(rec.current));
      return rec.status === 'caught' ? 100 : 0;
    }
    if (rec.total && rec.total > 0) {
      return Math.min(100, Math.round((Number(rec.current || 0) / Number(rec.total)) * 100));
    }
    if (rec.status === 'caught') return 100;
    return null;
  }

  function stageInfo(rec) {
    if (!rec) return { key: 'unread', label: '', short: '', cls: '' };
    if (rec.status === 'done') return { key: 'done', label: '已读完', short: '完', cls: 'is-done' };
    if (rec.status === 'caught') return { key: 'caught', label: '已追平', short: '平', cls: 'is-caught' };
    const pct = computePercent(rec);
    if (pct !== null && pct >= 75) return { key: 'sprint', label: '冲刺中', short: '冲', cls: '' };
    if (pct !== null && pct >= 50) return { key: 'half', label: '已过半', short: '半', cls: '' };
    if (rec.status === 'reading' || (rec.current || 0) > 0) return { key: 'reading', label: '在读', short: '读', cls: '' };
    return { key: 'unread', label: '待读', short: '', cls: '' };
  }

  function formatProgressText(rec) {
    if (!rec) return '未记录 · 点击 +1 开启你的阅读打卡';
    const unit = UNITS[rec.unit] || UNITS.chapter;
    const pct = computePercent(rec);
    if (rec.unit === 'percent') {
      return `${Math.round(rec.current || pct || 0)}% · ${STATUS_MAP[rec.status] || '在读'}`;
    }
    const curStr = rec.current != null ? String(rec.current) : '0';
    const totStr = rec.total > 0 ? ` / ${rec.total}` : '';
    const pctStr = pct !== null ? ` (${pct}%)` : '';
    return `${curStr}${totStr} ${unit.short}${pctStr}`;
  }

  // ---------- Stats & Badge Evaluation ----------
  function computeStats() {
    const progress = getProgressMap();
    const log = getLogMap();
    const meta = getMeta();
    const wMap = worksById();
    const entries = Object.entries(progress);
    const areas = { '古风区': 0, '现代区': 0, '光影区': 0, '真人区': 0, '其他作品': 0 };
    let doneCount = 0, caughtCount = 0, routeCount = 0, bestPercent = 0;
    for (const [id, rec] of entries) {
      if (rec.status === 'done') doneCount++;
      if (rec.status === 'caught') caughtCount++;
      if (rec.unit === 'route') routeCount++;
      const pct = computePercent(rec);
      bestPercent = Math.max(bestPercent, pct ?? 0);
      const w = wMap.get(id);
      if (w) areas[categoryOf(w)] = (areas[categoryOf(w)] || 0) + 1;
    }

    const keys = Object.keys(log).filter(k => (log[k] || 0) > 0).sort();
    const totalLogs = keys.reduce((sum, k) => sum + Number(log[k] || 0), 0);
    const mp = monthPrefixOf();
    const monthLogs = keys.filter(k => k.startsWith(mp)).reduce((sum, k) => sum + Number(log[k] || 0), 0);

    // Current streak
    let streak = 0;
    const cursor = new Date();
    if (!log[dateKeyOf(cursor)]) cursor.setDate(cursor.getDate() - 1);
    while (log[dateKeyOf(cursor)] > 0) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }

    // Max streak
    let maxStreak = 0, run = 0, prevMs = null;
    for (const k of keys) {
      const [y, m, d] = k.split('-').map(Number);
      const ms = Date.UTC(y, m - 1, d);
      if (prevMs !== null && ms - prevMs === 86400000) run++;
      else run = 1;
      if (run > maxStreak) maxStreak = run;
      prevMs = ms;
    }

    return {
      trackedCount: entries.length,
      doneCount,
      caughtCount,
      routeCount,
      bestPercent,
      areas,
      totalLogs,
      monthLogs,
      streak,
      maxStreak,
      flags: meta.flags || {},
    };
  }

  function recordTimeFlags() {
    const meta = getMeta();
    meta.flags = meta.flags || {};
    const now = new Date();
    const h = now.getHours();
    const day = now.getDay();
    if (h >= 23 || h < 4) meta.flags.nightOwl = true;
    if (h >= 21 && h < 23) meta.flags.eveningRead = true;
    if (h >= 5 && h < 9) meta.flags.morningRead = true;
    if (h >= 14 && h < 17) meta.flags.afternoonRead = true;
    if (day === 0 || day === 6) meta.flags.weekendRead = true;
    saveMeta(meta);
  }

  // ---------- Audio Manager ----------
  const AUDIO_BASE = 'assets/audio/';
  const AUDIO_CONFIG = {
    tick: { file: 'tick.mp3', volume: 0.28 },
    badge: { file: 'badge.mp3', volume: 0.38 },
    stamp: { file: 'stamp.mp3', volume: 0.35 },
    challenge: { file: 'challenge.mp3', volume: 0.4 },
    undo: { file: 'undo.mp3', volume: 0.25 },
  };
  const audioPool = {};
  function isSoundEnabled() {
    return getMeta().sound !== false;
  }
  function setSoundEnabled(on) {
    const m = getMeta();
    m.sound = Boolean(on);
    saveMeta(m);
    const btn = hubEl?.querySelector('[data-rp-sound]');
    if (btn) {
      btn.setAttribute('aria-pressed', String(m.sound));
      btn.textContent = m.sound ? '音效开' : '已静音';
      btn.title = m.sound ? '点击静音阅读反馈音效' : '点击开启阅读反馈音效';
    }
  }
  function playSound(key) {
    if (!isSoundEnabled()) return;
    const cfg = AUDIO_CONFIG[key];
    if (!cfg) return;
    try {
      let audio = audioPool[key];
      if (!audio) {
        audio = new Audio(AUDIO_BASE + cfg.file);
        audio.preload = 'auto';
        audioPool[key] = audio;
      }
      audio.volume = cfg.volume;
      audio.currentTime = 0;
      const p = audio.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {}
  }

  function checkAndUnlockBadges(silent = false) {
    const stats = computeStats();
    const unlocked = getUnlockedBadges();
    const newlyUnlocked = [];
    for (const b of BADGES) {
      if (!unlocked[b.id] && b.value(stats) >= b.goal) {
        unlocked[b.id] = { unlockedAt: Date.now() };
        newlyUnlocked.push(b);
      }
    }
    if (newlyUnlocked.length) {
      saveUnlockedBadges(unlocked);
      if (!silent) {
        const first = newlyUnlocked[0];
        playSound('badge');
        showToast(
          newlyUnlocked.length === 1
            ? `解锁新徽章「${first.name}」`
            : `解锁 ${newlyUnlocked.length} 枚新徽章：「${first.name}」等`,
          { badgeImg: ASSET_BASE + first.img, duration: 4000, achievement: true }
        );
      }
    }
    return newlyUnlocked;
  }

  function needsBackupReminder() {
    const tracked = Object.keys(getProgressMap()).length;
    if (tracked < 5) return false;
    const { lastExportAt = 0 } = getMeta();
    if (!lastExportAt) return true;
    return (Date.now() - lastExportAt) > 30 * 86400000;
  }

  // ---------- Mutations + Undo ----------
  function emitChange(workId, dateKey) {
    window.dispatchEvent(new CustomEvent('archive:progress:changed', {
      detail: { workId, dateKey, mode: currentMode },
    }));
  }

  function applyUpdate(workId, nextRec, { logDelta = 1, message = '', slam = false, undoable = true } = {}) {
    const switching = currentMode === 'owner';
    if (switching) {
      // Automatically switch visitor to personal mode on edit so owner static data stays untouched
      currentMode = 'visitor';
      const m = getMeta();
      m.mode = 'visitor';
      saveMeta(m);
    }
    const progress = getProgressMap();
    const log = getLogMap();
    const today = dateKeyOf();
    const prevRec = progress[workId] ? { ...progress[workId] } : null;
    const prevLogVal = Number(log[today] || 0);
    const prevStage = stageInfo(prevRec).key;

    if (undoable) {
      lastUndo = { workId, prevRec, dateKey: today, prevLogVal };
    }

    if (nextRec === null) {
      delete progress[workId];
    } else {
      nextRec.updatedAt = Date.now();
      progress[workId] = nextRec;
    }
    saveProgressMap(progress);

    if (logDelta > 0) {
      log[today] = prevLogVal + logDelta;
      saveLogMap(log);
      recordTimeFlags();
    }

    const nextStage = stageInfo(nextRec).key;
    const crossedStage = slam || (nextRec && ['half', 'sprint', 'done', 'caught'].includes(nextStage) && nextStage !== prevStage);
    if (crossedStage) lastSlamWorkId = workId;

    const unlocked = checkAndUnlockBadges(false);
    if (!unlocked.length) {
      playSound(slam || (nextRec && (nextRec.status === 'done' || nextRec.status === 'caught') && nextStage !== prevStage) ? 'stamp' : 'tick');
    }
    emitChange(switching ? null : workId, today);
    if (switching) updateHubFull();
    else updateHubIncremental(today);

    if (message && !unlocked.length) {
      showToast(message, { undo: undoable });
    }
  }

  function undoLast() {
    if (!lastUndo) return;
    const { workId, prevRec, dateKey, prevLogVal } = lastUndo;
    lastUndo = null;
    const progress = getProgressMap();
    const log = getLogMap();
    if (prevRec === null) delete progress[workId];
    else progress[workId] = prevRec;
    saveProgressMap(progress);
    if (prevLogVal <= 0) delete log[dateKey];
    else log[dateKey] = prevLogVal;
    saveLogMap(log);
    playSound('undo');
    emitChange(workId, dateKey);
    updateHubIncremental(dateKey);
    showToast('已撤销上一次操作', { duration: 1800 });
  }

  function quickIncrement(workId) {
    const existing = getRecord(workId, 'visitor');
    const unitKey = existing?.unit || (worksById().get(workId)?.totalChapters ? 'chapter' : 'chapter');
    const unit = UNITS[unitKey] || UNITS.chapter;
    const ownerHint = parseOwnerRecord(worksById().get(workId));
    const baseTotal = existing?.total || (unitKey === 'chapter' && ownerHint?.unit === 'chapter' ? ownerHint.total : (unitKey === 'percent' ? 100 : 0));
    const cur = Number(existing?.current || 0);
    let nextCur = Math.round((cur + unit.step) * 10) / 10;
    let nextStatus = existing?.status || 'reading';
    if (nextStatus === 'unread') nextStatus = 'reading';
    let slam = false;
    if (baseTotal > 0 && nextCur >= baseTotal) {
      nextCur = baseTotal;
      nextStatus = 'done';
      slam = true;
    }
    const nextRec = {
      status: nextStatus,
      unit: unitKey,
      current: nextCur,
      total: baseTotal,
      updatedAt: Date.now(),
    };
    const w = worksById().get(workId);
    const label = cleanTitle(w?.name || workId);
    applyUpdate(workId, nextRec, {
      logDelta: 1,
      slam,
      message: slam ? `《${label}》已读完，落印纪念！` : `《${label}》+${unit.step}${unit.short} → ${nextCur}${baseTotal ? '/' + baseTotal : ''}`,
    });
    return nextRec;
  }

  function setStatus(workId, status) {
    const existing = getRecord(workId, 'visitor') || { unit: 'chapter', current: 0, total: 0 };
    const nextRec = { ...existing, status, updatedAt: Date.now() };
    if (status === 'done') {
      if (nextRec.unit === 'percent') { nextRec.current = 100; nextRec.total = 100; }
      else if (nextRec.total > 0) nextRec.current = nextRec.total;
    }
    const w = worksById().get(workId);
    const label = cleanTitle(w?.name || workId);
    applyUpdate(workId, nextRec, {
      logDelta: 1,
      slam: status === 'done' || status === 'caught',
      message: `《${label}》已标记为「${STATUS_MAP[status] || status}」`,
    });
    return nextRec;
  }

  function saveManual(workId, { unit, current, total, status }) {
    const u = UNITS[unit] ? unit : 'chapter';
    const cur = Math.max(0, Number(current) || 0);
    const tot = u === 'percent' ? 100 : Math.max(0, Number(total) || 0);
    let st = STATUS_MAP[status] ? status : (cur > 0 ? 'reading' : 'unread');
    if (tot > 0 && cur >= tot && st === 'reading') st = 'done';
    const nextRec = { status: st, unit: u, current: cur, total: tot, updatedAt: Date.now() };
    const w = worksById().get(workId);
    applyUpdate(workId, nextRec, {
      logDelta: 1,
      slam: st === 'done' || st === 'caught',
      message: `已更新《${cleanTitle(w?.name || workId)}》的阅读进度`,
    });
    return nextRec;
  }

  function matchesFilter(work) {
    if (!work || activeFilter === 'all') return true;
    const rec = getRecord(work.id, currentMode);
    if (activeFilter === 'tracked') return Boolean(rec);
    if (activeFilter === 'reading') return rec && (rec.status === 'reading' || rec.status === 'caught');
    if (activeFilter === 'done') return rec && rec.status === 'done';
    if (activeFilter === 'unread') return !rec || rec.status === 'unread';
    return true;
  }

  // ---------- Toast ----------
  let toastEl = null;
  let toastTimer = null;
  function showToast(msg, opts = {}) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'rp-toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.append(toastEl);
    }
    toastEl.replaceChildren();
    toastEl.classList.toggle('is-achievement', Boolean(opts.achievement || opts.badgeImg));
    if (opts.badgeImg) {
      const img = document.createElement('img');
      img.className = 'rp-toast-badge';
      img.src = opts.badgeImg;
      img.alt = '';
      toastEl.append(img);
    }
    const text = document.createElement('span');
    text.textContent = msg;
    toastEl.append(text);
    if (opts.undo && lastUndo) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rp-toast-undo';
      btn.textContent = '撤销';
      btn.onclick = () => {
        toastEl.classList.remove('is-show');
        undoLast();
      };
      toastEl.append(btn);
    }
    toastEl.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-show'), opts.duration || 3600);
  }

  // ---------- Export / Import ----------
  function exportBackup() {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      progress: getProgressMap(),
      log: getLogMap(),
      badges: getUnlockedBadges(),
      meta: getMeta(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `阅读进度备份-${dateKeyOf()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    const m = getMeta();
    m.lastExportAt = Date.now();
    saveMeta(m);
    updateHubFull();
    showToast('已导出本地阅读进度备份 JSON', { duration: 2400 });
  }

  function triggerImport() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(String(reader.result || '{}'));
          if (!data || typeof data.progress !== 'object') throw new Error('invalid');
          const mergedProg = { ...getProgressMap(), ...data.progress };
          const mergedLog = { ...getLogMap() };
          if (data.log && typeof data.log === 'object') {
            for (const [k, v] of Object.entries(data.log)) {
              mergedLog[k] = Math.max(Number(mergedLog[k] || 0), Number(v || 0));
            }
          }
          saveProgressMap(mergedProg);
          saveLogMap(mergedLog);
          if (data.badges && typeof data.badges === 'object') {
            saveUnlockedBadges({ ...getUnlockedBadges(), ...data.badges });
          }
          checkAndUnlockBadges(true);
          window.dispatchEvent(new CustomEvent('archive:progress:changed', { detail: { workId: null, mode: currentMode } }));
          updateHubFull();
          showToast(`已导入 ${Object.keys(data.progress).length} 部作品进度`, { duration: 2600 });
        } catch {
          showToast('备份文件格式不正确，请确认是本页导出的 JSON', { duration: 3000 });
        }
      };
      reader.readAsText(file);
    };
    input.click();
  }

  // ---------- Receipt Generator (Canvas PNG) ----------
  let receiptDialog = null;
  function openReceipt() {
    if (!receiptDialog) {
      receiptDialog = document.createElement('dialog');
      receiptDialog.className = 'rp-receipt-dialog';
      receiptDialog.setAttribute('aria-label', '我的阅读小票');
      receiptDialog.innerHTML = `
        <div class="rp-receipt-head">
          <h3>我的阅读小票</h3>
          <button type="button" class="rp-tool-btn" data-rp-close>关闭</button>
        </div>
        <div class="rp-receipt-canvas-wrap"><canvas width="360" height="520"></canvas></div>
        <div class="rp-receipt-actions">
          <button type="button" class="rp-tool-btn" data-rp-print>打印</button>
          <a class="rp-tool-btn rp-tool-btn--primary" data-rp-dl download="我的阅读小票-${dateKeyOf()}.png">下载 PNG 小票</a>
        </div>`;
      document.body.append(receiptDialog);
      receiptDialog.querySelector('[data-rp-close]').onclick = () => receiptDialog.close();
      receiptDialog.querySelector('[data-rp-print]').onclick = () => window.print();
    }
    const canvas = receiptDialog.querySelector('canvas');
    drawReceiptCanvas(canvas);
    receiptDialog.querySelector('[data-rp-dl]').href = canvas.toDataURL('image/png');
    receiptDialog.showModal();
  }

  function drawReceiptCanvas(canvas) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const stats = computeStats();
    const unlocked = getUnlockedBadges();
    const unlockedList = BADGES.filter(b => unlocked[b.id]);
    const now = new Date();
    const monthTitle = `${now.getFullYear()} 年 ${now.getMonth() + 1} 月`;

    ctx.fillStyle = '#faf7f0';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#d6d3c7';
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 10, W - 20, H - 20);

    // Header
    ctx.fillStyle = '#373c36';
    ctx.font = 'bold 20px "Noto Serif SC", "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.fillText('私人阅览室 · 阅读小票', W / 2, 54);
    ctx.fillStyle = '#646b60';
    ctx.font = '12px sans-serif';
    ctx.fillText(`${monthTitle}  ·  NO.${pad2(now.getMonth() + 1)}${pad2(now.getDate())}`, W / 2, 78);

    // Dashed divider
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(28, 96);
    ctx.lineTo(W - 28, 96);
    ctx.stroke();
    ctx.setLineDash([]);

    // Rows
    const rows = [
      ['本月推进次数', `${stats.monthLogs} 次`],
      ['累计打卡次数', `${stats.totalLogs} 次`],
      ['当前连续阅读', `${stats.streak} 天`],
      ['最长连读记录', `${stats.maxStreak} 天`],
      ['正在记录作品', `${stats.trackedCount} 部`],
      ['已读完落印', `${stats.doneCount} 部`],
      ['已解锁徽章', `${unlockedList.length} / ${BADGES.length} 枚`],
    ];
    ctx.textAlign = 'left';
    let y = 132;
    for (const [k, v] of rows) {
      ctx.fillStyle = '#646b60';
      ctx.font = '14px sans-serif';
      ctx.fillText(k, 34, y);
      ctx.fillStyle = '#373c36';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(v, W - 34, y);
      ctx.textAlign = 'left';
      y += 32;
    }

    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(28, y + 6);
    ctx.lineTo(W - 28, y + 6);
    ctx.stroke();
    ctx.setLineDash([]);

    // Badges summary
    ctx.fillStyle = '#373c36';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('已点亮徽章', 34, y + 36);
    ctx.fillStyle = '#5e7054';
    ctx.font = '12px sans-serif';
    const names = unlockedList.slice(0, 6).map(b => b.name).join(' · ') || '首次打卡即可解锁「初阅启封」';
    ctx.fillText(names.slice(0, 26), 34, y + 60);
    if (names.length > 26) ctx.fillText(names.slice(26, 52), 34, y + 80);

    // Vintage red stamp
    ctx.save();
    ctx.translate(W - 88, H - 92);
    ctx.rotate(-0.18);
    ctx.strokeStyle = '#a1443f';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(-42, -18, 84, 36);
    ctx.fillStyle = '#a1443f';
    ctx.font = 'bold 15px "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.fillText('已阅留痕', 0, 6);
    ctx.restore();

    ctx.fillStyle = '#8b9a80';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('数据仅保存在你的浏览器本地 · 愿文字予你回响', W / 2, H - 30);
  }

  // ---------- Hub UI Rendering ----------
  let hubEl = null;
  let filterBarEl = null;
  const heatCells = new Map();

  function buildHeatCells() {
    const grid = hubEl?.querySelector('.rp-heat-grid');
    if (!grid) return;
    grid.replaceChildren();
    heatCells.clear();
    const log = currentMode === 'owner' ? buildOwnerSyntheticLog() : getLogMap();
    const today = new Date();
    const todayKey = dateKeyOf(today);
    const totalDays = 15 * 7 + (today.getDay() || 7);
    const start = new Date(today);
    start.setDate(today.getDate() - (totalDays - 1));

    const scroll = grid.parentElement;
    const tip = hubEl.querySelector('.rp-heat-tip');
    tip.hidden = true;
    const hide = () => { tip.hidden = true; };
    scroll.onscroll = hide;
    const days = ['一', '', '三', '', '五', '', '日'];
    days.forEach((day, i) => {
      const label = document.createElement('span');
      label.className = 'rp-heat-day';
      label.textContent = day;
      label.style.gridArea = `${i + 2} / 1`;
      grid.append(label);
    });
    let lastMonth = -1;
    for (let i = 0; i < totalDays; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const dk = dateKeyOf(d);
      const count = Number(log[dk] || 0);
      const level = count === 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : count <= 5 ? 3 : 4;
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'rp-heat-cell' + (dk === todayKey ? ' is-today' : '');
      cell.dataset.date = dk;
      cell.dataset.level = String(level);
      cell.setAttribute('aria-label', `${dk}：${currentMode === "owner" ? "更新" : "推进"} ${count} 次`);
      const col = Math.floor(i / 7) + 2;
      cell.style.gridArea = `${i % 7 + 2} / ${col}`;
      if (i % 7 === 0 && d.getMonth() !== lastMonth && (i || d.getDate() <= 21)) {
        lastMonth = d.getMonth();
        const month = document.createElement('span');
        month.style.gridArea = `1 / ${Math.min(col, 16)} / auto / span 2`;
        month.textContent = `${lastMonth + 1}月`;
        grid.append(month);
      }
      const show = () => {
        tip.textContent = cell.getAttribute('aria-label').replace('：', ' · ');
        tip.hidden = false;
        const rect = cell.getBoundingClientRect();
        const wrap = tip.parentElement.getBoundingClientRect();
        tip.style.left = Math.max(0, Math.min(rect.left - wrap.left - tip.offsetWidth / 2 + 6, wrap.width - tip.offsetWidth)) + 'px';
        tip.style.top = rect.top - wrap.top - tip.offsetHeight - 6 + 'px';
      };
      cell.onmouseenter = cell.onfocus = cell.onclick = show;
      cell.onmouseleave = cell.onblur = hide;
      cell.onkeydown = e => { if (e.key === 'Escape') hide(); };
      grid.append(cell);
      heatCells.set(dk, cell);
    }
    requestAnimationFrame(() => { scroll.scrollLeft = scroll.scrollWidth; });
  }

  function buildOwnerSyntheticLog() {
    const out = {};
    for (const w of worksList()) {
      const m = String(w.updated || '').match(/(\d{4})\D(\d{1,2})\D(\d{1,2})/);
      if (m) {
        const dk = `${m[1]}-${pad2(m[2])}-${pad2(m[3])}`;
        out[dk] = (out[dk] || 0) + 1;
      }
    }
    return out;
  }

  function renderContinueStrip() {
    const wrap = hubEl?.querySelector('.rp-continue');
    if (!wrap) return;
    const wMap = worksById();
    const source = currentMode === 'owner'
      ? worksList().map(w => ({ id: w.id, rec: parseOwnerRecord(w) })).filter(x => x.rec && x.rec.status !== 'done')
      : Object.entries(getProgressMap()).map(([id, rec]) => ({ id, rec })).filter(x => x.rec && x.rec.status !== 'done');

    source.sort((a, b) => (b.rec.updatedAt || 0) - (a.rec.updatedAt || 0));
    const top = source.filter(x => wMap.has(x.id) && x.rec.status !== 'unread').slice(0, 4);

    const list = wrap.querySelector('.rp-continue-list');
    list.replaceChildren();
    wrap.querySelector('.rp-cold-start').hidden = !!top.length;
    for (const { id, rec } of top) {
      const w = wMap.get(id);
      if (!w) continue;
      const item = document.createElement('div');
      item.className = 'rp-continue-item';
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'rp-continue-open';
      const pct = computePercent(rec);
      openBtn.innerHTML = `
        <span class="rp-continue-name"></span>
        <span class="rp-continue-meta"></span>
        <span class="rp-continue-bar${pct === null ? ' is-unknown' : ''}"><span style="width:${pct ?? 100}%"></span></span>`;
      openBtn.querySelector('.rp-continue-name').textContent = cleanTitle(w.name);
      const date = rec.updatedAt && dateKeyOf(new Date(rec.updatedAt));
      const when = !date ? '' : date === dateKeyOf() ? '今日已推' : date.slice(5).replace('-', '/') + (rec.fromOwner ? ' 更新' : ' 阅读');
      openBtn.querySelector('.rp-continue-meta').textContent = [formatProgressText(rec), when].filter(Boolean).join(' · ');
      openBtn.onclick = () => window.dispatchEvent(new CustomEvent('archive:open-book', { detail: { id, trigger: openBtn } }));
      item.append(openBtn);
      if (currentMode === 'visitor') {
        const plus = document.createElement('button');
        plus.type = 'button';
        plus.className = 'rp-continue-plus';
        const step = (UNITS[rec.unit] || UNITS.chapter).step;
        plus.textContent = `+${step}`;
        plus.setAttribute('aria-label', `为 ${cleanTitle(w.name)} 推进 +${step}`);
        plus.onclick = () => quickIncrement(id);
        item.append(plus);
      }
      list.append(item);
    }
  }

  function showBadgeProgress(badge) {
    const stats = computeStats();
    const current = badge.id.startsWith('streak_') ? stats.streak : badge.value(stats);
    const remaining = Math.max(0, badge.goal - current);
    const dialog = hubEl.querySelector('.rp-badge-info');
    dialog.querySelector('strong').textContent = badge.name;
    dialog.querySelector('p').textContent = badge.desc;
    dialog.querySelector('small').textContent = remaining
      ? `还差 ${remaining} ${badge.unit}点亮`
      : '已达成';
    dialog.showModal();
  }

  function renderBadges() {
    const details = hubEl?.querySelector('.rp-badges-details');
    if (!details) return;
    const unlocked = getUnlockedBadges();
    const count = BADGES.filter(b => unlocked[b.id]).length;
    details.querySelector('.rp-badges-summary small').textContent = `已点亮 ${count} / ${BADGES.length} 枚`;

    const tabs = details.querySelector('.rp-badge-tabs');
    tabs.replaceChildren();
    for (const g of BADGE_GROUPS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rp-badge-tab';
      btn.textContent = g;
      btn.setAttribute('aria-pressed', String(activeBadgeTab === g));
      btn.onclick = () => { activeBadgeTab = g; renderBadges(); };
      tabs.append(btn);
    }

    const grid = details.querySelector('.rp-badge-grid');
    grid.replaceChildren();
    for (const b of BADGES) {
      if (activeBadgeTab !== '全部' && b.group !== activeBadgeTab) continue;
      const isOpen = Boolean(unlocked[b.id]);
      const card = document.createElement(isOpen ? 'div' : 'button');
      if (!isOpen) {
        card.type = 'button';
        card.onclick = () => showBadgeProgress(b);
      }
      card.className = 'rp-badge-card' + (isOpen ? ' is-unlocked' : '');
      const dateStr = isOpen ? dateKeyOf(new Date(unlocked[b.id].unlockedAt)) : '';
      card.title = isOpen ? `${b.name} · ${dateStr} 解锁` : `${b.name}：${b.desc}`;
      card.innerHTML = `<img src="${ASSET_BASE + b.img}" alt="${b.name}" loading="lazy"><span class="rp-badge-name"></span><span class="rp-badge-desc"></span>`;
      card.querySelector('.rp-badge-name').textContent = b.name;
      card.querySelector('.rp-badge-desc').textContent = isOpen ? `${dateStr} 点亮` : b.desc;
      grid.append(card);
    }
  }

  function updateHubStatsAndColdStart() {
    if (!hubEl) return;
    const statsEl = hubEl.querySelector('.rp-hub-stats');
    const ownerBanner = hubEl.querySelector('.rp-owner-banner');

    const backupDot = hubEl.querySelector('.rp-backup-dot');

    if (currentMode === 'owner') {
      const ownerTracked = worksList().filter(w => parseOwnerRecord(w)).length;
      const ownerDone = worksList().filter(w => parseOwnerRecord(w)?.status === 'done').length;
      statsEl.innerHTML = `馆主记录：<strong>${ownerTracked}</strong> 部有状态 · <strong>${ownerDone}</strong> 部已读完（只读预览）`;
      ownerBanner.textContent = '馆主记录仅供浏览，热力图按作品更新时间统计。徽章属于你，打卡后自动切回「我的记录」。';

    } else {
      const s = computeStats();
      statsEl.innerHTML = `本月推进 <strong>${s.monthLogs}</strong> 次 · 连续 <strong>${s.streak}</strong> 天 · 已记 <strong>${s.trackedCount}</strong> 部`;
      ownerBanner.textContent = '我的记录保存在本机浏览器，可导出备份。';

    }
    if (backupDot) backupDot.hidden = !needsBackupReminder();

    hubEl.querySelectorAll('.rp-mode-btn').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.mode === currentMode));
    });
  }

  function updateHubIncremental(dateKey) {
    if (!hubEl) return;
    updateHubStatsAndColdStart();
    renderContinueStrip();
    renderBadges();
    if (currentMode === 'visitor' && dateKey && heatCells.has(dateKey)) {
      const log = getLogMap();
      const count = Number(log[dateKey] || 0);
      const level = count === 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : count <= 5 ? 3 : 4;
      const cell = heatCells.get(dateKey);
      cell.dataset.level = String(level);
      cell.setAttribute('aria-label', `${dateKey}：推进 ${count} 次`);

      if (!reducedMotion()) {
        cell.classList.remove('is-pulse');
        void cell.offsetWidth;
        cell.classList.add('is-pulse');
      }
    }
  }

  function updateHubFull() {
    if (!hubEl) return;
    updateHubStatsAndColdStart();
    renderContinueStrip();
    buildHeatCells();
    renderBadges();
  }

  const cardBodies = new Map();
  function syncCardMarks(workId) {
    const progress = getProgressMap();
    const works = worksById();
    for (const [id, body] of cardBodies) {
      if (workId && id !== workId) continue;
      const work = works.get(id);
      if (!body || !work) continue;
      body.querySelector('.rp-card-mark')?.remove();
      const rec = currentMode === 'owner' ? parseOwnerRecord(work) : progress[work.id];
      if (!rec || rec.status === 'unread') continue;
      const mark = document.createElement('span');
      mark.className = 'rp-card-mark';
      mark.textContent = rec.status === 'reading'
        ? `${rec.current || 0}${rec.total && rec.unit !== 'percent' ? '/' + rec.total : (UNITS[rec.unit] || UNITS.chapter).short}`
        : STATUS_MAP[rec.status];
      body.append(mark);
    }
  }

  function mountHub() {
    if (hubEl) return;
    const anchor = document.querySelector('.book-library') || document.getElementById('catalog');
    if (!anchor) return;

    // Progress Filter Bar
    filterBarEl = document.createElement('div');
    filterBarEl.className = 'rp-filter-bar';
    filterBarEl.setAttribute('aria-label', '按阅读进度筛选');
    filterBarEl.innerHTML = `<span class="rp-filter-label">我的进度</span>`;
    const filterDefs = [
      ['all', '全部'],
      ['reading', '在读 / 追平'],
      ['unread', '待读'],
      ['done', '已读完'],
      ['tracked', '我记过的'],
    ];
    for (const [val, label] of filterDefs) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'rp-filter-chip';
      chip.dataset.rpFilter = val;
      chip.textContent = label;
      chip.setAttribute('aria-pressed', String(activeFilter === val));
      chip.onclick = () => {
        activeFilter = val;
        filterBarEl.querySelectorAll('.rp-filter-chip').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.rpFilter === val)));
        window.dispatchEvent(new Event('archive:progress:filter'));
      };
      filterBarEl.append(chip);
    }

    // Main Hub Panel
    hubEl = document.createElement('section');
    hubEl.className = 'rp-hub';
    hubEl.setAttribute('aria-label', '阅读进度与打卡足迹');
    hubEl.innerHTML = `
      <div class="rp-hub-head">
        <div class="rp-hub-title-group">
          <h3 class="rp-hub-title">阅读打卡与徽章</h3>
          <p class="rp-hub-stats"></p>
          <p class="rp-guide">点开任意作品 → 点击“+1 章”打卡 → 自动记录热力图与点亮徽章</p>
        </div>
        <div class="rp-hub-actions">
          <div class="rp-mode-switch" role="group" aria-label="记录视角切换">
            <button type="button" class="rp-mode-btn" data-mode="visitor" aria-pressed="true">我的记录</button>
            <button type="button" class="rp-mode-btn" data-mode="owner" aria-pressed="false">馆主记录</button>
          </div>
          <button type="button" class="rp-tool-btn rp-tool-btn--primary" data-rp-receipt>生成小票</button>
          <button type="button" class="rp-tool-btn" data-rp-sound aria-pressed="true" title="点击静音阅读反馈音效">音效开</button>
          <button type="button" class="rp-tool-btn" data-rp-export>导出备份<span class="rp-backup-dot" hidden title="建议定期导出本地备份"></span></button>
          <button type="button" class="rp-tool-btn" data-rp-import>导入</button>
        </div>
      </div>
      <p class="rp-owner-banner" aria-live="polite"></p>
      <div class="rp-dashboard">
      <div class="rp-heat-wrap">
        <p class="rp-subhead">近 16 周</p>
        <span class="rp-heat-tip" role="tooltip" hidden></span>
        <div class="rp-heat-scroll"><div class="rp-heat-grid" role="group" aria-label="近16周阅读打卡热力图"></div></div>
        <div class="rp-heat-foot">
          <span>每格一天</span>
          <span class="rp-heat-legend">少
            <i style="background:var(--rp-heat-0)"></i>
            <i style="background:var(--rp-heat-1)"></i>
            <i style="background:var(--rp-heat-2)"></i>
            <i style="background:var(--rp-heat-3)"></i>
            <i style="background:var(--rp-heat-4)"></i>多
          </span>
        </div>
      </div>
      <div class="rp-continue">
        <p class="rp-subhead">继续阅读</p>
        <div class="rp-continue-list"></div>
        <div class="rp-cold-start">
          <img src="${ASSET_BASE}deco_01.png" alt="" aria-hidden="true">
          <p><strong>这里会显示最近在读的作品。</strong><br>打开作品并推进一次，就能从这里接着读。</p>
        </div>
      </div>
      </div>
      <dialog class="rp-badge-info" aria-labelledby="rp-badge-title">
        <strong id="rp-badge-title"></strong><p></p><small></small>
        <form method="dialog"><button class="rp-tool-btn rp-tool-btn--primary">知道了</button></form>
      </dialog>
      <details class="rp-badges-details">
        <summary class="rp-badges-summary"><span>阅读成就徽章册</span><small></small></summary>
        <div class="rp-badge-tabs"></div>
        <div class="rp-badge-grid"></div>
      </details>`;

    anchor.before(hubEl, filterBarEl);
    document.querySelectorAll('#catalog .card-link').forEach(link => {
      const id = link.getAttribute('href')?.match(/(work-\d+)\.html/)?.[1];
      if (id) cardBodies.set(id, link.querySelector('.card-body'));
    });
    syncCardMarks();
    window.addEventListener('archive:progress:changed', event => syncCardMarks(event.detail.workId));

    hubEl.querySelectorAll('.rp-mode-btn').forEach(btn => {
      btn.onclick = () => {
        const nextMode = btn.dataset.mode === 'owner' ? 'owner' : 'visitor';
        if (nextMode !== currentMode) playSound('undo');
        currentMode = nextMode;
        const m = getMeta();
        m.mode = currentMode;
        saveMeta(m);
        updateHubFull();
        window.dispatchEvent(new CustomEvent('archive:progress:changed', { detail: { workId: null, mode: currentMode } }));
      };
    });
    hubEl.querySelector('[data-rp-receipt]').onclick = openReceipt;
    const soundBtn = hubEl.querySelector('[data-rp-sound]');
    if (soundBtn) {
      soundBtn.setAttribute('aria-pressed', String(isSoundEnabled()));
      soundBtn.textContent = isSoundEnabled() ? '音效开' : '已静音';
      soundBtn.title = isSoundEnabled() ? '点击静音阅读反馈音效' : '点击开启阅读反馈音效';
      soundBtn.onclick = () => {
        const next = !isSoundEnabled();
        setSoundEnabled(next);
        if (next) playSound('tick');
      };
    }
    hubEl.querySelector('[data-rp-export]').onclick = exportBackup;
    hubEl.querySelector('[data-rp-import]').onclick = triggerImport;

    updateHubFull();
  }

  // ---------- Bookshelf Spine Decorator ----------
  function decorateSpine(button, workId) {
    if (!button) return;
    const spine = button.querySelector('.shelf-spine');
    if (!spine) return;
    const rec = getRecord(workId, currentMode);
    let bar = spine.querySelector('.rp-spine-progress');
    let stageEl = spine.querySelector('.rp-spine-stage');

    const pct = computePercent(rec);
    const stage = stageInfo(rec);

    if (pct !== null && (pct > 0 || rec?.status === 'done' || rec?.status === 'caught')) {
      if (!bar) {
        bar = document.createElement('span');
        bar.className = 'rp-spine-progress';
        bar.setAttribute('aria-hidden', 'true');
        bar.innerHTML = '<span></span>';
        spine.append(bar);
      }
      bar.classList.toggle('is-done', rec?.status === 'done');
      bar.firstElementChild.style.width = `${Math.max(4, pct)}%`;
    } else if (bar) {
      bar.remove();
    }

    if (stage.short) {
      if (!stageEl) {
        stageEl = document.createElement('span');
        stageEl.className = 'rp-spine-stage';
        stageEl.setAttribute('aria-hidden', 'true');
        spine.append(stageEl);
      }
      stageEl.textContent = stage.short;
      stageEl.title = stage.label;
      stageEl.className = `rp-spine-stage ${stage.cls}`.trim();
    } else if (stageEl) {
      stageEl.remove();
    }
  }

  // ---------- Detail Dialog Widget ----------
  function renderDialogWidget(container, work) {
    if (!container || !work) return;
    let box = container.querySelector('.rp-dialog-box');
    if (!box) {
      box = document.createElement('div');
      box.className = 'rp-dialog-box';
      container.append(box);
    }

    const rec = getRecord(work.id, currentMode);
    const pct = computePercent(rec) ?? 0;
    const stage = stageInfo(rec);
    const unitKey = rec?.unit || 'chapter';
    const unit = UNITS[unitKey] || UNITS.chapter;
    const isSlam = lastSlamWorkId === work.id;
    if (isSlam) lastSlamWorkId = null;

    box.replaceChildren();
    const head = document.createElement('div');
    head.className = 'rp-dlg-head';
    head.innerHTML = `<span class="rp-dlg-label">${currentMode === 'owner' ? '馆主阅读进度（点击操作将转为我的记录）' : '我的阅读进度'}</span>`;
    if (stage.label) {
      const pill = document.createElement('span');
      pill.className = `rp-stage-pill ${stage.cls}`.trim();
      pill.textContent = stage.label;
      head.append(pill);
    }
    box.append(head);

    const bar = document.createElement('div');
    bar.className = 'rp-dlg-bar';
    bar.innerHTML = `<span style="width:${pct}%"></span>`;
    box.append(bar);

    const summary = document.createElement('p');
    summary.className = 'rp-dlg-summary';
    summary.textContent = formatProgressText(rec);
    box.append(summary);

    const controls = document.createElement('div');
    controls.className = 'rp-dlg-controls';
    const plusBtn = document.createElement('button');
    plusBtn.type = 'button';
    plusBtn.className = 'rp-dlg-btn rp-dlg-btn--plus';
    const stepUnit = currentMode === 'owner' ? UNITS[getRecord(work.id, 'visitor')?.unit] || UNITS.chapter : unit;
    plusBtn.textContent = `+${stepUnit.step} ${stepUnit.short} 推进`;
    plusBtn.onclick = () => {
      quickIncrement(work.id);
      renderDialogWidget(container, work);
    };
    const caughtBtn = document.createElement('button');
    caughtBtn.type = 'button';
    caughtBtn.className = 'rp-dlg-btn';
    caughtBtn.textContent = '追平';
    caughtBtn.onclick = () => {
      setStatus(work.id, 'caught');
      renderDialogWidget(container, work);
    };
    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'rp-dlg-btn rp-dlg-btn--done';
    doneBtn.textContent = '标记读完';
    doneBtn.onclick = () => {
      setStatus(work.id, 'done');
      renderDialogWidget(container, work);
    };
    controls.append(plusBtn, caughtBtn, doneBtn);
    box.append(controls);

    // Collapsible manual editor
    const edit = document.createElement('details');
    edit.className = 'rp-dlg-edit';
    edit.innerHTML = `
      <summary>手动调整单位 / 章节 / 状态</summary>
      <form class="rp-dlg-form">
        <label>单位
          <select name="unit">
            <option value="chapter">章</option>
            <option value="percent">百分比 (%)</option>
            <option value="hour">小时</option>
            <option value="route">分线/结局</option>
          </select>
        </label>
        <label>当前进度
          <input name="current" type="number" step="0.5" min="0" value="${rec?.current ?? 0}">
        </label>
        <label>总计（可选）
          <input name="total" type="number" step="0.5" min="0" value="${rec?.total ?? (work.totalChapters || 0)}">
        </label>
        <label>状态
          <select name="status">
            <option value="unread">待读</option>
            <option value="reading">在读</option>
            <option value="caught">追平</option>
            <option value="done">读完</option>
          </select>
        </label>
        <div class="rp-dlg-form-actions">
          <button type="submit" class="rp-tool-btn rp-tool-btn--primary">保存进度</button>
        </div>
      </form>`;
    const form = edit.querySelector('form');
    form.unit.value = unitKey;
    form.status.value = rec?.status || 'reading';
    form.onsubmit = e => {
      e.preventDefault();
      saveManual(work.id, {
        unit: form.unit.value,
        current: form.current.value,
        total: form.total.value,
        status: form.status.value,
      });
      renderDialogWidget(container, work);
    };
    box.append(edit);

    // Vintage red-ink stamp when completed or caught up
    if (rec && (rec.status === 'done' || rec.status === 'caught')) {
      const stamp = document.createElement('span');
      stamp.className = 'rp-stamp' + (isSlam && !reducedMotion() ? ' is-slam' : '');
      stamp.textContent = rec.status === 'done' ? (rec.unit === 'route' ? '通关' : '已阅') : '追平';
      stamp.setAttribute('aria-hidden', 'true');
      box.append(stamp);
    }
  }

  // ---------- Public API ----------
  window.ArchiveReadingProgress = {
    getMode: () => currentMode,
    getRecord,
    computePercent,
    stageInfo,
    quickIncrement,
    setStatus,
    saveManual,
    matchesFilter,
    decorateSpine,
    renderDialogWidget,
    openReceipt,
    exportBackup,
    mountHub,
    playSound,
    setSoundEnabled,
    isSoundEnabled,
    getBadges: () => BADGES,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountHub);
  } else {
    mountHub();
  }
})();
