(function (global) {
  'use strict';

  const STORAGE_KEY = 'synonym_spire_srs_v1';
  const SCHEMA_VERSION = 1;

  // High-frequency IELTS Listening & Spelling trap keywords (prioritized for shorter initial intervals)
  const HIGH_FREQ_ERROR_TYPES = new Set([
    'missed_audio', 'spelling_err', 'spell_plural', 'speed_blur', 'miss_turn', 'vocab_unknown'
  ]);

  let storageErrorHandler = null;
  let lastWarnAt = 0;

  function setStorageErrorHandler(fn) {
    storageErrorHandler = typeof fn === 'function' ? fn : null;
  }

  function notifyStorageError(msg) {
    const now = Date.now();
    if (storageErrorHandler && (now - lastWarnAt > 6000)) {
      lastWarnAt = now;
      try { storageErrorHandler(msg); } catch (e) {}
    }
  }

  function formatDateKey(dateObj) {
    const d = dateObj instanceof Date ? dateObj : new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function parseDateKey(str) {
    if (typeof str !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
    const p = str.split('-').map(Number);
    const dt = new Date(p[0], p[1] - 1, p[2], 12, 0, 0, 0);
    return isNaN(dt.getTime()) ? null : dt;
  }

  function addDays(dateStr, days) {
    const dt = parseDateKey(dateStr) || new Date();
    const next = new Date(dt.getTime());
    next.setDate(next.getDate() + Math.round(Number(days) || 0));
    return formatDateKey(next);
  }

  function diffDays(olderKey, newerKey) {
    const a = parseDateKey(olderKey);
    const b = parseDateKey(newerKey);
    if (!a || !b) return 0;
    return Math.round((b.getTime() - a.getTime()) / 86400000);
  }

  function clamp(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function defaultStore() {
    return {
      version: SCHEMA_VERSION,
      cards: {} // { [cardId]: { id, kind, mode, itemId, parentId, subIndex, word, label, ease, intervalDays, reps, lapses, dueDate, lastReviewDate, errorType, trapBoost, lastQuality } }
    };
  }

  function sanitizeCard(raw, fallbackId, todayStr) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const id = (typeof raw.id === 'string' && raw.id.trim()) ? raw.id.trim().slice(0, 96) : String(fallbackId || '').slice(0, 96);
    if (!id) return null;
    const kind = raw.kind === 'vocab' ? 'vocab' : 'mistake';
    const dueDate = parseDateKey(raw.dueDate) ? raw.dueDate : todayStr;
    const lastReviewDate = parseDateKey(raw.lastReviewDate) ? raw.lastReviewDate : '';
    return {
      id: id,
      kind: kind,
      mode: typeof raw.mode === 'string' ? raw.mode.slice(0, 32) : (kind === 'vocab' ? 'vocab' : 'reading_tfng'),
      itemId: typeof raw.itemId === 'string' ? raw.itemId.slice(0, 64) : '',
      parentId: typeof raw.parentId === 'string' ? raw.parentId.slice(0, 64) : '',
      subIndex: Math.round(clamp(raw.subIndex, 0, 99, 0)),
      word: typeof raw.word === 'string' ? raw.word.slice(0, 48) : '',
      label: typeof raw.label === 'string' ? raw.label.slice(0, 80) : '',
      ease: Number(clamp(raw.ease, 1.3, 2.8, 2.5).toFixed(2)),
      intervalDays: Math.round(clamp(raw.intervalDays, 0, 180, 1)),
      reps: Math.round(clamp(raw.reps, 0, 999, 0)),
      lapses: Math.round(clamp(raw.lapses, 0, 999, 0)),
      dueDate: dueDate,
      lastReviewDate: lastReviewDate,
      errorType: typeof raw.errorType === 'string' ? raw.errorType.slice(0, 32) : '',
      trapBoost: Boolean(raw.trapBoost),
      lastQuality: Math.round(clamp(raw.lastQuality, 0, 5, 0))
    };
  }

  function sanitizeStore(parsed, todayOverride) {
    const base = defaultStore();
    const todayStr = parseDateKey(todayOverride) ? todayOverride : formatDateKey(new Date());
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return base;
    if (parsed.cards && typeof parsed.cards === 'object' && !Array.isArray(parsed.cards)) {
      const keys = Object.keys(parsed.cards).slice(0, 1200);
      keys.forEach(function (k) {
        const clean = sanitizeCard(parsed.cards[k], k, todayStr);
        if (clean) base.cards[clean.id] = clean;
      });
    }
    return base;
  }

  function loadStore(todayOverride) {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultStore();
      return sanitizeStore(JSON.parse(raw), todayOverride);
    } catch (e) {
      return defaultStore();
    }
  }

  function saveStore(st) {
    try {
      st.version = SCHEMA_VERSION;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(st));
      return { ok: true };
    } catch (e) {
      // Compact oldest well-mastered cards (>30d interval) on quota pressure and retry once
      try {
        const compact = { version: SCHEMA_VERSION, cards: {} };
        const entries = Object.keys(st.cards || {}).map(function (k) { return st.cards[k]; });
        entries.sort(function (a, b) {
          if (a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1;
          return (b.lapses || 0) - (a.lapses || 0);
        });
        entries.slice(0, 500).forEach(function (c) { compact.cards[c.id] = c; });
        localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
        notifyStorageError('间隔重复卡片存储接近上限，已自动精简远期已掌握卡片。');
        return { ok: true, compacted: true };
      } catch (e2) {
        notifyStorageError('间隔重复计划写入本地存储失败，请检查浏览器存储空间。');
        return { ok: false, error: (e2 && e2.message) || 'srs_save_failed' };
      }
    }
  }

  function isTrapProne(info) {
    if (!info) return false;
    if (info.trapBoost) return true;
    if (info.kind === 'vocab' || info.mode === 'listening_dictation') return true;
    if (info.errorType && HIGH_FREQ_ERROR_TYPES.has(info.errorType)) return true;
    if (info.word && (/([a-z])\1/i.test(info.word) || /s$/i.test(info.word))) return true;
    return false;
  }

  /* ==================== Modified SM-2 Scheduler ==================== */
  // Quality scale:
  //   1 = wrong / lapse (resets reps to 0, re-queues next day with lower ease)
  //   3 = correct with hint / slow / overtime / retry (gentle growth)
  //   4 = clean correct (standard SM-2 expansion)
  //   5 = fast & clean correct (accelerated expansion for mastered items)
  function computeNextSm2(card, quality, todayStr) {
    const q = Math.round(clamp(quality, 0, 5, 3));
    const trap = isTrapProne(card);
    let ease = Number(card.ease) || (trap ? 2.2 : 2.5);
    let reps = Math.round(Number(card.reps) || 0);
    let lapses = Math.round(Number(card.lapses) || 0);
    let interval = Math.round(Number(card.intervalDays) || 0);

    if (q < 3) {
      reps = 0;
      lapses += 1;
      interval = 1; // Re-appear tomorrow (and prioritized immediately in same-day review if needed)
      ease = Math.max(1.3, ease - 0.22);
    } else {
      reps += 1;
      if (reps === 1) {
        interval = 1;
      } else if (reps === 2) {
        interval = trap ? 3 : 4;
      } else {
        const paceMult = q === 3 ? 0.8 : (q === 5 ? 1.15 : 1.0);
        const trapMult = (trap && reps <= 3) ? 0.72 : 1.0;
        interval = Math.max(interval + 1, Math.round(interval * ease * paceMult * trapMult));
      }
      // Classic SM-2 ease update formula
      ease = ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
      ease = clamp(ease, 1.3, 2.8, 2.5);
    }

    interval = Math.round(clamp(interval, 1, 120, 1));
    return {
      ease: Number(ease.toFixed(2)),
      reps: reps,
      lapses: lapses,
      intervalDays: interval,
      dueDate: addDays(todayStr, interval),
      lastReviewDate: todayStr,
      lastQuality: q,
      trapBoost: trap
    };
  }

  function recordReview(cardId, info) {
    const opts = info || {};
    const id = String(cardId || '').trim();
    if (!id) return null;
    const todayStr = parseDateKey(opts.date) ? opts.date : formatDateKey(new Date());
    const st = loadStore(todayStr);

    const kind = opts.kind === 'vocab' ? 'vocab' : 'mistake';
    const existing = st.cards[id];
    const baseCard = existing || {
      id: id,
      kind: kind,
      mode: opts.mode || (kind === 'vocab' ? 'vocab' : 'reading_tfng'),
      itemId: opts.itemId || '',
      parentId: opts.parentId || (opts.itemId ? String(opts.itemId).split('#')[0] : ''),
      subIndex: Math.round(clamp(opts.subIndex, 0, 99, 0)),
      word: opts.word || '',
      label: opts.label || opts.word || id,
      ease: isTrapProne(opts) ? 2.2 : 2.5,
      intervalDays: 0,
      reps: 0,
      lapses: 0,
      dueDate: todayStr,
      lastReviewDate: '',
      errorType: opts.errorType || '',
      trapBoost: isTrapProne(opts),
      lastQuality: 0
    };

    if (opts.mode) baseCard.mode = opts.mode;
    if (opts.itemId) baseCard.itemId = opts.itemId;
    if (opts.parentId) baseCard.parentId = opts.parentId;
    if (typeof opts.subIndex === 'number') baseCard.subIndex = opts.subIndex;
    if (opts.word) baseCard.word = opts.word;
    if (opts.label) baseCard.label = opts.label;
    if (opts.errorType) {
      baseCard.errorType = opts.errorType;
      if (HIGH_FREQ_ERROR_TYPES.has(opts.errorType)) baseCard.trapBoost = true;
    }

    let quality = opts.quality;
    if (typeof quality !== 'number') {
      if (!opts.correct) quality = 1;
      else if (opts.usedHint || opts.overtime || opts.hadRetries) quality = 3;
      else if (opts.fastClean) quality = 5;
      else quality = 4;
    }

    const next = computeNextSm2(baseCard, quality, todayStr);
    const updated = Object.assign({}, baseCard, next);
    st.cards[id] = updated;
    const saveRes = saveStore(st);
    return {
      ok: saveRes.ok,
      card: updated,
      nextIntervalDays: updated.intervalDays,
      dueDate: updated.dueDate
    };
  }

  function updateCardErrorType(cardId, errorType, todayOverride) {
    const id = String(cardId || '').trim();
    if (!id || !errorType) return null;
    const todayStr = parseDateKey(todayOverride) ? todayOverride : formatDateKey(new Date());
    const st = loadStore(todayStr);
    const card = st.cards[id];
    if (!card) return null;
    card.errorType = String(errorType).slice(0, 32);
    if (HIGH_FREQ_ERROR_TYPES.has(card.errorType)) {
      card.trapBoost = true;
      card.ease = Number(Math.max(1.3, Math.min(card.ease, 2.2)).toFixed(2));
    }
    saveStore(st);
    return card;
  }

  // Seamlessly migrate legacy nemesisPool + vocab wrongMap into SM-2 cards without breaking old saves
  function syncFromLegacyBanks(todayOverride) {
    const todayStr = parseDateKey(todayOverride) ? todayOverride : formatDateKey(new Date());
    const st = loadStore(todayStr);
    let mutated = false;

    try {
      if (global.SpireEngine && global.SpireEngine.loadMeta) {
        const meta = global.SpireEngine.loadMeta();
        (meta.nemesisPool || []).forEach(function (m) {
          if (!m || !m.key) return;
          if (!st.cards[m.key]) {
            const trap = m.mode === 'listening_dictation' || /拼写|单复数|数字|连读/.test(m.trap || '');
            st.cards[m.key] = {
              id: m.key,
              kind: 'mistake',
              mode: m.mode,
              itemId: m.itemId,
              parentId: m.parentId || String(m.itemId || '').split('#')[0],
              subIndex: Number(m.subIndex) || 0,
              word: '',
              label: m.label || m.trap || m.itemId,
              ease: trap ? 2.2 : 2.5,
              intervalDays: 1,
              reps: Math.max(0, 3 - (Number(m.hitsRemaining) || 3)),
              lapses: 1,
              dueDate: todayStr,
              lastReviewDate: m.lastMissedAt || '',
              errorType: trap ? 'spelling_err' : '',
              trapBoost: trap,
              lastQuality: 1
            };
            mutated = true;
          }
        });
      }
    } catch (e) {}

    try {
      const rawV = localStorage.getItem('synonym_spire_vocab_v1');
      if (rawV) {
        const vp = JSON.parse(rawV);
        if (vp && vp.wrongMap && typeof vp.wrongMap === 'object') {
          Object.keys(vp.wrongMap).forEach(function (wKey) {
            const rec = vp.wrongMap[wKey];
            if (!rec || !rec.needReview) return;
            const cid = 'vocab:' + wKey;
            if (!st.cards[cid]) {
              st.cards[cid] = {
                id: cid,
                kind: 'vocab',
                mode: 'vocab',
                itemId: wKey,
                parentId: wKey,
                subIndex: 0,
                word: wKey,
                label: wKey,
                ease: 2.15,
                intervalDays: 1,
                reps: 0,
                lapses: Math.max(1, Number(rec.count) || 1),
                dueDate: todayStr,
                lastReviewDate: rec.lastAt || '',
                errorType: 'spelling_err',
                trapBoost: true,
                lastQuality: 1
              };
              mutated = true;
            }
          });
        }
      }
    } catch (e) {}

    if (mutated) saveStore(st);
    return st;
  }

  function scoreUrgency(card, todayStr) {
    const overdue = Math.max(0, diffDays(card.dueDate, todayStr));
    const trapWeight = card.trapBoost ? 24 : 0;
    const lapseWeight = Math.min(40, (card.lapses || 0) * 10);
    const easePenalty = Math.round((2.6 - (card.ease || 2.5)) * 18);
    return trapWeight + lapseWeight + overdue * 8 + easePenalty;
  }

  function getDueQueue(todayOverride, options) {
    const opts = options || {};
    const todayStr = parseDateKey(todayOverride) ? todayOverride : formatDateKey(new Date());
    const st = opts.skipSync ? loadStore(todayStr) : syncFromLegacyBanks(todayStr);
    const exclude = new Set(Array.isArray(opts.excludeIds) ? opts.excludeIds : []);
    const list = [];

    Object.keys(st.cards).forEach(function (k) {
      const c = st.cards[k];
      if (!c || exclude.has(c.id)) return;
      if (opts.kind && c.kind !== opts.kind) return;
      if (opts.mode && c.mode !== opts.mode) return;
      if (c.dueDate <= todayStr) {
        list.push(c);
      }
    });

    list.sort(function (a, b) {
      const diff = scoreUrgency(b, todayStr) - scoreUrgency(a, todayStr);
      if (diff !== 0) return diff;
      return a.dueDate < b.dueDate ? -1 : (a.dueDate > b.dueDate ? 1 : 0);
    });
    return list;
  }

  function getCard(cardId, todayOverride) {
    const st = loadStore(todayOverride);
    return st.cards[String(cardId || '')] || null;
  }

  function getSummary(todayOverride) {
    const todayStr = parseDateKey(todayOverride) ? todayOverride : formatDateKey(new Date());
    const st = syncFromLegacyBanks(todayStr);
    const all = Object.keys(st.cards).map(function (k) { return st.cards[k]; });
    let dueMistakes = 0;
    let dueVocab = 0;
    let trapDue = 0;
    let mastered = 0;
    all.forEach(function (c) {
      if (c.dueDate <= todayStr) {
        if (c.kind === 'vocab') dueVocab++;
        else dueMistakes++;
        if (c.trapBoost) trapDue++;
      }
      if ((c.reps || 0) >= 3 && (c.intervalDays || 0) >= 7) mastered++;
    });
    return {
      totalCards: all.length,
      dueTotal: dueMistakes + dueVocab,
      dueMistakes: dueMistakes,
      dueVocab: dueVocab,
      trapDue: trapDue,
      masteredCount: mastered
    };
  }

  global.SpireSRS = {
    STORAGE_KEY: STORAGE_KEY,
    SCHEMA_VERSION: SCHEMA_VERSION,
    setStorageErrorHandler: setStorageErrorHandler,
    formatDateKey: formatDateKey,
    addDays: addDays,
    diffDays: diffDays,
    loadStore: loadStore,
    saveStore: saveStore,
    computeNextSm2: computeNextSm2,
    recordReview: recordReview,
    updateCardErrorType: updateCardErrorType,
    syncFromLegacyBanks: syncFromLegacyBanks,
    getDueQueue: getDueQueue,
    getCard: getCard,
    getSummary: getSummary
  };
})(window);
