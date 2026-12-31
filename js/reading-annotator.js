(function (global) {
  'use strict';

  const STORAGE_KEY = 'synonym_spire_reading_ann_v1';
  const SCHEMA_VERSION = 1;
  const MAX_SCOPES = 40;
  const MAX_ANNS_PER_SCOPE = 60;
  const MAX_NOTE_LEN = 600;
  const VALID_COLORS = ['yellow', 'mint', 'sky'];

  let storageErrorHandler = null;
  let lastWarnAt = 0;
  let globalListenersBound = false;

  // Floating overlay DOM refs (single shared instance per page, created lazily)
  let menuEl = null;
  let notePopoverEl = null;
  let activeSelection = null; // { scopeKey, blockId, start, end, quote, overlapIds, blockEl, scopeEl }
  let activeNoteCtx = null;   // { scopeKey, annId, scopeEl }
  let dragState = null;

  function setStorageErrorHandler(fn) {
    storageErrorHandler = typeof fn === 'function' ? fn : null;
  }

  function notifyStorageError(msg) {
    const now = Date.now();
    if (now - lastWarnAt <= 5000) return;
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

  /* ==================== Versioned Local Store (v1) ==================== */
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
      seen.add(k);
      order.push(k.slice(0, 120));
      base.scopes[k.slice(0, 120)] = cleanList;
    });
    // Keep most recent MAX_SCOPES scopes
    if (order.length > MAX_SCOPES) {
      const keep = order.slice(-MAX_SCOPES);
      const keepSet = new Set(keep);
      Object.keys(base.scopes).forEach(function (k) { if (!keepSet.has(k)) delete base.scopes[k]; });
      base.order = keep;
    } else {
      base.order = order;
    }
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

  function saveStore(st) {
    try {
      st.version = SCHEMA_VERSION;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(st));
      return { ok: true };
    } catch (e) {
      // Evict oldest scopes on quota pressure so active passage notes survive
      try {
        const compact = sanitizeStore(st);
        if (compact.order.length > 10) {
          const drop = compact.order.slice(0, compact.order.length - 10);
          drop.forEach(function (k) { delete compact.scopes[k]; });
          compact.order = compact.order.slice(-10);
        }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
        notifyStorageError('阅读划线与笔记存储接近上限，已自动精简较早篇目记录以保留当前笔记。');
        return { ok: true, compacted: true };
      } catch (e2) {
        notifyStorageError('阅读划线/笔记写入本地存储失败，请检查浏览器存储空间。');
        return { ok: false, error: (e2 && e2.message) || 'ann_save_failed' };
      }
    }
  }

  function touchScope(st, scopeKey) {
    st.order = (st.order || []).filter(function (k) { return k !== scopeKey; });
    if (st.scopes[scopeKey] && st.scopes[scopeKey].length) {
      st.order.push(scopeKey);
      while (st.order.length > MAX_SCOPES) {
        const oldest = st.order.shift();
        delete st.scopes[oldest];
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

  function addAnnotation(scopeKey, entry) {
    if (!scopeKey || !entry) return { ok: false };
    const clean = sanitizeAnnotation(Object.assign({ id: uid(), updatedAt: new Date().toISOString() }, entry));
    if (!clean) return { ok: false };
    const st = loadStore();
    const list = (st.scopes[scopeKey] || []).slice();

    // If adding a pure highlight (no note), merge overlapping/adjacent same-color pure highlights in the same block
    if (!clean.note) {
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
      if (merged.length >= MAX_ANNS_PER_SCOPE) {
        notifyStorageError('当前篇目高亮与笔记已达 ' + MAX_ANNS_PER_SCOPE + ' 条上限，请先清除部分旧标记。');
        return { ok: false, limitReached: true };
      }
      merged.push(cur);
      st.scopes[scopeKey] = merged;
      touchScope(st, scopeKey);
      const sr = saveStore(st);
      return { ok: sr.ok, annotation: cur, list: merged };
    }

    if (list.length >= MAX_ANNS_PER_SCOPE) {
      notifyStorageError('当前篇目高亮与笔记已达 ' + MAX_ANNS_PER_SCOPE + ' 条上限，请先清除部分旧标记。');
      return { ok: false, limitReached: true };
    }
    list.push(clean);
    st.scopes[scopeKey] = list;
    touchScope(st, scopeKey);
    const sr2 = saveStore(st);
    return { ok: sr2.ok, annotation: clean, list: list };
  }

  function updateAnnotation(scopeKey, annId, patch) {
    if (!scopeKey || !annId) return { ok: false };
    const st = loadStore();
    const list = st.scopes[scopeKey];
    if (!Array.isArray(list)) return { ok: false };
    const idx = list.findIndex(function (a) { return a.id === annId; });
    if (idx < 0) return { ok: false };
    const next = Object.assign({}, list[idx]);
    if (patch && typeof patch.note === 'string') next.note = patch.note.slice(0, MAX_NOTE_LEN);
    if (patch && VALID_COLORS.includes(patch.color)) next.color = patch.color;
    next.updatedAt = new Date().toISOString();
    list[idx] = sanitizeAnnotation(next) || list[idx];
    touchScope(st, scopeKey);
    const sr = saveStore(st);
    return { ok: sr.ok, annotation: list[idx], list: list.slice() };
  }

  function removeAnnotation(scopeKey, annId) {
    if (!scopeKey || !annId) return { ok: false };
    const st = loadStore();
    const list = st.scopes[scopeKey];
    if (!Array.isArray(list)) return { ok: false };
    const next = list.filter(function (a) { return a.id !== annId; });
    st.scopes[scopeKey] = next;
    touchScope(st, scopeKey);
    const sr = saveStore(st);
    return { ok: sr.ok, list: next };
  }

  function clearRange(scopeKey, blockId, start, end) {
    if (!scopeKey || !blockId || !(end > start)) return { ok: false };
    const st = loadStore();
    const list = st.scopes[scopeKey];
    if (!Array.isArray(list)) return { ok: false, list: [] };
    const next = [];
    let changed = false;
    list.forEach(function (a) {
      if (a.blockId !== blockId || a.end <= start || a.start >= end) {
        next.push(a);
        return;
      }
      changed = true;
      // Subtract [start, end) from [a.start, a.end) cleanly
      if (a.start < start) {
        next.push(Object.assign({}, a, {
          id: a.id,
          end: start,
          quote: a.quote.slice(0, Math.max(1, start - a.start)),
          updatedAt: new Date().toISOString()
        }));
      }
      if (a.end > end) {
        const cutOff = Math.max(0, end - a.start);
        next.push(Object.assign({}, a, {
          id: a.start < start ? uid() : a.id,
          start: end,
          quote: cutOff < a.quote.length ? a.quote.slice(cutOff) : a.quote,
          note: a.start < start ? '' : a.note, // Avoid duplicating note text across split halves
          updatedAt: new Date().toISOString()
        }));
      }
    });
    if (!changed) return { ok: true, changed: false, list: list.slice() };
    st.scopes[scopeKey] = next;
    touchScope(st, scopeKey);
    const sr = saveStore(st);
    return { ok: sr.ok, changed: true, list: next };
  }

  function clearScope(scopeKey) {
    if (!scopeKey) return { ok: false };
    const st = loadStore();
    delete st.scopes[scopeKey];
    st.order = (st.order || []).filter(function (k) { return k !== scopeKey; });
    return saveStore(st);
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
          if (!winner) winner = a;
          else if (Boolean(a.note) && !winner.note) winner = a;
          else if (Boolean(a.note) === Boolean(winner.note)) winner = a;
        }
      }
      const isNoteEnd = Boolean(winner && winner.note && e === winner.end);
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
        mark.setAttribute('title', '点击或右键可添加笔记 / 清除高亮');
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
    tip.textContent = '拖选文字可高亮 / 记笔记（支持右键菜单 · Alt+H / Alt+N）';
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
      const hasNotes = curAnns.some(function (a) { return a.note && a.note.trim(); });
      if (hasNotes && typeof window !== 'undefined' && typeof window.confirm === 'function') {
        if (!window.confirm('确定清除本篇全部高亮与笔记？此操作不可撤销。')) return;
      }
      clearScope(scopeKey);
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
          markEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        const rect = markEl ? markEl.getBoundingClientRect() : scopeEl.getBoundingClientRect();
        openNotePopover(scopeEl, scopeKey, a.id, rect.left + 12, rect.bottom + 8);
      });

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'ann-drawer-del';
      del.setAttribute('aria-label', '删除此条笔记');
      del.textContent = '✕';
      del.addEventListener('click', function () {
        removeAnnotation(scopeKey, a.id);
        if (activeNoteCtx && activeNoteCtx.annId === a.id) closeNotePopover();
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

  /* ==================== Selection Offset Resolution ==================== */
  function getOffsetWithinTextHost(textHost, targetNode, targetOffset) {
    if (!textHost || !targetNode) return -1;
    if (targetNode === textHost) {
      let acc = 0;
      const kids = textHost.childNodes;
      const lim = Math.min(targetOffset, kids.length);
      for (let i = 0; i < lim; i++) {
        const ch = kids[i];
        if (ch.nodeType === 1 && ch.classList && ch.classList.contains('ann-note-chip')) continue;
        acc += (ch.textContent || '').length;
      }
      return acc;
    }
    const walker = document.createTreeWalker(textHost, NodeFilter.SHOW_TEXT);
    let offset = 0;
    let node = walker.nextNode();
    while (node) {
      const parentBtn = node.parentElement && node.parentElement.closest ? node.parentElement.closest('.ann-note-chip') : null;
      if (!parentBtn) {
        if (node === targetNode) return offset + targetOffset;
        offset += (node.textContent || '').length;
      }
      node = walker.nextNode();
    }
    return -1;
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
    if (!blockStart || blockStart !== blockEnd) return null;
    const scopeEl = blockStart.closest('[data-ann-scope]');
    if (!scopeEl) return null;

    const textHost = blockStart.querySelector('.ann-text') || blockStart;
    if (!textHost.contains(range.startContainer) || !textHost.contains(range.endContainer)) return null;

    const rawStart = getOffsetWithinTextHost(textHost, range.startContainer, range.startOffset);
    const rawEnd = getOffsetWithinTextHost(textHost, range.endContainer, range.endOffset);
    if (rawStart < 0 || rawEnd <= rawStart) return null;

    const rawText = (textHost.dataset && typeof textHost.dataset.rawText === 'string') ? textHost.dataset.rawText : (textHost.textContent || '');
    // Trim leading/trailing whitespace from selection boundaries for crisp highlights
    let s = rawStart;
    let e = Math.min(rawEnd, rawText.length);
    while (s < e && /\s/.test(rawText[s])) s++;
    while (e > s && /\s/.test(rawText[e - 1])) e--;
    if (e <= s) return null;

    const scopeKey = scopeEl.getAttribute('data-ann-scope');
    const blockId = blockStart.getAttribute('data-ann-block');
    const existing = getAnnotations(scopeKey).filter(function (a) {
      return a.blockId === blockId && !(a.end <= s || a.start >= e);
    });
    const rect = range.getBoundingClientRect();
    return {
      scopeKey: scopeKey,
      blockId: blockId,
      start: s,
      end: e,
      quote: rawText.slice(s, e).slice(0, 180),
      overlapIds: existing.map(function (a) { return a.id; }),
      blockEl: blockStart,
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
    if (menuEl) hideOverlay(menuEl);
    activeSelection = null;
  }

  function openActionMenuForSelection(ctx, anchorX, anchorY, isContextMenu) {
    const el = ensureMenuEl();
    if (!el || !ctx) return;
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

    const doHighlight = function (color) {
      const cur = activeSelection;
      if (!cur) return;
      addAnnotation(cur.scopeKey, {
        blockId: cur.blockId, start: cur.start, end: cur.end, color: color || 'yellow', quote: cur.quote, note: ''
      });
      clearBrowserSelection();
      closeActionMenu();
      refreshScope(cur.scopeEl);
    };

    const doNote = function () {
      const cur = activeSelection;
      if (!cur) return;
      const rect = cur.rect;
      const scopeEl = cur.scopeEl;
      const scopeKey = cur.scopeKey;
      // Reuse an exact-range existing annotation if present instead of duplicating
      const exactExisting = getAnnotations(scopeKey).find(function (a) {
        return a.blockId === cur.blockId && a.start === cur.start && a.end === cur.end;
      });
      if (exactExisting) {
        clearBrowserSelection();
        closeActionMenu();
        openNotePopover(scopeEl, scopeKey, exactExisting.id, rect.left, rect.bottom + 8, !String(exactExisting.note || '').trim());
        return;
      }
      const res = addAnnotation(scopeKey, {
        blockId: cur.blockId, start: cur.start, end: cur.end, color: 'yellow', quote: cur.quote, note: ' '
      });
      clearBrowserSelection();
      closeActionMenu();
      refreshScope(scopeEl);
      if (res && res.ok && res.annotation) {
        openNotePopover(scopeEl, scopeKey, res.annotation.id, rect.left, rect.bottom + 8, true);
      }
    };

    // Official IELTS yellow Highlight button + compact color dots (mint / sky)
    el.appendChild(makeBtn('🖍 Highlight', 'is-hl-yellow', function () { doHighlight('yellow'); }));
    if (!isContextMenu) {
      const dotMint = document.createElement('button');
      dotMint.type = 'button';
      dotMint.className = 'ann-color-dot dot-mint';
      dotMint.title = '青绿高亮（区分定位词/观点）';
      dotMint.setAttribute('aria-label', '青绿高亮');
      dotMint.addEventListener('click', function () { doHighlight('mint'); });
      const dotSky = document.createElement('button');
      dotSky.type = 'button';
      dotSky.className = 'ann-color-dot dot-sky';
      dotSky.title = '天蓝高亮（区分专有名词/时间）';
      dotSky.setAttribute('aria-label', '天蓝高亮');
      dotSky.addEventListener('click', function () { doHighlight('sky'); });
      el.appendChild(dotMint);
      el.appendChild(dotSky);
    }

    el.appendChild(makeBtn('📝 Note', 'is-note-btn', doNote));

    if (ctx.overlapIds && ctx.overlapIds.length) {
      el.appendChild(makeBtn('✕ Clear', 'is-clear-btn', function () {
        const cur = activeSelection;
        if (!cur) return;
        clearRange(cur.scopeKey, cur.blockId, cur.start, cur.end);
        clearBrowserSelection();
        closeActionMenu();
        refreshScope(cur.scopeEl);
      }));
    }

    if (isContextMenu && getAnnotations(ctx.scopeKey).length > 0) {
      el.appendChild(makeBtn('清空全部 Clear all', 'is-clear-all-btn', function () {
        const cur = activeSelection;
        if (!cur) return;
        const hasNotes = getAnnotations(cur.scopeKey).some(function (a) { return a.note && a.note.trim(); });
        if (hasNotes && typeof window !== 'undefined' && typeof window.confirm === 'function') {
          if (!window.confirm('确定清除本篇全部高亮与笔记？此操作不可撤销。')) return;
        }
        clearScope(cur.scopeKey);
        clearBrowserSelection();
        closeOverlays();
        refreshScope(cur.scopeEl);
      }));
    }

    showOverlay(el);
    const w = el.offsetWidth || (isContextMenu ? 170 : 240);
    const h = el.offsetHeight || (isContextMenu ? 140 : 40);
    const pos = clampCoords(anchorX, anchorY, w, h);
    el.style.left = pos.left + 'px';
    el.style.top = pos.top + 'px';
  }

  function openContextMenuForMark(scopeEl, scopeKey, annId, clientX, clientY) {
    const el = ensureMenuEl();
    if (!el) return;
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
      openNotePopover(scopeEl, scopeKey, annId, clientX, clientY + 8, !hasNote);
    }));

    const colorRow = document.createElement('div');
    colorRow.className = 'ann-menu-colors';
    VALID_COLORS.forEach(function (cName) {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'ann-color-dot dot-' + cName + (ann.color === cName ? ' active' : '');
      dot.setAttribute('aria-label', '切换颜色：' + cName);
      dot.addEventListener('click', function () {
        updateAnnotation(scopeKey, annId, { color: cName });
        closeActionMenu();
        refreshScope(scopeEl);
      });
      colorRow.appendChild(dot);
    });
    el.appendChild(colorRow);

    el.appendChild(makeBtn('✕ 清除此条 (Clear)', 'is-clear-btn', function () {
      removeAnnotation(scopeKey, annId);
      if (activeNoteCtx && activeNoteCtx.annId === annId) closeNotePopover();
      closeActionMenu();
      refreshScope(scopeEl);
    }));

    el.appendChild(makeBtn('清空全部 (Clear all)', 'is-clear-all-btn', function () {
      const hasNotes = getAnnotations(scopeKey).some(function (a) { return a.note && a.note.trim(); });
      if (hasNotes && typeof window !== 'undefined' && typeof window.confirm === 'function') {
        if (!window.confirm('确定清除本篇全部高亮与笔记？此操作不可撤销。')) return;
      }
      clearScope(scopeKey);
      closeOverlays();
      refreshScope(scopeEl);
    }));

    showOverlay(el);
    const pos = clampCoords(clientX, clientY, el.offsetWidth || 180, el.offsetHeight || 165);
    el.style.left = pos.left + 'px';
    el.style.top = pos.top + 'px';
  }

  /* ==================== Draggable Official-Style IELTS Sticky Note ==================== */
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

    textarea.addEventListener('input', function () {
      if (!activeNoteCtx) return;
      const val = textarea.value;
      updateAnnotation(activeNoteCtx.scopeKey, activeNoteCtx.annId, { note: val });
      status.textContent = '已保存 · ' + val.length + '/' + MAX_NOTE_LEN;
      refreshScope(activeNoteCtx.scopeEl);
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
      const ctx = activeNoteCtx;
      removeAnnotation(ctx.scopeKey, ctx.annId);
      closeNotePopover();
      refreshScope(ctx.scopeEl);
    });

    document.body.appendChild(notePopoverEl);
    return notePopoverEl;
  }

  function openNotePopover(scopeEl, scopeKey, annId, x, y, isBrandNew) {
    const el = ensureNotePopoverEl();
    if (!el) return;
    const ann = getAnnotations(scopeKey).find(function (a) { return a.id === annId; });
    if (!ann) return;

    activeNoteCtx = { scopeKey: scopeKey, annId: annId, scopeEl: scopeEl, isBrandNew: Boolean(isBrandNew) };
    const qEl = el.querySelector('#stickyNoteQuote');
    const ta = el.querySelector('#stickyNoteTextarea');
    const stEl = el.querySelector('#stickyNoteStatus');
    if (qEl) qEl.textContent = '“' + (ann.quote || '选区文本') + '”';
    const cleanVal = String(ann.note || '').trim();
    if (ta) ta.value = cleanVal;
    if (stEl) stEl.textContent = cleanVal ? ('已保存 · ' + cleanVal.length + '/' + MAX_NOTE_LEN) : '自动保存';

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
      activeNoteCtx = null;
      // If user created a brand-new note and left it blank, downgrade cleanly to a pure highlight (remove placeholder space)
      const ann = getAnnotations(ctx.scopeKey).find(function (a) { return a.id === ctx.annId; });
      if (ann && !String(ann.note || '').trim()) {
        updateAnnotation(ctx.scopeKey, ctx.annId, { note: '' });
        refreshScope(ctx.scopeEl);
      }
    }
    if (notePopoverEl) hideOverlay(notePopoverEl);
    dragState = null;
  }

  function closeOverlays() {
    closeActionMenu();
    closeNotePopover();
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

    // 1) Drag-select text -> show compact IELTS Highlight / Note floating bar
    const handleSelectionEnd = function (e) {
      if (menuEl && menuEl.contains(e.target)) return;
      if (notePopoverEl && notePopoverEl.contains(e.target)) return;
      if (e.button === 2) return; // Right-click is handled by contextmenu
      setTimeout(function () {
        const ctx = readSelectionContext();
        if (!ctx) {
          closeActionMenu();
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

    // 2) Official IELTS CD Right-Click Context Menu on passage text OR existing <mark>
    document.addEventListener('contextmenu', function (e) {
      const target = e.target;
      if (!target || !target.closest) return;
      const scopeEl = target.closest('[data-ann-scope]');
      if (!scopeEl) return;
      const scopeKey = scopeEl.getAttribute('data-ann-scope');

      const selCtx = readSelectionContext();
      if (selCtx) {
        e.preventDefault();
        openActionMenuForSelection(selCtx, e.clientX, e.clientY, true);
        return;
      }
      const markEl = target.closest('mark.ielts-ann[data-ann-id]');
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
        const scopeEl = noteChip.closest('[data-ann-scope]');
        if (!scopeEl) return;
        const rect = noteChip.getBoundingClientRect();
        closeActionMenu();
        openNotePopover(scopeEl, scopeEl.getAttribute('data-ann-scope'), noteChip.getAttribute('data-open-ann-note'), rect.left, rect.bottom + 8, false);
        return;
      }

      // If user clicked directly on a highlighted <mark> without dragging a new selection:
      const selStr = (window.getSelection && window.getSelection().toString()) || '';
      if (!selStr.trim()) {
        const markEl = target.closest('mark.ielts-ann[data-ann-id]');
        if (markEl) {
          e.stopPropagation();
          const scopeEl = markEl.closest('[data-ann-scope]');
          if (!scopeEl) return;
          const scopeKey = scopeEl.getAttribute('data-ann-scope');
          const annId = markEl.getAttribute('data-ann-id');
          const rect = markEl.getBoundingClientRect();
          if (markEl.classList.contains('has-note')) {
            closeActionMenu();
            openNotePopover(scopeEl, scopeKey, annId, rect.left, rect.bottom + 8, false);
          } else {
            openContextMenuForMark(scopeEl, scopeKey, annId, rect.left, rect.bottom + 6);
          }
          return;
        }
        closeActionMenu();
      }
    });

    // 4) Keyboard shortcuts: Alt+H (Highlight), Alt+N (Note), Esc (dismiss overlay before app goBack!)
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        const menuOpen = Boolean(menuEl && !menuEl.hidden);
        const noteOpen = Boolean(notePopoverEl && !notePopoverEl.hidden);
        if (menuOpen || noteOpen) {
          e.preventDefault();
          e.stopImmediatePropagation();
          closeOverlays();
          return;
        }
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const k = String(e.key || '').toLowerCase();
        if (k === 'h' || k === 'n') {
          const ctx = readSelectionContext();
          if (!ctx) return;
          e.preventDefault();
          if (k === 'h') {
            addAnnotation(ctx.scopeKey, { blockId: ctx.blockId, start: ctx.start, end: ctx.end, color: 'yellow', quote: ctx.quote, note: '' });
            clearBrowserSelection();
            closeActionMenu();
            refreshScope(ctx.scopeEl);
          } else {
            const exactExisting = getAnnotations(ctx.scopeKey).find(function (a) {
              return a.blockId === ctx.blockId && a.start === ctx.start && a.end === ctx.end;
            });
            clearBrowserSelection();
            closeActionMenu();
            if (exactExisting) {
              openNotePopover(ctx.scopeEl, ctx.scopeKey, exactExisting.id, ctx.rect.left, ctx.rect.bottom + 8, !String(exactExisting.note || '').trim());
            } else {
              const res = addAnnotation(ctx.scopeKey, { blockId: ctx.blockId, start: ctx.start, end: ctx.end, color: 'yellow', quote: ctx.quote, note: ' ' });
              refreshScope(ctx.scopeEl);
              if (res && res.ok && res.annotation) {
                openNotePopover(ctx.scopeEl, ctx.scopeKey, res.annotation.id, ctx.rect.left, ctx.rect.bottom + 8, true);
              }
            }
          }
        }
      }
    }, true);
    // 5) Dismiss floating overlays cleanly on browser navigation
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('popstate', closeOverlays);
      window.addEventListener('hashchange', closeOverlays);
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
    VALID_COLORS: VALID_COLORS,
    setStorageErrorHandler: setStorageErrorHandler,
    loadStore: loadStore,
    saveStore: saveStore,
    getAnnotations: getAnnotations,
    addAnnotation: addAnnotation,
    updateAnnotation: updateAnnotation,
    removeAnnotation: removeAnnotation,
    clearRange: clearRange,
    clearScope: clearScope,
    computeRenderSegments: computeRenderSegments,
    mountIn: mountIn,
    refreshScope: refreshScope,
    closeOverlays: closeOverlays
  };
})(window);
