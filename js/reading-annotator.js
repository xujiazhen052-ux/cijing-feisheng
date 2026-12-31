(function (global) {
  'use strict';

  const STORAGE_KEY = 'synonym_spire_reading_ann_v1';
  const SCHEMA_VERSION = 1;
  const MAX_SCOPES = 40;
  const MAX_EXAM_SCOPES = 20;
  const MAX_ANNS_PER_SCOPE = 60;
  const MAX_NOTE_LEN = 600;
  const VALID_COLORS = ['yellow', 'mint', 'sky'];
  const NOTE_SAVE_DEBOUNCE_MS = 250;

  let storageErrorHandler = null;
  let lastWarnAt = 0;
  let globalListenersBound = false;

  // Floating overlay DOM refs (single shared instance per page, created lazily)
  let menuEl = null;
  let notePopoverEl = null;
  let activeSelection = null; // { scopeKey, blockId, start, end, quote, parts, overlapIds, blockEl, scopeEl, rect, clamped }
  let activeNoteCtx = null;   // { scopeKey, annId, extraBrandNewIds, scopeEl, isBrandNew, hadInitialNote }
  let dragState = null;

  // Race & debounce guards
  let selEndTimer = null;
  let menuOpenedByMarkClick = false;
  let noteSaveTimer = null;
  let noteDirtyText = null;
  let noteComposing = false;

  function setStorageErrorHandler(fn) {
    storageErrorHandler = typeof fn === 'function' ? fn : null;
  }

  function notifyUser(msg, forceImmediate) {
    const now = Date.now();
    if (!forceImmediate && now - lastWarnAt <= 2500) return;
    lastWarnAt = now;
    if (storageErrorHandler) {
      try { storageErrorHandler(msg); } catch (e) {}
    } else if (global.SpireUI && typeof global.SpireUI.showToast === 'function') {
      try { global.SpireUI.showToast(msg); } catch (e) {}
    }
  }

  function uid() {
    return 'ann_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function isExamScope(scopeKey) {
    return typeof scopeKey === 'string' && scopeKey.indexOf('exam:') === 0;
  }

  function formatScopeName(scopeKey) {
    const k = String(scopeKey || '');
    if (k.indexOf('tfng:') === 0) return 'T/F/NG ' + k.slice(5);
    if (k.indexOf('summary:') === 0) return '摘要 ' + k.slice(8);
    if (k.indexOf('heading:') === 0) return '段落主旨 ' + k.slice(8);
    if (k.indexOf('exam:') === 0) return '模考临时卷';
    return k.slice(0, 28);
  }

  function confirmAction(msg) {
    if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
      return Boolean(window.confirm(msg));
    }
    return true;
  }

  /* ==================== Versioned Local Store (v1, Separated Exam & Long-Term Budgets) ==================== */
  function defaultStore() {
    return { version: SCHEMA_VERSION, scopes: {}, order: [] };
  }

  function sanitizeAnnotation(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const blockId = typeof raw.blockId === 'string' ? raw.blockId.replace(/[<>]/g, '').trim().slice(0, 48) : '';
    const start = Math.round(Number(raw.start));
    const end = Math.round(Number(raw.end));
    if (!blockId || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || end > 20000) return null;
    const color = VALID_COLORS.includes(raw.color) ? raw.color : 'yellow';
    const note = typeof raw.note === 'string' ? raw.note.slice(0, MAX_NOTE_LEN) : '';
    return {
      id: (typeof raw.id === 'string' && raw.id.trim()) ? raw.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) : uid(),
      blockId: blockId,
      start: start,
      end: end,
      color: color,
      quote: typeof raw.quote === 'string' ? raw.quote.slice(0, 180) : '',
      note: note,
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt.slice(0, 40) : ''
    };
  }

  function enforceScopeBudgets(st) {
    const longKeys = [];
    const examKeys = [];
    (st.order || []).forEach(function (k) {
      if (!st.scopes[k] || !st.scopes[k].length) return;
      if (isExamScope(k)) examKeys.push(k);
      else longKeys.push(k);
    });
    const evicted = [];
    while (longKeys.length > MAX_SCOPES) {
      const drop = longKeys.shift();
      delete st.scopes[drop];
      evicted.push(drop);
    }
    while (examKeys.length > MAX_EXAM_SCOPES) {
      const dropEx = examKeys.shift();
      delete st.scopes[dropEx];
    }
    const keepSet = new Set(longKeys.concat(examKeys));
    Object.keys(st.scopes).forEach(function (k) {
      if (!keepSet.has(k)) delete st.scopes[k];
    });
    st.order = (st.order || []).filter(function (k) { return keepSet.has(k); });
    return evicted;
  }

  function sanitizeStore(parsed) {
    const base = defaultStore();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return base;
    const rawScopes = (parsed.scopes && typeof parsed.scopes === 'object' && !Array.isArray(parsed.scopes)) ? parsed.scopes : {};
    const rawOrder = Array.isArray(parsed.order) ? parsed.order : Object.keys(rawScopes);
    const seen = new Set();
    const order = [];
    rawOrder.concat(Object.keys(rawScopes)).forEach(function (k) {
      if (typeof k !== 'string' || !k.trim() || seen.has(k)) return;
      const list = rawScopes[k];
      if (!Array.isArray(list)) return;
      const cleanList = list.map(sanitizeAnnotation).filter(Boolean).slice(0, MAX_ANNS_PER_SCOPE);
      if (!cleanList.length) return;
      const cleanKey = k.slice(0, 120);
      seen.add(k);
      order.push(cleanKey);
      base.scopes[cleanKey] = cleanList;
    });
    base.order = order;
    enforceScopeBudgets(base);
    return base;
  }

  function backupCorrupt(rawStr) {
    if (global.SpireEngine && typeof global.SpireEngine.backupCorruptStorage === 'function') {
      global.SpireEngine.backupCorruptStorage(STORAGE_KEY, rawStr);
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY + '_corrupt_backup', JSON.stringify({ backedUpAt: new Date().toISOString(), raw: String(rawStr || '').slice(0, 100000) }));
    } catch (e) {}
  }

  function loadStore() {
    let raw = null;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultStore();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        backupCorrupt(raw);
        return defaultStore();
      }
      return sanitizeStore(parsed);
    } catch (e) {
      if (raw) backupCorrupt(raw);
      return defaultStore();
    }
  }

  function saveStore(st, protectedScopeKey) {
    try {
      st.version = SCHEMA_VERSION;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(st));
      return { ok: true, evictedScopes: [] };
    } catch (e) {
      // Quota pressure recovery: 1) evict ephemeral exam scopes first; 2) evict oldest non-protected long-term scopes with explicit notice
      const compact = sanitizeStore(st);
      const evictedExam = [];
      const evictedLong = [];

      // Step 1: Drop non-protected exam scopes first so long-term study notes stay safe
      const examDrop = compact.order.filter(function (k) { return isExamScope(k) && k !== protectedScopeKey; });
      if (examDrop.length) {
        examDrop.forEach(function (k) {
          delete compact.scopes[k];
          evictedExam.push(k);
        });
        compact.order = compact.order.filter(function (k) { return Boolean(compact.scopes[k]); });
        try {
          compact.version = SCHEMA_VERSION;
          localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
          notifyUser('存储空间紧张，已优先清理较早模考临时划线以保留你的长期笔记。', true);
          return { ok: true, compacted: true, evictedScopes: evictedExam };
        } catch (eExam) {}
      }

      // Step 2: Incrementally evict oldest non-protected long-term scopes until write succeeds
      const candidates = compact.order.filter(function (k) { return k !== protectedScopeKey; });
      for (let i = 0; i < candidates.length; i++) {
        const dropKey = candidates[i];
        delete compact.scopes[dropKey];
        compact.order = compact.order.filter(function (k) { return k !== dropKey; });
        if (isExamScope(dropKey)) evictedExam.push(dropKey);
        else evictedLong.push(dropKey);
        try {
          compact.version = SCHEMA_VERSION;
          localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
          if (evictedLong.length) {
            const names = evictedLong.slice(0, 3).map(formatScopeName).join('、') + (evictedLong.length > 3 ? (' 等 ' + evictedLong.length + ' 篇') : '');
            notifyUser('本地存储空间已满，已自动淘汰较早篇目「' + names + '」的划线与笔记以保住当前记录。', true);
          }
          return { ok: true, compacted: true, evictedScopes: evictedLong.concat(evictedExam) };
        } catch (eStep) {}
      }

      const errMsg = '本地存储空间已满，阅读划线/笔记保存失败，请清理部分旧笔记或浏览器空间后重试。';
      notifyUser(errMsg, true);
      return { ok: false, quotaExceeded: true, evictedScopes: [], error: errMsg };
    }
  }

  function touchScope(st, scopeKey) {
    st.order = (st.order || []).filter(function (k) { return k !== scopeKey; });
    if (st.scopes[scopeKey] && st.scopes[scopeKey].length) {
      st.order.push(scopeKey);
      const evictedLong = enforceScopeBudgets(st);
      if (evictedLong.length) {
        const names = evictedLong.map(formatScopeName).join('、');
        notifyUser('已达长期保存篇目上限（' + MAX_SCOPES + ' 篇），已自动移出最早篇目「' + names + '」。', true);
      }
    } else {
      delete st.scopes[scopeKey];
    }
  }

  /* ==================== Pure Data Operations ==================== */
  function getAnnotations(scopeKey) {
    if (!scopeKey) return [];
    const st = loadStore();
    return (st.scopes[scopeKey] || []).slice();
  }

  function mergePureHighlightIntoList(list, clean) {
    const merged = [];
    let cur = clean;
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (item.blockId === cur.blockId && !item.note && item.color === cur.color && !(item.end < cur.start || item.start > cur.end)) {
        cur = Object.assign({}, cur, {
          start: Math.min(cur.start, item.start),
          end: Math.max(cur.end, item.end),
          quote: cur.quote.length >= item.quote.length ? cur.quote : item.quote
        });
      } else {
        merged.push(item);
      }
    }
    merged.push(cur);
    return { list: merged, annotation: cur };
  }

  function addAnnotationsBatch(scopeKey, entries, opts) {
    if (!scopeKey || !Array.isArray(entries) || !entries.length) {
      return { ok: false, error: '选区无效' };
    }
    const skipMerge = Boolean(opts && opts.skipMerge);
    const cleaned = entries.map(function (entry) {
      return sanitizeAnnotation(Object.assign({ id: uid(), updatedAt: new Date().toISOString() }, entry));
    }).filter(Boolean);
    if (!cleaned.length) return { ok: false, error: '选区无效' };

    const st = loadStore();
    let list = (st.scopes[scopeKey] || []).slice();
    const added = [];

    for (let i = 0; i < cleaned.length; i++) {
      const c = cleaned[i];
      if (!c.note && !skipMerge) {
        const m = mergePureHighlightIntoList(list, c);
        list = m.list;
        added.push(m.annotation);
      } else {
        list = list.concat([c]);
        added.push(c);
      }
    }

    if (list.length > MAX_ANNS_PER_SCOPE) {
      const err = '当前篇目高亮与笔记已达 ' + MAX_ANNS_PER_SCOPE + ' 条上限，请先清除部分旧标记。';
      notifyUser(err, true);
      return { ok: false, limitReached: true, error: err };
    }

    st.scopes[scopeKey] = list;
    touchScope(st, scopeKey);
    const sr = saveStore(st, scopeKey);
    if (!sr.ok) return { ok: false, quotaExceeded: sr.quotaExceeded, error: sr.error };
    return { ok: true, annotations: added, annotation: added[added.length - 1], list: list, compacted: sr.compacted, evictedScopes: sr.evictedScopes };
  }

  function addAnnotation(scopeKey, entry) {
    if (!scopeKey || !entry) return { ok: false, error: '选区无效' };
    return addAnnotationsBatch(scopeKey, [entry]);
  }

  function updateAnnotation(scopeKey, annId, patch) {
    if (!scopeKey || !annId) return { ok: false, error: '未找到目标标注' };
    const st = loadStore();
    const list = st.scopes[scopeKey];
    if (!Array.isArray(list)) return { ok: false, error: '未找到目标篇目' };
    const idx = list.findIndex(function (a) { return a.id === annId; });
    if (idx < 0) return { ok: false, error: '目标标注已被清除' };
    const next = Object.assign({}, list[idx]);
    if (patch && typeof patch.note === 'string') next.note = patch.note.slice(0, MAX_NOTE_LEN);
    if (patch && VALID_COLORS.includes(patch.color)) next.color = patch.color;
    next.updatedAt = new Date().toISOString();
    list[idx] = sanitizeAnnotation(next) || list[idx];
    touchScope(st, scopeKey);
    const sr = saveStore(st, scopeKey);
    if (!sr.ok) return { ok: false, quotaExceeded: sr.quotaExceeded, error: sr.error };
    return { ok: true, annotation: list[idx], list: list.slice() };
  }

  function removeAnnotations(scopeKey, annIds) {
    if (!scopeKey || !Array.isArray(annIds) || !annIds.length) return { ok: false, error: '未指定标注' };
    const idSet = new Set(annIds);
    const st = loadStore();
    const list = st.scopes[scopeKey];
    if (!Array.isArray(list)) return { ok: true, list: [] };
    const next = list.filter(function (a) { return !idSet.has(a.id); });
    st.scopes[scopeKey] = next;
    touchScope(st, scopeKey);
    const sr = saveStore(st, scopeKey);
    if (!sr.ok) return { ok: false, quotaExceeded: sr.quotaExceeded, error: sr.error };
    return { ok: true, list: next };
  }

  function removeAnnotation(scopeKey, annId) {
    if (!scopeKey || !annId) return { ok: false, error: '未指定标注' };
    return removeAnnotations(scopeKey, [annId]);
  }

  function clearRangesBatch(scopeKey, ranges) {
    if (!scopeKey || !Array.isArray(ranges) || !ranges.length) return { ok: false, error: '选区无效' };
    const st = loadStore();
    let list = (st.scopes[scopeKey] || []).slice();
    if (!list.length) return { ok: true, changed: false, list: [] };

    let changed = false;
    ranges.forEach(function (r) {
      if (!r || !r.blockId || !(r.end > r.start)) return;
      const next = [];
      list.forEach(function (a) {
        if (a.blockId !== r.blockId || a.end <= r.start || a.start >= r.end) {
          next.push(a);
          return;
        }
        changed = true;
        if (a.start < r.start) {
          next.push(Object.assign({}, a, {
            id: a.id,
            end: r.start,
            quote: a.quote.slice(0, Math.max(1, r.start - a.start)),
            updatedAt: new Date().toISOString()
          }));
        }
        if (a.end > r.end) {
          const cutOff = Math.max(0, r.end - a.start);
          next.push(Object.assign({}, a, {
            id: a.start < r.start ? uid() : a.id,
            start: r.end,
            quote: cutOff < a.quote.length ? a.quote.slice(cutOff) : a.quote,
            note: a.start < r.start ? '' : a.note, // Avoid duplicating note text across split halves
            updatedAt: new Date().toISOString()
          }));
        }
      });
      list = next;
    });

    if (!changed) return { ok: true, changed: false, list: list };
    if (list.length > MAX_ANNS_PER_SCOPE) {
      const err = '部分清除会拆分为超过 ' + MAX_ANNS_PER_SCOPE + ' 条记录，请先整条清除部分旧高亮。';
      notifyUser(err, true);
      return { ok: false, limitReached: true, error: err };
    }

    st.scopes[scopeKey] = list;
    touchScope(st, scopeKey);
    const sr = saveStore(st, scopeKey);
    if (!sr.ok) return { ok: false, quotaExceeded: sr.quotaExceeded, error: sr.error };
    return { ok: true, changed: true, list: list };
  }

  function clearRange(scopeKey, blockId, start, end) {
    return clearRangesBatch(scopeKey, [{ blockId: blockId, start: start, end: end }]);
  }

  function clearScope(scopeKey) {
    if (!scopeKey) return { ok: false, error: '无效篇目' };
    const st = loadStore();
    delete st.scopes[scopeKey];
    st.order = (st.order || []).filter(function (k) { return k !== scopeKey; });
    return saveStore(st);
  }

  function clearScopesByPrefix(prefix, excludePrefixes) {
    if (typeof prefix !== 'string' || !prefix) return { ok: false, removedCount: 0 };
    const excludes = Array.isArray(excludePrefixes) ? excludePrefixes.filter(Boolean) : [];
    const st = loadStore();
    let removedCount = 0;
    Object.keys(st.scopes).forEach(function (k) {
      if (k.indexOf(prefix) !== 0) return;
      if (excludes.some(function (ex) { return k.indexOf(ex) === 0; })) return;
      delete st.scopes[k];
      removedCount++;
    });
    if (!removedCount) return { ok: true, removedCount: 0 };
    st.order = (st.order || []).filter(function (k) { return Boolean(st.scopes[k]); });
    const sr = saveStore(st);
    return Object.assign({ removedCount: sr.ok ? removedCount : 0 }, sr);
  }

  /* ==================== Deterministic Interval Splitting (Zero innerHTML XSS) ==================== */
  function computeRenderSegments(plainText, blockAnns) {
    const text = String(plainText || '');
    const len = text.length;
    if (!len || !Array.isArray(blockAnns) || !blockAnns.length) {
      return [{ start: 0, end: len, text: text, ann: null, isNoteEnd: false }];
    }
    const valid = blockAnns.filter(function (a) {
      return a && a.end > a.start && a.start < len && a.end > 0;
    }).map(function (a) {
      return Object.assign({}, a, { start: Math.max(0, a.start), end: Math.min(len, a.end) });
    });
    if (!valid.length) return [{ start: 0, end: len, text: text, ann: null, isNoteEnd: false }];

    const cutsSet = new Set([0, len]);
    valid.forEach(function (a) { cutsSet.add(a.start); cutsSet.add(a.end); });
    const cuts = Array.from(cutsSet).sort(function (x, y) { return x - y; });

    const segs = [];
    for (let i = 0; i < cuts.length - 1; i++) {
      const s = cuts[i];
      const e = cuts[i + 1];
      if (e <= s) continue;
      // Pick winning annotation covering [s, e): Notes take precedence over pure highlights, then most recently added
      let winner = null;
      for (let j = 0; j < valid.length; j++) {
        const a = valid[j];
        if (a.start <= s && a.end >= e) {
          const aHasNote = Boolean(a.note && a.note.trim());
          const wHasNote = Boolean(winner && winner.note && winner.note.trim());
          if (!winner) winner = a;
          else if (aHasNote && !wHasNote) winner = a;
          else if (aHasNote === wHasNote) winner = a;
        }
      }
      const isNoteEnd = Boolean(winner && winner.note && winner.note.trim() && e === winner.end);
      segs.push({ start: s, end: e, text: text.slice(s, e), ann: winner, isNoteEnd: isNoteEnd });
    }
    return segs;
  }

  function renderBlockElement(blockEl, blockAnns) {
    if (!blockEl) return;
    const textHost = blockEl.querySelector ? (blockEl.querySelector('.ann-text') || blockEl) : blockEl;
    const rawText = (textHost.dataset && typeof textHost.dataset.rawText === 'string')
      ? textHost.dataset.rawText
      : String(textHost.textContent || '');
    if (textHost.dataset && typeof textHost.dataset.rawText !== 'string') {
      textHost.dataset.rawText = rawText;
    }

    const segs = computeRenderSegments(rawText, blockAnns);
    if (typeof document === 'undefined' || !document.createDocumentFragment) return;
    const frag = document.createDocumentFragment();
    segs.forEach(function (seg) {
      if (!seg.ann) {
        frag.appendChild(document.createTextNode(seg.text));
        return;
      }
      const mark = document.createElement('mark');
      const hasNote = Boolean(seg.ann.note && seg.ann.note.trim());
      mark.className = 'ielts-ann ann-' + (seg.ann.color || 'yellow') + (hasNote ? ' has-note' : '');
      mark.setAttribute('data-ann-id', seg.ann.id);
      if (hasNote) {
        mark.setAttribute('title', '笔记：' + seg.ann.note);
        mark.setAttribute('aria-label', '已记笔记，点击查看或编辑');
      } else {
        mark.setAttribute('title', '点击或右键可添加笔记 / 改色 / 清除高亮');
      }
      mark.textContent = seg.text;
      frag.appendChild(mark);

      if (seg.isNoteEnd && hasNote) {
        const pin = document.createElement('button');
        pin.type = 'button';
        pin.className = 'ann-note-chip';
        pin.setAttribute('data-open-ann-note', seg.ann.id);
        pin.setAttribute('title', '查看/编辑笔记：' + seg.ann.note);
        pin.setAttribute('aria-label', '打开笔记：' + seg.ann.note.slice(0, 30));
        pin.textContent = '📝';
        frag.appendChild(pin);
      }
    });
    textHost.textContent = '';
    textHost.appendChild(frag);
  }

  /* ==================== Passage Toolbar & Collapsible Notes Drawer ==================== */
  function renderScopeToolbar(scopeEl, scopeKey, anns) {
    if (!scopeEl || typeof document === 'undefined') return;
    let bar = scopeEl.querySelector('.ann-toolbar');
    let drawer = scopeEl.querySelector('.ann-notes-drawer');
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'ann-toolbar';
      bar.setAttribute('role', 'toolbar');
      bar.setAttribute('aria-label', '雅思机考阅读高亮与笔记工具');
      scopeEl.insertBefore(bar, scopeEl.firstChild);
    }
    if (!drawer) {
      drawer = document.createElement('div');
      drawer.className = 'ann-notes-drawer';
      drawer.hidden = true;
      bar.insertAdjacentElement('afterend', drawer);
    }

    const notes = anns.filter(function (a) { return a.note && a.note.trim(); });
    const totalCount = anns.length;
    const isDrawerOpen = !drawer.hidden;

    bar.textContent = '';

    const left = document.createElement('div');
    left.className = 'ann-toolbar-left';
    const badge = document.createElement('span');
    badge.className = 'ann-mode-pill';
    badge.textContent = '机考工具';
    const tip = document.createElement('span');
    tip.className = 'ann-toolbar-tip';
    tip.textContent = '拖选文字（支持跨句/跨段）可高亮或记笔记 · 支持右键菜单 · Alt+H / Alt+N';
    left.appendChild(badge);
    left.appendChild(tip);

    const right = document.createElement('div');
    right.className = 'ann-toolbar-right';

    const hlStat = document.createElement('span');
    hlStat.className = 'ann-count-chip';
    hlStat.textContent = '高亮 ' + totalCount;
    right.appendChild(hlStat);

    const notesBtn = document.createElement('button');
    notesBtn.type = 'button';
    notesBtn.className = 'ann-tool-btn' + (isDrawerOpen ? ' active' : '');
    notesBtn.setAttribute('aria-expanded', isDrawerOpen ? 'true' : 'false');
    notesBtn.textContent = '📝 笔记 (' + notes.length + ')';
    notesBtn.disabled = notes.length === 0 && !isDrawerOpen;
    notesBtn.addEventListener('click', function () {
      drawer.hidden = !drawer.hidden;
      notesBtn.classList.toggle('active', !drawer.hidden);
      notesBtn.setAttribute('aria-expanded', drawer.hidden ? 'false' : 'true');
      if (!drawer.hidden) fillNotesDrawer(drawer, scopeEl, scopeKey, getAnnotations(scopeKey));
    });
    right.appendChild(notesBtn);

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'ann-tool-btn ann-tool-clear';
    clearBtn.textContent = '清除全部';
    clearBtn.disabled = totalCount === 0;
    clearBtn.addEventListener('click', function () {
      const curAnns = getAnnotations(scopeKey);
      if (!curAnns.length) return;
      const noteCnt = curAnns.filter(function (a) { return a.note && a.note.trim(); }).length;
      const promptMsg = noteCnt > 0
        ? ('确定清除本篇全部 ' + curAnns.length + ' 条标记（含 ' + noteCnt + ' 条笔记）？此操作不可撤销。')
        : ('确定清除本篇全部 ' + curAnns.length + ' 条高亮？此操作不可撤销。');
      if (!confirmAction(promptMsg)) return;
      const res = clearScope(scopeKey);
      if (!res || !res.ok) {
        if (!res || !res.quotaExceeded) notifyUser((res && res.error) || '清除失败：无法写入本地存储', true);
        return;
      }
      closeOverlays();
      refreshScope(scopeEl);
      if (global.SpireUI && global.SpireUI.showToast) global.SpireUI.showToast('已清除本篇全部高亮与笔记');
    });
    right.appendChild(clearBtn);

    bar.appendChild(left);
    bar.appendChild(right);

    if (notes.length === 0) {
      drawer.hidden = true;
    } else if (!drawer.hidden) {
      fillNotesDrawer(drawer, scopeEl, scopeKey, anns);
    }
  }

  function fillNotesDrawer(drawer, scopeEl, scopeKey, anns) {
    drawer.textContent = '';
    const notes = anns.filter(function (a) { return a.note && a.note.trim(); });
    if (!notes.length) {
      const empty = document.createElement('div');
      empty.className = 'muted-note';
      empty.textContent = '暂无笔记。拖选原文后点击「Note」即可随时记录定位词、同义替换或段落大意。';
      drawer.appendChild(empty);
      return;
    }
    notes.forEach(function (a) {
      const row = document.createElement('div');
      row.className = 'ann-drawer-item';

      const main = document.createElement('button');
      main.type = 'button';
      main.className = 'ann-drawer-open';
      const qSpan = document.createElement('span');
      qSpan.className = 'ann-drawer-quote';
      qSpan.textContent = '“' + (a.quote || '选区文本') + '”';
      const nSpan = document.createElement('span');
      nSpan.className = 'ann-drawer-text';
      nSpan.textContent = a.note;
      main.appendChild(qSpan);
      main.appendChild(nSpan);
      main.addEventListener('click', function () {
        const markEl = scopeEl.querySelector('mark[data-ann-id="' + a.id + '"]');
        if (markEl && typeof markEl.scrollIntoView === 'function') {
          // Scroll immediately so post-scroll coordinates are accurate before positioning sticky note!
          markEl.scrollIntoView({ behavior: 'auto', block: 'center' });
        }
        const positionAndOpen = function () {
          const freshMark = scopeEl.querySelector('mark[data-ann-id="' + a.id + '"]') || markEl;
          const rect = freshMark ? freshMark.getBoundingClientRect() : scopeEl.getBoundingClientRect();
          openNotePopover(scopeEl, scopeKey, a.id, rect.left + 12, rect.bottom + 8, false);
        };
        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(positionAndOpen);
        } else {
          positionAndOpen();
        }
      });

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'ann-drawer-del';
      del.setAttribute('aria-label', '删除此条笔记');
      del.textContent = '✕';
      del.addEventListener('click', function () {
        if (!confirmAction('确定删除此条包含笔记的标注？删除后不可恢复。')) return;
        const res = removeAnnotation(scopeKey, a.id);
        if (!res || !res.ok) {
          notifyUser((res && res.error) || '删除失败：无法写入本地存储', true);
          return;
        }
        if (activeNoteCtx && activeNoteCtx.annId === a.id) {
          activeNoteCtx = null;
          cancelPendingNoteSave();
          if (notePopoverEl) hideOverlay(notePopoverEl);
        }
        refreshScope(scopeEl);
      });

      row.appendChild(main);
      row.appendChild(del);
      drawer.appendChild(row);
    });
  }

  function refreshScope(scopeEl) {
    if (!scopeEl) return;
    const scopeKey = scopeEl.getAttribute('data-ann-scope');
    if (!scopeKey) return;
    const anns = getAnnotations(scopeKey);
    const byBlock = {};
    anns.forEach(function (a) {
      if (!byBlock[a.blockId]) byBlock[a.blockId] = [];
      byBlock[a.blockId].push(a);
    });
    const blocks = scopeEl.querySelectorAll('[data-ann-block]');
    blocks.forEach(function (blk) {
      const bid = blk.getAttribute('data-ann-block');
      renderBlockElement(blk, byBlock[bid] || []);
    });
    renderScopeToolbar(scopeEl, scopeKey, anns);
  }

  /* ==================== Selection Offset Resolution (Text + Element/<mark> + Multi-Block) ==================== */
  function isIgnoredChipNode(node) {
    if (!node) return false;
    if (node.nodeType === 1) return Boolean(node.classList && node.classList.contains('ann-note-chip'));
    if (node.nodeType === 3 && node.parentElement && node.parentElement.closest) {
      return Boolean(node.parentElement.closest('.ann-note-chip'));
    }
    return false;
  }

  function measureTextLen(node) {
    if (!node || isIgnoredChipNode(node)) return 0;
    if (node.nodeType === 3) return (node.textContent || '').length;
    if (node.nodeType === 1) {
      let sum = 0;
      const kids = node.childNodes || [];
      for (let i = 0; i < kids.length; i++) sum += measureTextLen(kids[i]);
      return sum;
    }
    return 0;
  }

  // Handles ANY node inside textHost: Text nodes, textHost itself, <mark> elements, or .ann-note-chip boundaries!
  function getOffsetWithinTextHost(textHost, targetNode, targetOffset) {
    if (!textHost || !targetNode) return -1;
    let total = 0;
    let found = false;

    function walk(node) {
      if (found || !node) return;
      if (node === targetNode) {
        if (node.nodeType === 3) {
          total += Math.max(0, Math.min((node.textContent || '').length, targetOffset));
          found = true;
          return;
        }
        if (node.nodeType === 1) {
          if (isIgnoredChipNode(node)) {
            found = true;
            return;
          }
          const kids = node.childNodes || [];
          const lim = Math.max(0, Math.min(targetOffset, kids.length));
          for (let i = 0; i < lim; i++) total += measureTextLen(kids[i]);
          found = true;
          return;
        }
      }
      if (isIgnoredChipNode(node)) {
        if (node.contains && node.contains(targetNode)) {
          found = true;
        }
        return;
      }
      if (node.nodeType === 3) {
        total += (node.textContent || '').length;
        return;
      }
      if (node.nodeType === 1) {
        const kids = node.childNodes || [];
        for (let i = 0; i < kids.length; i++) {
          walk(kids[i]);
          if (found) return;
        }
      }
    }

    walk(textHost);
    return found ? total : -1;
  }

  function resolveBlockBoundOffset(blockEl, container, offset, isEnd) {
    const textHost = (blockEl && blockEl.querySelector) ? (blockEl.querySelector('.ann-text') || blockEl) : blockEl;
    if (!textHost) return -1;
    const rawText = (textHost.dataset && typeof textHost.dataset.rawText === 'string') ? textHost.dataset.rawText : String(textHost.textContent || '');
    if (textHost.contains && textHost.contains(container)) {
      const off = getOffsetWithinTextHost(textHost, container, offset);
      if (off >= 0) return Math.min(off, rawText.length);
    }
    // Triple-click or boundary drag can place range start/end on blockEl outside .ann-text (e.g. before [1] button or after .ann-text)
    if (container === blockEl && blockEl.childNodes) {
      const hostIdx = Array.prototype.indexOf.call(blockEl.childNodes, textHost);
      if (hostIdx >= 0) {
        if (offset <= hostIdx) return 0;
        return rawText.length;
      }
    }
    return isEnd ? rawText.length : 0;
  }

  function trimRangeInBlock(blockEl, rawStart, rawEnd) {
    const textHost = blockEl.querySelector ? (blockEl.querySelector('.ann-text') || blockEl) : blockEl;
    const rawText = (textHost.dataset && typeof textHost.dataset.rawText === 'string') ? textHost.dataset.rawText : String(textHost.textContent || '');
    let s = Math.max(0, Math.min(rawStart, rawText.length));
    let e = Math.max(0, Math.min(rawEnd, rawText.length));
    while (s < e && /\s/.test(rawText[s])) s++;
    while (e > s && /\s/.test(rawText[e - 1])) e--;
    if (e <= s) return null;
    return {
      blockId: blockEl.getAttribute('data-ann-block'),
      start: s,
      end: e,
      quote: rawText.slice(s, e).slice(0, 180),
      blockEl: blockEl
    };
  }

  function readSelectionContext() {
    if (typeof window === 'undefined' || !window.getSelection) return null;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
    const text = sel.toString();
    if (!text || !text.trim()) return null;

    const range = sel.getRangeAt(0);
    const startEl = range.startContainer.nodeType === 3 ? range.startContainer.parentElement : range.startContainer;
    const endEl = range.endContainer.nodeType === 3 ? range.endContainer.parentElement : range.endContainer;
    if (!startEl || !endEl || !startEl.closest || !endEl.closest) return null;

    const blockStart = startEl.closest('[data-ann-block]');
    const blockEnd = endEl.closest('[data-ann-block]');
    if (!blockStart && !blockEnd) return null;

    const primaryBlock = blockStart || blockEnd;
    const scopeEl = primaryBlock.closest('[data-ann-scope]');
    if (!scopeEl) return null;
    const scopeKey = scopeEl.getAttribute('data-ann-scope');
    if (!scopeKey) return null;

    const parts = [];
    let clamped = false;

    if (blockStart && blockEnd && blockStart === blockEnd) {
      const sOff = resolveBlockBoundOffset(blockStart, range.startContainer, range.startOffset, false);
      const eOff = resolveBlockBoundOffset(blockStart, range.endContainer, range.endOffset, true);
      const p = trimRangeInBlock(blockStart, sOff, eOff);
      if (p) parts.push(p);
    } else if (blockStart && blockEnd && blockEnd.closest('[data-ann-scope]') === scopeEl) {
      // Cross-sentence / cross-paragraph selection within the same passage scope!
      const allBlocks = Array.from(scopeEl.querySelectorAll('[data-ann-block]'));
      let idxA = allBlocks.indexOf(blockStart);
      let idxB = allBlocks.indexOf(blockEnd);
      if (idxA >= 0 && idxB >= 0) {
        if (idxA > idxB) { const tmp = idxA; idxA = idxB; idxB = tmp; }
        for (let i = idxA; i <= idxB; i++) {
          const blk = allBlocks[i];
          const textHost = blk.querySelector ? (blk.querySelector('.ann-text') || blk) : blk;
          const rawLen = ((textHost.dataset && typeof textHost.dataset.rawText === 'string') ? textHost.dataset.rawText : String(textHost.textContent || '')).length;
          const sOff = (i === idxA) ? resolveBlockBoundOffset(blk, range.startContainer, range.startOffset, false) : 0;
          const eOff = (i === idxB) ? resolveBlockBoundOffset(blk, range.endContainer, range.endOffset, true) : rawLen;
          const p = trimRangeInBlock(blk, sOff, eOff);
          if (p) parts.push(p);
        }
      }
    } else {
      // One end landed outside any annotatable block (e.g. dragged past passage edge): clamp cleanly to in-block portion!
      clamped = true;
      const textHost = primaryBlock.querySelector ? (primaryBlock.querySelector('.ann-text') || primaryBlock) : primaryBlock;
      const rawLen = ((textHost.dataset && typeof textHost.dataset.rawText === 'string') ? textHost.dataset.rawText : String(textHost.textContent || '')).length;
      const sOff = blockStart ? resolveBlockBoundOffset(primaryBlock, range.startContainer, range.startOffset, false) : 0;
      const eOff = blockEnd ? resolveBlockBoundOffset(primaryBlock, range.endContainer, range.endOffset, true) : rawLen;
      const p = trimRangeInBlock(primaryBlock, sOff, eOff);
      if (p) parts.push(p);
    }

    if (!parts.length) return null;

    const existingAnns = getAnnotations(scopeKey);
    const overlapAnns = existingAnns.filter(function (a) {
      return parts.some(function (p) {
        return a.blockId === p.blockId && !(a.end <= p.start || a.start >= p.end);
      });
    });
    const combinedQuote = parts.map(function (p) { return p.quote; }).join(' … ').slice(0, 180);
    const rect = range.getBoundingClientRect();
    return {
      scopeKey: scopeKey,
      blockId: parts[0].blockId,
      start: parts[0].start,
      end: parts[0].end,
      quote: combinedQuote,
      parts: parts,
      clamped: clamped,
      overlapIds: overlapAnns.map(function (a) { return a.id; }),
      overlapHasNotes: overlapAnns.some(function (a) { return Boolean(a.note && a.note.trim()); }),
      blockEl: parts[0].blockEl,
      scopeEl: scopeEl,
      rect: rect
    };
  }

  /* ==================== Floating IELTS Action Menu & Context Menu (Popover API + Fallback) ==================== */
  function showOverlay(el) {
    if (!el) return;
    el.hidden = false;
    if (typeof el.showPopover === 'function') {
      try {
        if (!el.matches || !el.matches(':popover-open')) el.showPopover();
      } catch (e) {}
    }
    el.classList.add('is-open');
  }

  function hideOverlay(el) {
    if (!el) return;
    if (typeof el.hidePopover === 'function') {
      try {
        if (!el.matches || el.matches(':popover-open')) el.hidePopover();
      } catch (e) {}
    }
    el.classList.remove('is-open');
    el.hidden = true;
  }

  function clampCoords(x, y, width, height) {
    const vw = (typeof window !== 'undefined' && window.innerWidth) ? window.innerWidth : 1024;
    const vh = (typeof window !== 'undefined' && window.innerHeight) ? window.innerHeight : 768;
    const left = Math.max(10, Math.min(vw - width - 10, Math.round(x)));
    let top = Math.round(y);
    if (top + height + 10 > vh) top = Math.max(10, Math.round(y - height - 28));
    top = Math.max(10, Math.min(vh - height - 10, top));
    return { left: left, top: top };
  }

  function cancelPendingSelectionTimer() {
    if (selEndTimer) {
      clearTimeout(selEndTimer);
      selEndTimer = null;
    }
  }

  function ensureMenuEl() {
    if (menuEl && document.body && document.body.contains(menuEl)) return menuEl;
    if (typeof document === 'undefined' || !document.body) return null;
    menuEl = document.createElement('div');
    menuEl.id = 'ieltsAnnActionMenu';
    menuEl.className = 'ielts-ann-menu';
    menuEl.setAttribute('popover', 'manual');
    menuEl.setAttribute('role', 'toolbar');
    menuEl.setAttribute('aria-label', '阅读高亮与笔记操作');
    menuEl.hidden = true;
    menuEl.addEventListener('mousedown', function (e) {
      // Keep text selection alive when clicking toolbar buttons!
      e.preventDefault();
    });
    document.body.appendChild(menuEl);
    return menuEl;
  }

  function closeActionMenu() {
    cancelPendingSelectionTimer();
    menuOpenedByMarkClick = false;
    if (menuEl) hideOverlay(menuEl);
    activeSelection = null;
  }

  function executeHighlightSelection(ctx, color) {
    if (!ctx || !ctx.parts || !ctx.parts.length) return false;
    const entries = ctx.parts.map(function (p) {
      return { blockId: p.blockId, start: p.start, end: p.end, color: color || 'yellow', quote: p.quote, note: '' };
    });
    const res = addAnnotationsBatch(ctx.scopeKey, entries);
    if (!res || !res.ok) {
      // Preserve selection on failure so user does not lose their highlighted span!
      if (!res || (!res.quotaExceeded && !res.limitReached)) notifyUser((res && res.error) || '高亮保存失败：本地存储空间不足', true);
      return false;
    }
    clearBrowserSelection();
    closeActionMenu();
    refreshScope(ctx.scopeEl);
    if (ctx.clamped && global.SpireUI && global.SpireUI.showToast) {
      global.SpireUI.showToast('已高亮本句/本段范围内的文字');
    }
    return true;
  }

  function executeNoteSelection(ctx) {
    if (!ctx || !ctx.parts || !ctx.parts.length) return false;
    const rect = ctx.rect;
    const scopeEl = ctx.scopeEl;
    const scopeKey = ctx.scopeKey;

    // Single-block exact match: open existing annotation cleanly without duplicating!
    if (ctx.parts.length === 1) {
      const p0 = ctx.parts[0];
      const exactExisting = getAnnotations(scopeKey).find(function (a) {
        return a.blockId === p0.blockId && a.start === p0.start && a.end === p0.end;
      });
      if (exactExisting) {
        clearBrowserSelection();
        closeActionMenu();
        openNotePopover(scopeEl, scopeKey, exactExisting.id, rect.left, rect.bottom + 8, false);
        return true;
      }
    }

    // Create highlight span(s) with EMPTY note (NEVER a fake ' ' placeholder!) and track brandNew IDs so Esc cancels cleanly!
    const entries = ctx.parts.map(function (p, idx) {
      return {
        blockId: p.blockId,
        start: p.start,
        end: p.end,
        color: 'yellow',
        quote: idx === ctx.parts.length - 1 ? ctx.quote : p.quote,
        note: ''
      };
    });
    const res = addAnnotationsBatch(scopeKey, entries, { skipMerge: true });
    if (!res || !res.ok || !res.annotation) {
      if (!res || (!res.quotaExceeded && !res.limitReached)) notifyUser((res && res.error) || '创建笔记失败：本地存储空间不足', true);
      return false;
    }

    const extraIds = (res.annotations || []).slice(0, -1).map(function (a) { return a.id; });
    clearBrowserSelection();
    closeActionMenu();
    refreshScope(scopeEl);
    openNotePopover(scopeEl, scopeKey, res.annotation.id, rect.left, rect.bottom + 8, true, extraIds);
    return true;
  }

  function openActionMenuForSelection(ctx, anchorX, anchorY, isContextMenu) {
    const el = ensureMenuEl();
    if (!el || !ctx) return;
    // Mutex: opening floating menu closes sticky note cleanly (flushing unsaved text first!)
    closeNotePopover();
    cancelPendingSelectionTimer();
    menuOpenedByMarkClick = false;
    activeSelection = ctx;
    el.textContent = '';
    el.classList.toggle('is-context-menu', Boolean(isContextMenu));

    const makeBtn = function (label, cls, handler) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ann-menu-btn ' + (cls || '');
      b.textContent = label;
      b.addEventListener('click', function (ev) {
        ev.stopPropagation();
        handler();
      });
      return b;
    };

    el.appendChild(makeBtn('🖍 Highlight', 'is-hl-yellow', function () {
      executeHighlightSelection(activeSelection, 'yellow');
    }));

    if (!isContextMenu) {
      const dotMint = document.createElement('button');
      dotMint.type = 'button';
      dotMint.className = 'ann-color-dot dot-mint';
      dotMint.title = '青绿高亮（区分定位词/观点）';
      dotMint.setAttribute('aria-label', '青绿高亮');
      dotMint.addEventListener('click', function () { executeHighlightSelection(activeSelection, 'mint'); });
      const dotSky = document.createElement('button');
      dotSky.type = 'button';
      dotSky.className = 'ann-color-dot dot-sky';
      dotSky.title = '天蓝高亮（区分专有名词/时间）';
      dotSky.setAttribute('aria-label', '天蓝高亮');
      dotSky.addEventListener('click', function () { executeHighlightSelection(activeSelection, 'sky'); });
      el.appendChild(dotMint);
      el.appendChild(dotSky);
    } else {
      // Right-click menu also offers yellow / mint / sky dots for full parity with left-drag!
      const colorRow = document.createElement('div');
      colorRow.className = 'ann-menu-colors';
      VALID_COLORS.forEach(function (cName) {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'ann-color-dot dot-' + cName;
        dot.title = cName === 'yellow' ? '荧光黄高亮' : (cName === 'mint' ? '青绿高亮' : '天蓝高亮');
        dot.setAttribute('aria-label', '高亮颜色：' + cName);
        dot.addEventListener('click', function (ev) {
          ev.stopPropagation();
          executeHighlightSelection(activeSelection, cName);
        });
        colorRow.appendChild(dot);
      });
      el.appendChild(colorRow);
    }

    el.appendChild(makeBtn('📝 Note', 'is-note-btn', function () {
      executeNoteSelection(activeSelection);
    }));

    if (ctx.overlapIds && ctx.overlapIds.length) {
      el.appendChild(makeBtn('✕ Clear', 'is-clear-btn', function () {
        const cur = activeSelection;
        if (!cur) return;
        if (cur.overlapHasNotes && !confirmAction('选区包含已记录的笔记，确定清除？清除后无法恢复。')) return;
        const res = clearRangesBatch(cur.scopeKey, cur.parts);
        if (!res || !res.ok) {
          notifyUser((res && res.error) || '清除失败：无法写入本地存储', true);
          return;
        }
        clearBrowserSelection();
        closeActionMenu();
        refreshScope(cur.scopeEl);
      }));
    }

    if (isContextMenu && getAnnotations(ctx.scopeKey).length > 0) {
      el.appendChild(makeBtn('清空全部 Clear all', 'is-clear-all-btn', function () {
        const cur = activeSelection;
        if (!cur) return;
        const allAnns = getAnnotations(cur.scopeKey);
        const noteCnt = allAnns.filter(function (a) { return a.note && a.note.trim(); }).length;
        const msg = noteCnt > 0
          ? ('确定清除本篇全部 ' + allAnns.length + ' 条标记（含 ' + noteCnt + ' 条笔记）？此操作不可撤销。')
          : ('确定清除本篇全部 ' + allAnns.length + ' 条高亮？此操作不可撤销。');
        if (!confirmAction(msg)) return;
        const res = clearScope(cur.scopeKey);
        if (!res || !res.ok) {
          notifyUser((res && res.error) || '清除失败：无法写入本地存储', true);
          return;
        }
        clearBrowserSelection();
        closeOverlays();
        refreshScope(cur.scopeEl);
        if (global.SpireUI && global.SpireUI.showToast) global.SpireUI.showToast('已清除本篇全部高亮与笔记');
      }));
    }

    showOverlay(el);
    const w = el.offsetWidth || (isContextMenu ? 176 : 240);
    const h = el.offsetHeight || (isContextMenu ? 170 : 40);
    const pos = clampCoords(anchorX, anchorY, w, h);
    el.style.left = pos.left + 'px';
    el.style.top = pos.top + 'px';
  }

  function openContextMenuForMark(scopeEl, scopeKey, annId, clientX, clientY) {
    const el = ensureMenuEl();
    if (!el) return;
    // Mutex & race guard: cancel any pending mouseup selection timer and close sticky note!
    closeNotePopover();
    cancelPendingSelectionTimer();
    menuOpenedByMarkClick = true;
    activeSelection = null;

    const ann = getAnnotations(scopeKey).find(function (a) { return a.id === annId; });
    if (!ann) return;

    el.textContent = '';
    el.classList.add('is-context-menu');

    const makeBtn = function (label, cls, handler) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ann-menu-btn ' + (cls || '');
      b.textContent = label;
      b.addEventListener('click', function (ev) {
        ev.stopPropagation();
        handler();
      });
      return b;
    };

    const hasNote = Boolean(ann.note && ann.note.trim());
    el.appendChild(makeBtn(hasNote ? '📝 查看 / 编辑笔记' : '📝 添加笔记 (Note)', 'is-note-btn', function () {
      closeActionMenu();
      openNotePopover(scopeEl, scopeKey, annId, clientX, clientY + 8, false);
    }));

    const colorRow = document.createElement('div');
    colorRow.className = 'ann-menu-colors';
    VALID_COLORS.forEach(function (cName) {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'ann-color-dot dot-' + cName + (ann.color === cName ? ' active' : '');
      dot.setAttribute('aria-label', '切换颜色：' + cName);
      dot.addEventListener('click', function (ev) {
        ev.stopPropagation();
        const res = updateAnnotation(scopeKey, annId, { color: cName });
        if (!res || !res.ok) {
          notifyUser((res && res.error) || '改色保存失败：本地存储已满', true);
          return;
        }
        closeActionMenu();
        refreshScope(scopeEl);
      });
      colorRow.appendChild(dot);
    });
    el.appendChild(colorRow);

    el.appendChild(makeBtn('✕ 清除此条 (Clear)', 'is-clear-btn', function () {
      if (hasNote && !confirmAction('确定删除此条包含笔记的标注？删除后不可恢复。')) return;
      const res = removeAnnotation(scopeKey, annId);
      if (!res || !res.ok) {
        notifyUser((res && res.error) || '清除失败：无法写入本地存储', true);
        return;
      }
      closeActionMenu();
      refreshScope(scopeEl);
    }));

    el.appendChild(makeBtn('清空全部 (Clear all)', 'is-clear-all-btn', function () {
      const allAnns = getAnnotations(scopeKey);
      const noteCnt = allAnns.filter(function (a) { return a.note && a.note.trim(); }).length;
      const msg = noteCnt > 0
        ? ('确定清除本篇全部 ' + allAnns.length + ' 条标记（含 ' + noteCnt + ' 条笔记）？此操作不可撤销。')
        : ('确定清除本篇全部 ' + allAnns.length + ' 条高亮？此操作不可撤销。');
      if (!confirmAction(msg)) return;
      const res = clearScope(scopeKey);
      if (!res || !res.ok) {
        if (!res || !res.quotaExceeded) notifyUser((res && res.error) || '清除失败：无法写入本地存储', true);
        return;
      }
      closeOverlays();
      refreshScope(scopeEl);
      if (global.SpireUI && global.SpireUI.showToast) global.SpireUI.showToast('已清除本篇全部高亮与笔记');
    }));

    showOverlay(el);
    const pos = clampCoords(clientX, clientY, el.offsetWidth || 180, el.offsetHeight || 165);
    el.style.left = pos.left + 'px';
    el.style.top = pos.top + 'px';
  }

  /* ==================== Draggable Official-Style IELTS Sticky Note (Debounced + IME-Safe) ==================== */
  function cancelPendingNoteSave() {
    if (noteSaveTimer) {
      clearTimeout(noteSaveTimer);
      noteSaveTimer = null;
    }
    noteDirtyText = null;
  }

  function flushPendingNoteSave() {
    if (noteSaveTimer) {
      clearTimeout(noteSaveTimer);
      noteSaveTimer = null;
    }
    if (!activeNoteCtx || noteDirtyText === null) return { ok: true, skipped: true };
    const val = noteDirtyText;
    noteDirtyText = null;
    const res = updateAnnotation(activeNoteCtx.scopeKey, activeNoteCtx.annId, { note: val });
    const status = notePopoverEl ? notePopoverEl.querySelector('#stickyNoteStatus') : null;
    if (!res || !res.ok) {
      if (status) {
        status.textContent = '⚠ 保存失败：存储已满';
        status.classList.add('is-error');
      }
      return res || { ok: false, error: '保存失败：存储已满' };
    }
    if (status) {
      status.classList.remove('is-error');
      status.textContent = val.trim() ? ('已保存 · ' + val.length + '/' + MAX_NOTE_LEN) : '自动保存';
    }
    refreshScope(activeNoteCtx.scopeEl);
    return res;
  }

  function ensureNotePopoverEl() {
    if (notePopoverEl && document.body && document.body.contains(notePopoverEl)) return notePopoverEl;
    if (typeof document === 'undefined' || !document.body) return null;
    notePopoverEl = document.createElement('section');
    notePopoverEl.id = 'ieltsStickyNoteCard';
    notePopoverEl.className = 'ielts-sticky-note';
    notePopoverEl.setAttribute('popover', 'manual');
    notePopoverEl.setAttribute('aria-label', '雅思阅读笔记便签');
    notePopoverEl.hidden = true;

    const head = document.createElement('div');
    head.className = 'sticky-note-head';

    const title = document.createElement('strong');
    title.className = 'sticky-note-title';
    title.textContent = '📝 阅读笔记 (Note)';

    const headBtns = document.createElement('div');
    headBtns.className = 'sticky-note-head-actions';

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'sticky-note-icon-btn danger';
    delBtn.id = 'stickyNoteDeleteBtn';
    delBtn.title = '删除此条高亮与笔记';
    delBtn.textContent = '删除';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'sticky-note-icon-btn';
    closeBtn.id = 'stickyNoteCloseBtn';
    closeBtn.title = '保存并收起 (Esc)';
    closeBtn.textContent = '✕';

    headBtns.appendChild(delBtn);
    headBtns.appendChild(closeBtn);
    head.appendChild(title);
    head.appendChild(headBtns);

    // Draggable header just like official IELTS CD yellow sticky note!
    head.addEventListener('pointerdown', function (e) {
      if (e.target && e.target.closest && e.target.closest('button')) return;
      const rect = notePopoverEl.getBoundingClientRect();
      dragState = { dx: e.clientX - rect.left, dy: e.clientY - rect.top };
      if (head.setPointerCapture) {
        try { head.setPointerCapture(e.pointerId); } catch (err) {}
      }
    });
    head.addEventListener('pointermove', function (e) {
      if (!dragState) return;
      const pos = clampCoords(e.clientX - dragState.dx, e.clientY - dragState.dy, notePopoverEl.offsetWidth || 300, notePopoverEl.offsetHeight || 220);
      notePopoverEl.style.left = pos.left + 'px';
      notePopoverEl.style.top = pos.top + 'px';
    });
    head.addEventListener('pointerup', function () { dragState = null; });
    head.addEventListener('pointercancel', function () { dragState = null; });

    const quote = document.createElement('div');
    quote.className = 'sticky-note-quote';
    quote.id = 'stickyNoteQuote';

    const textarea = document.createElement('textarea');
    textarea.className = 'sticky-note-textarea';
    textarea.id = 'stickyNoteTextarea';
    textarea.rows = 4;
    textarea.maxLength = MAX_NOTE_LEN;
    textarea.placeholder = '输入同义替换、定位依据、转折提示或段落大意…（自动保存）';

    const foot = document.createElement('div');
    foot.className = 'sticky-note-foot';
    const status = document.createElement('span');
    status.className = 'sticky-note-status';
    status.id = 'stickyNoteStatus';
    status.textContent = '自动保存';
    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'sticky-note-done-btn';
    doneBtn.id = 'stickyNoteDoneBtn';
    doneBtn.textContent = '完成 (Esc)';
    foot.appendChild(status);
    foot.appendChild(doneBtn);

    notePopoverEl.appendChild(head);
    notePopoverEl.appendChild(quote);
    notePopoverEl.appendChild(textarea);
    notePopoverEl.appendChild(foot);

    const scheduleNoteSave = function () {
      if (!activeNoteCtx) return;
      noteDirtyText = textarea.value;
      status.classList.remove('is-error');
      status.textContent = '保存中…';
      if (noteSaveTimer) clearTimeout(noteSaveTimer);
      noteSaveTimer = setTimeout(function () {
        flushPendingNoteSave();
      }, NOTE_SAVE_DEBOUNCE_MS);
    };

    textarea.addEventListener('compositionstart', function () { noteComposing = true; });
    textarea.addEventListener('compositionend', function () {
      noteComposing = false;
      scheduleNoteSave();
    });
    textarea.addEventListener('input', function () {
      if (!activeNoteCtx) return;
      noteDirtyText = textarea.value;
      if (noteComposing) return;
      scheduleNoteSave();
    });
    textarea.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' || ((e.ctrlKey || e.metaKey) && e.key === 'Enter')) {
        e.preventDefault();
        e.stopPropagation();
        closeNotePopover();
      }
    });

    closeBtn.addEventListener('click', function () { closeNotePopover(); });
    doneBtn.addEventListener('click', function () { closeNotePopover(); });
    delBtn.addEventListener('click', function () {
      if (!activeNoteCtx) return;
      const curText = textarea.value.trim();
      if (curText && !confirmAction('确定删除此条高亮与笔记？删除后不可恢复。')) return;
      const ctx = activeNoteCtx;
      const idsToDel = [ctx.annId].concat(ctx.extraBrandNewIds || []);
      const res = removeAnnotations(ctx.scopeKey, idsToDel);
      if (!res || !res.ok) {
        status.textContent = '⚠ 删除失败：无法写入本地存储';
        status.classList.add('is-error');
        return;
      }
      cancelPendingNoteSave();
      activeNoteCtx = null;
      if (notePopoverEl) hideOverlay(notePopoverEl);
      dragState = null;
      refreshScope(ctx.scopeEl);
    });

    document.body.appendChild(notePopoverEl);
    return notePopoverEl;
  }

  function openNotePopover(scopeEl, scopeKey, annId, x, y, isBrandNew, extraBrandNewIds) {
    // Switching notes: cleanly flush/close any previously open sticky note & menu first!
    closeActionMenu();
    closeNotePopover();

    const el = ensureNotePopoverEl();
    if (!el) return;
    const ann = getAnnotations(scopeKey).find(function (a) { return a.id === annId; });
    if (!ann) return;

    const cleanVal = String(ann.note || '').trim();
    activeNoteCtx = {
      scopeKey: scopeKey,
      annId: annId,
      extraBrandNewIds: Array.isArray(extraBrandNewIds) ? extraBrandNewIds.slice() : [],
      scopeEl: scopeEl,
      isBrandNew: Boolean(isBrandNew),
      hadInitialNote: Boolean(cleanVal)
    };
    noteComposing = false;
    cancelPendingNoteSave();

    const qEl = el.querySelector('#stickyNoteQuote');
    const ta = el.querySelector('#stickyNoteTextarea');
    const stEl = el.querySelector('#stickyNoteStatus');
    if (qEl) qEl.textContent = '“' + (ann.quote || '选区文本') + '”';
    if (ta) ta.value = cleanVal;
    if (stEl) {
      stEl.classList.remove('is-error');
      stEl.textContent = cleanVal ? ('已保存 · ' + cleanVal.length + '/' + MAX_NOTE_LEN) : '自动保存（留空按 Esc 可取消）';
    }

    showOverlay(el);
    const pos = clampCoords(x || 120, y || 140, el.offsetWidth || 310, el.offsetHeight || 235);
    el.style.left = pos.left + 'px';
    el.style.top = pos.top + 'px';
    if (ta) {
      setTimeout(function () { try { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } catch (e) {} }, 20);
    }
  }

  function closeNotePopover() {
    if (activeNoteCtx) {
      const ctx = activeNoteCtx;
      const ta = notePopoverEl ? notePopoverEl.querySelector('#stickyNoteTextarea') : null;
      const liveTrimmed = ta ? ta.value.trim() : '';

      if (ctx.isBrandNew && !ctx.hadInitialNote && !liveTrimmed) {
        // Brand-new note cancelled blank (e.g. Esc): remove temporary highlight(s) cleanly so zero stray yellow marks remain!
        cancelPendingNoteSave();
        activeNoteCtx = null;
        removeAnnotations(ctx.scopeKey, [ctx.annId].concat(ctx.extraBrandNewIds || []));
        refreshScope(ctx.scopeEl);
      } else {
        if (ta && noteDirtyText === null) {
          const existing = getAnnotations(ctx.scopeKey).find(function (a) { return a.id === ctx.annId; });
          if (existing && String(existing.note || '') !== ta.value) {
            noteDirtyText = ta.value;
          }
        }
        flushPendingNoteSave();
        activeNoteCtx = null;
        const ann = getAnnotations(ctx.scopeKey).find(function (a) { return a.id === ctx.annId; });
        if (ann && !String(ann.note || '').trim() && String(ann.note || '') !== '') {
          updateAnnotation(ctx.scopeKey, ctx.annId, { note: '' });
          refreshScope(ctx.scopeEl);
        }
      }
    }
    noteComposing = false;
    if (notePopoverEl) hideOverlay(notePopoverEl);
    dragState = null;
  }

  function closeOverlays() {
    closeActionMenu();
    closeNotePopover();
    if (typeof document !== 'undefined' && document.querySelectorAll) {
      document.querySelectorAll('.ann-notes-drawer').forEach(function (dr) { dr.hidden = true; });
      document.querySelectorAll('.ann-tool-btn.active[aria-expanded="true"]').forEach(function (btn) {
        btn.classList.remove('active');
        btn.setAttribute('aria-expanded', 'false');
      });
    }
  }

  function clearBrowserSelection() {
    try {
      if (typeof window !== 'undefined' && window.getSelection) {
        const sel = window.getSelection();
        if (sel && sel.removeAllRanges) sel.removeAllRanges();
      }
    } catch (e) {}
  }

  /* ==================== Global Delegated Event Wiring ==================== */
  function bindGlobalListenersOnce() {
    if (globalListenersBound || typeof document === 'undefined') return;
    globalListenersBound = true;

    // 1) Drag-select text -> show compact IELTS Highlight / Note floating bar (race-safe with mark click!)
    const handleSelectionEnd = function (e) {
      if (menuEl && menuEl.contains(e.target)) return;
      if (notePopoverEl && notePopoverEl.contains(e.target)) return;
      if (e.button === 2) return; // Right-click is handled by contextmenu

      const target = e.target;
      const isMarkTap = Boolean(target && target.closest && target.closest('mark.ielts-ann[data-ann-id], .ann-note-chip'));
      const liveSelStr = (typeof window !== 'undefined' && window.getSelection) ? String(window.getSelection().toString() || '') : '';
      if (isMarkTap && !liveSelStr.trim()) {
        // Pure click on an existing mark/chip: let the click handler open its menu without racing a close timer!
        cancelPendingSelectionTimer();
        return;
      }

      cancelPendingSelectionTimer();
      selEndTimer = setTimeout(function () {
        selEndTimer = null;
        const ctx = readSelectionContext();
        if (!ctx) {
          if (!menuOpenedByMarkClick) closeActionMenu();
          return;
        }
        const rect = ctx.rect;
        const ax = rect.left + Math.min(rect.width / 2, 120) - 90;
        const ay = rect.top > 64 ? (rect.top - 48) : (rect.bottom + 8);
        openActionMenuForSelection(ctx, ax, ay, false);
      }, 15);
    };
    document.addEventListener('mouseup', handleSelectionEnd);
    document.addEventListener('touchend', handleSelectionEnd);

    // 2) Official IELTS CD Right-Click Context Menu on passage text OR existing <mark> (never hijacks inputs/buttons!)
    document.addEventListener('contextmenu', function (e) {
      const target = e.target;
      if (!target || !target.closest) return;
      const scopeEl = target.closest('[data-ann-scope]');
      if (!scopeEl) return;
      // Preserve browser native context menu inside inputs, textareas, selects, links, and non-mark buttons!
      const markEl = target.closest('mark.ielts-ann[data-ann-id]');
      if (!markEl && target.closest('input, textarea, select, button, a')) return;

      const scopeKey = scopeEl.getAttribute('data-ann-scope');
      const selCtx = readSelectionContext();
      if (selCtx) {
        e.preventDefault();
        openActionMenuForSelection(selCtx, e.clientX, e.clientY, true);
        return;
      }
      if (markEl) {
        e.preventDefault();
        openContextMenuForMark(scopeEl, scopeKey, markEl.getAttribute('data-ann-id'), e.clientX, e.clientY);
        return;
      }
    });

    // 3) Click on existing Note chip or <mark> -> open sticky note or quick action menu
    document.addEventListener('click', function (e) {
      const target = e.target;
      if (!target || !target.closest) return;
      if (menuEl && menuEl.contains(target)) return;
      if (notePopoverEl && notePopoverEl.contains(target)) return;

      const noteChip = target.closest('[data-open-ann-note]');
      if (noteChip) {
        e.stopPropagation();
        cancelPendingSelectionTimer();
        const scopeEl = noteChip.closest('[data-ann-scope]');
        if (!scopeEl) return;
        const rect = noteChip.getBoundingClientRect();
        openNotePopover(scopeEl, scopeEl.getAttribute('data-ann-scope'), noteChip.getAttribute('data-open-ann-note'), rect.left, rect.bottom + 8, false);
        return;
      }

      const selStr = (window.getSelection && window.getSelection().toString()) || '';
      if (!selStr.trim()) {
        const markEl = target.closest('mark.ielts-ann[data-ann-id]');
        if (markEl) {
          e.stopPropagation();
          cancelPendingSelectionTimer();
          const scopeEl = markEl.closest('[data-ann-scope]');
          if (!scopeEl) return;
          const scopeKey = scopeEl.getAttribute('data-ann-scope');
          const annId = markEl.getAttribute('data-ann-id');
          const rect = markEl.getBoundingClientRect();
          if (markEl.classList.contains('has-note')) {
            openNotePopover(scopeEl, scopeKey, annId, rect.left, rect.bottom + 8, false);
          } else {
            openContextMenuForMark(scopeEl, scopeKey, annId, rect.left, rect.bottom + 6);
          }
          return;
        }
        closeActionMenu();
      }
    });

    // 4) Keyboard shortcuts: Alt+H (Highlight), Alt+N (Note) via e.code (macOS Option safe + no repeat!), Esc dismisses overlay before goBack
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        const menuOpen = Boolean(menuEl && !menuEl.hidden);
        const noteOpen = Boolean(notePopoverEl && !notePopoverEl.hidden);
        if (menuOpen || noteOpen) {
          e.preventDefault();
          e.stopImmediatePropagation();
          closeActionMenu();
          closeNotePopover();
          return;
        }
      }
      if (e.repeat) return;
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        const code = String(e.code || '');
        const keyLow = String(e.key || '').toLowerCase();
        const isH = code === 'KeyH' || keyLow === 'h';
        const isN = code === 'KeyN' || keyLow === 'n';
        if (isH || isN) {
          const ctx = readSelectionContext();
          if (!ctx) return;
          e.preventDefault();
          if (isH) executeHighlightSelection(ctx, 'yellow');
          else executeNoteSelection(ctx);
        }
      }
    }, true);

    // 5) Dismiss floating menu on scroll/resize, clamp sticky note on resize, flush notes on navigation/unload
    document.addEventListener('scroll', function (e) {
      if (notePopoverEl && e && e.target && notePopoverEl.contains(e.target)) return;
      if (menuEl && !menuEl.hidden) closeActionMenu();
    }, true);

    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('resize', function () {
        if (menuEl && !menuEl.hidden) closeActionMenu();
        if (notePopoverEl && !notePopoverEl.hidden) {
          const rect = notePopoverEl.getBoundingClientRect();
          const pos = clampCoords(rect.left, rect.top, notePopoverEl.offsetWidth || 310, notePopoverEl.offsetHeight || 235);
          notePopoverEl.style.left = pos.left + 'px';
          notePopoverEl.style.top = pos.top + 'px';
        }
      });
      window.addEventListener('popstate', closeOverlays);
      window.addEventListener('hashchange', closeOverlays);
      window.addEventListener('beforeunload', flushPendingNoteSave);
    }
  }

  function mountIn(rootEl) {
    bindGlobalListenersOnce();
    closeActionMenu();
    if (activeNoteCtx && activeNoteCtx.scopeEl && typeof document !== 'undefined' && document.body && !document.body.contains(activeNoteCtx.scopeEl)) {
      closeNotePopover();
    }
    const host = rootEl || (typeof document !== 'undefined' ? document : null);
    if (!host) return;
    if (host.getAttribute && host.getAttribute('data-ann-scope')) refreshScope(host);
    if (!host.querySelectorAll) return;
    const scopes = host.querySelectorAll('[data-ann-scope]');
    scopes.forEach(function (scopeEl) {
      refreshScope(scopeEl);
    });
  }

  global.SpireAnnotator = {
    STORAGE_KEY: STORAGE_KEY,
    SCHEMA_VERSION: SCHEMA_VERSION,
    MAX_SCOPES: MAX_SCOPES,
    MAX_EXAM_SCOPES: MAX_EXAM_SCOPES,
    MAX_ANNS_PER_SCOPE: MAX_ANNS_PER_SCOPE,
    VALID_COLORS: VALID_COLORS,
    setStorageErrorHandler: setStorageErrorHandler,
    loadStore: loadStore,
    saveStore: saveStore,
    getAnnotations: getAnnotations,
    addAnnotation: addAnnotation,
    addAnnotationsBatch: addAnnotationsBatch,
    updateAnnotation: updateAnnotation,
    removeAnnotation: removeAnnotation,
    removeAnnotations: removeAnnotations,
    clearRange: clearRange,
    clearRangesBatch: clearRangesBatch,
    clearScope: clearScope,
    clearScopesByPrefix: clearScopesByPrefix,
    computeRenderSegments: computeRenderSegments,
    getOffsetWithinTextHost: getOffsetWithinTextHost,
    readSelectionContext: readSelectionContext,
    flushPendingNoteSave: flushPendingNoteSave,
    mountIn: mountIn,
    refreshScope: refreshScope,
    closeOverlays: closeOverlays
  };
})(window);
