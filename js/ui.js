(function (global) {
  'use strict';

  const API = global.SpireAPI;
  const Sound = global.SpireSound;
  const Engine = global.SpireEngine;
  const Arena = global.SpireArena;

  const $ = function (id) { return document.getElementById(id); };

  const state = {
    view: 'title',
    run: null,
    combat: null,
    restNode: null,
    lootData: null,
    serverInfo: { server: false, agyInstalled: false, audioCount: 0, bookCount: 0, mistakeBookOk: false },
    libraryBooks: [],
    libTab: 'audio',
    libSelectedBook: 21,
    libSelectedTestPdfId: '',
    cambridgeTracks: [],
    codexTab: 'nemesis',
    waveAnimId: null,
    timerIntervalId: null,
    handlingPopstate: false,
    suppressPopCount: 0,
    currentRouteKey: '',
    currentRoute: { key: 'title', view: 'title', hash: '#home' },
    navStack: [],
    lastApiHost: '',
    lastApiProto: '',
    vocabLoadPromise: null
  };

  /* ==================== Unified Back-Bar, Breadcrumbs & History Stack ==================== */
  function hasActiveUntaggedFeedback() {
    const c = state.combat;
    return Boolean(c && c.turnResolved && c.feedback && !c.feedback.ok && c.feedback.attemptId && !c.feedback.selectedErrorTag);
  }
  function isErrorTagGateBlocked(targetView) {
    if (hasActiveUntaggedFeedback()) { showToast('请先为本题标注 1 个错因，再切换页面！'); return true; }
    if (targetView !== 'title' && Engine.getPendingErrorTags && Engine.getPendingErrorTags().length > 0) {
      showToast('还有 ' + Engine.getPendingErrorTags().length + ' 道遗留错题未标错因，请先在首页补标！');
      return true;
    }
    return false;
  }

  function closeAnn() { if (global.SpireAnnotator && global.SpireAnnotator.closeOverlays) global.SpireAnnotator.closeOverlays(); }
  function hasRealHistory() { return Boolean(global.history && typeof global.history.pushState === 'function' && typeof global.history.back === 'function'); }
  function safeHistory(method, stateObj, hash) { try { if (global.history && typeof global.history[method] === 'function') global.history[method](stateObj, '', hash || undefined); } catch (e) {} }
  function pushModalHistory(dialogId) {
    closeAnn(); if (state.handlingPopstate) return;
    const base = state.currentRoute || { key: state.currentRouteKey || 'title', view: state.view || 'title', hash: '#home' };
    safeHistory('pushState', Object.assign({ spire: true }, base, { modal: dialogId, parentRoute: base.key }), base.hash);
  }
  function handleDialogCloseCleanup(dialogId) {
    try {
      if (!state.handlingPopstate && hasRealHistory() && global.history.state && global.history.state.modal === dialogId) {
        state.suppressPopCount += 1;
        global.history.back();
      }
    } catch (e) {}
  }

  function syncRoute(routeInfo, replace) {
    if (!routeInfo || !routeInfo.key) return;
    if (routeInfo.key !== state.currentRouteKey) closeAnn();
    const prevKey = state.currentRouteKey;
    state.currentRouteKey = routeInfo.key;
    state.currentRoute = Object.assign({}, routeInfo);
    if (!state.handlingPopstate && routeInfo.key !== prevKey) {
      const payload = Object.assign({ spire: true }, routeInfo);
      if (replace || !prevKey) {
        if (state.navStack.length) state.navStack[state.navStack.length - 1] = routeInfo.key;
        else state.navStack.push(routeInfo.key);
        safeHistory('replaceState', payload, routeInfo.hash || '#home');
      } else {
        state.navStack.push(routeInfo.key);
        safeHistory('pushState', payload, routeInfo.hash || '#home');
      }
    }
    updateBackBar();
  }

  function getBackBarContext() {
    if (state.view === 'title' || state.view === 'daily') return null;
    if (state.view === 'daily_report') return { parentKey: 'title', backLabel: '返回首页', crumbs: [{ label: '首页', action: 'home' }, { label: '今日战报', current: true }] };
    if (state.view === 'mock') return { parentKey: 'title', backLabel: '返回首页', crumbs: [{ label: '首页', action: 'home' }, { label: '整套限时模考', current: true }] };
    if (state.view === 'timed_reading') return { parentKey: 'title', backLabel: '返回首页', crumbs: [{ label: '首页', action: 'home' }, { label: '阅读整篇 20 分钟限时', current: true }] };
    if (state.view === 'writing') return { parentKey: 'title', backLabel: '返回首页', crumbs: [{ label: '首页', action: 'home' }, { label: '丹青文试 · 限时写作', current: true }] };
    if (state.view === 'vocab') {
      const sub = (global.SpireVocabTrainer && global.SpireVocabTrainer.getSubTab) ? global.SpireVocabTrainer.getSubTab() : 'practice';
      return sub === 'browse'
        ? { parentKey: 'vocab:practice', backLabel: '返回听写', crumbs: [{ label: '首页', action: 'home' }, { label: '听写背词', action: 'vocab_practice' }, { label: '词表与错词本', current: true }] }
        : { parentKey: 'title', backLabel: '返回首页', crumbs: [{ label: '首页', action: 'home' }, { label: '听写背词', current: true }] };
    }
    if (state.view === 'combat' && state.run && state.run.isQuickPractice) {
      const modeName = (state.combat && Engine.ROOM_META[state.combat.mode] && Engine.ROOM_META[state.combat.mode].label) || '雅思题型';
      return { parentKey: 'title', backLabel: '返回首页', crumbs: [{ label: '首页', action: 'home' }, { label: '自由练习', action: 'home' }, { label: modeName, current: true }] };
    }
    if (state.view === 'map') return { parentKey: 'title', backLabel: '返回首页', crumbs: [{ label: '首页', action: 'home' }, { label: '5 关闯关', current: true }] };
    if (state.view === 'combat' || state.view === 'rest' || state.view === 'loot') {
      const floor = (state.combat && state.combat.node && state.combat.node.floor) || (state.view === 'rest' && state.restNode && state.restNode.floor) || (state.run && state.run.floor) || 1;
      const tail = state.view === 'rest' ? '灵泉休整' : (state.view === 'loot' ? '通关' : ((state.combat && Engine.ROOM_META[state.combat.mode]) ? Engine.ROOM_META[state.combat.mode].label : '试炼'));
      return { parentKey: 'map', backLabel: '返回路线图', crumbs: [{ label: '首页', action: 'home' }, { label: '5 关闯关', action: 'map' }, { label: '第 ' + floor + ' 关 · ' + tail, current: true }] };
    }
    if (state.view === 'end') return { parentKey: 'title', backLabel: '返回首页', crumbs: [{ label: '首页', action: 'home' }, { label: '5 关闯关', action: 'map' }, { label: '本局复盘', current: true }] };
    return { parentKey: 'title', backLabel: '返回首页', crumbs: [{ label: '首页', action: 'home' }] };
  }

  function updateBackBar() {
    const bar = $('subnavBackBar');
    if (!bar) return;
    const ctx = getBackBarContext();
    bar.hidden = !ctx;
    if (!ctx) return;
    if ($('globalBackLabel')) $('globalBackLabel').textContent = ctx.backLabel;
    const crumbEl = $('subnavBreadcrumb');
    if (!crumbEl) return;
    crumbEl.innerHTML = ctx.crumbs.map(function (item, idx) {
      const sep = idx > 0 ? '<span class="crumb-sep" aria-hidden="true">/</span>' : '';
      return item.current
        ? (sep + '<span class="crumb-current">' + Engine.escapeHtml(item.label) + '</span>')
        : (sep + '<button type="button" class="crumb-link" data-crumb-action="' + Engine.escapeHtml(item.action) + '">' + Engine.escapeHtml(item.label) + '</button>');
    }).join('');
    crumbEl.querySelectorAll('[data-crumb-action]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const act = btn.getAttribute('data-crumb-action');
        if (isErrorTagGateBlocked(act === 'home' ? 'title' : act)) return;
        Sound.SFX.click();
        if (act === 'home') renderTitle();
        else if (act === 'map') startClimbOrResume(false);
        else if (act === 'vocab_practice' && global.SpireVocabTrainer && global.SpireVocabTrainer.setSubTab) global.SpireVocabTrainer.setSubTab('practice');
      });
    });
  }

  function goBack() {
    const openDialog = document.querySelector('dialog.spire-dialog[open]');
    if (openDialog) { openDialog.close(); return true; }
    if (state.view === 'daily') { if (UI.requestExitFocus) UI.requestExitFocus(); return true; }
    if (state.view === 'title') return false;
    const ctx = getBackBarContext();
    const expectedParent = ctx ? ctx.parentKey : 'title';
    // Check error-cause gate FIRST so 0-HP defeat/victory never leaves stale untagged combat feedback deadlocking navigation!
    if (isErrorTagGateBlocked(expectedParent === 'title' ? 'title' : 'back')) return false;
    closeAnn(); Sound.SFX.click();
    if (state.view === 'combat' && state.run && !state.run.isQuickPractice) {
      if ((state.run.hp <= 0 || state.run.pendingDefeat) && UI.finishRun) { UI.finishRun(false); return true; }
      if (state.combat && state.combat.enemy && state.combat.enemy.hp <= 0 && UI.handleCombatVictory) { UI.handleCombatVictory(); return true; }
    }
    const prevStackKey = state.navStack.length >= 2 ? state.navStack[state.navStack.length - 2] : '';

    // Pop real browser history when previous stack frame matches logical parent (zero duplicate stack entries!)
    if (prevStackKey && prevStackKey === expectedParent && hasRealHistory() && global.history.state && global.history.state.spire) {
      global.history.back();
      return true;
    }

    if (state.view === 'vocab' && global.SpireVocabTrainer && global.SpireVocabTrainer.getSubTab && global.SpireVocabTrainer.getSubTab() === 'browse') {
      global.SpireVocabTrainer.setSubTab('practice', true);
      syncRoute({ key: 'vocab:practice', view: 'vocab', subTab: 'practice', hash: '#vocab' }, true);
      return true;
    }
    if ((state.view === 'combat' && state.run && !state.run.isQuickPractice) || state.view === 'rest' || state.view === 'loot') {
      if (state.run && (state.run.hp <= 0 || state.run.pendingDefeat) && UI.finishRun) { UI.finishRun(false); return true; }
      if (state.view === 'combat' && state.combat && state.combat.enemy && state.combat.enemy.hp <= 0 && UI.handleCombatVictory) { UI.handleCombatVictory(); return true; }
      if (UI.renderMap) UI.renderMap(true);
      return true;
    }
    renderTitle(true);
    return true;
  }

  function handlePopState(e) {
    if (state.suppressPopCount > 0) {
      state.suppressPopCount -= 1;
      return;
    }
    const openDialog = document.querySelector('dialog.spire-dialog[open]');
    if (openDialog) {
      state.handlingPopstate = true;
      openDialog.close();
      state.handlingPopstate = false;
      return;
    }
    const st = (e && e.state && e.state.spire) ? e.state : null;
    if (state.view === 'daily' && (!st || st.view !== 'daily')) {
      safeHistory('pushState', { spire: true, key: 'daily', view: 'daily', hash: '#daily' }, '#daily');
      const dp = global.SpireDiscipline && global.SpireDiscipline.loadState ? global.SpireDiscipline.loadState().todayPlan : null;
      if (dp && dp.pomoState === 'rest') showToast('强制 5 分钟呼吸休息期间不可后退跳过，如需结束请点下方「结束今日专注」');
      else if (UI.requestExitFocus) UI.requestExitFocus();
      return;
    }
    if (isErrorTagGateBlocked((st && st.view) ? st.view : 'title')) {
      safeHistory('pushState', Object.assign({ spire: true }, state.currentRoute), state.currentRoute.hash || '#home');
      return;
    }
    if (st && st.modal && (!st.parentRoute || st.parentRoute === state.currentRouteKey)) {
      safeHistory('replaceState', Object.assign({ spire: true }, state.currentRoute), state.currentRoute.hash || '#home');
      return;
    }
    if (state.navStack.length > 1) state.navStack.pop();
    const locHash = String((global.location && global.location.hash) || '').trim();
    if (!st && locHash && locHash !== '#home') {
      state.handlingPopstate = true;
      try { hydrateInitialRoute(); } finally { state.handlingPopstate = false; }
      return;
    }
    const targetKey = (st && st.key) ? st.key : 'title';
    if (targetKey === state.currentRouteKey) return;
    state.handlingPopstate = true;
    try {
      if (!st || st.view === 'title' || targetKey === 'title') { if (UI.leaveFocusChrome) UI.leaveFocusChrome(); renderTitle(); }
      else if (st.view === 'daily' && UI.openDailyFlow) UI.openDailyFlow(null, true, false);
      else if (st.view === 'daily_report' && UI.renderDailyReportView) UI.renderDailyReportView();
      else if (st.view === 'mock' && UI.openMockExam) UI.openMockExam(true);
      else if (st.view === 'timed_reading' && UI.openTimedReading) UI.openTimedReading(true);
      else if (st.view === 'writing' && UI.openWritingStudio) UI.openWritingStudio(true);
      else if (st.view === 'map' || st.view === 'stage') startClimbOrResume(false);
      else if (st.view === 'practice') startQuickPractice(st.mode || 'listening_dictation');
      else if (st.view === 'vocab') {
        const sub = st.subTab === 'browse' ? 'browse' : 'practice';
        if (state.view !== 'vocab') openVocabTrainer(true, sub);
        else if (global.SpireVocabTrainer && global.SpireVocabTrainer.setSubTab) global.SpireVocabTrainer.setSubTab(sub, true);
        syncRoute({ key: 'vocab:' + sub, view: 'vocab', subTab: sub, hash: sub === 'browse' ? '#vocab-browse' : '#vocab' }, true);
      } else renderTitle();
    } finally { state.handlingPopstate = false; }
  }
  function hydrateInitialRoute() {
    const hash = String((global.location && global.location.hash) || '').trim();
    if (hash && hash !== '#home' && isErrorTagGateBlocked('route')) { renderTitle(true); return; }
    if (hash === '#daily' && UI.openDailyFlow) { UI.openDailyFlow(null, true, false); return; }
    if (hash === '#daily-report' && UI.renderDailyReportView) { UI.renderDailyReportView(); return; }
    if (hash === '#mock' && UI.openMockExam) { UI.openMockExam(true); return; }
    if (hash === '#timed-reading' && UI.openTimedReading) { UI.openTimedReading(true); return; }
    if (hash === '#writing' && UI.openWritingStudio) { UI.openWritingStudio(true); return; }
    if (hash === '#vocab-browse') { openVocabTrainer(true, 'browse'); return; }
    if (hash === '#vocab') { openVocabTrainer(true, 'practice'); return; }
    if (hash === '#climb' || hash.indexOf('#climb-') === 0) { startClimbOrResume(false, true); return; }
    if (hash.indexOf('#practice-') === 0) { const mode = hash.slice('#practice-'.length); if (Engine.ROOM_META[mode] && !['elite', 'rest', 'boss'].includes(mode)) { startQuickPractice(mode, true); return; } }
    renderTitle(true);
  }

  /* ==================== Toast, HUD, Consent Banner, Timer & Wave ==================== */
  function showToast(message) {
    const host = $('toastHost'); if (!host) return;
    const el = document.createElement('div'); el.className = 'toast'; el.textContent = message;
    host.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 3200);
  }
  function updateConsentBanner() { const b = $('telemetryConsentBanner'); if (b) b.hidden = !(global.SpireTelemetry && global.SpireTelemetry.needsConsentPrompt()); }
  function isAiReady() { const cfg = API.loadConfig(); return Boolean(cfg.protocol === 'antigravity' ? state.serverInfo.agyInstalled : API.isReady(cfg)); }
  function updateApiStatusDot() { const dot = $('apiStatusDot'); if (dot) dot.classList.toggle('ready', isAiReady()); }
  function updateRealmHud() {
    const info = Engine.getRealmInfo(Engine.loadMeta().cultivationXp);
    if ($('hudRealmName')) $('hudRealmName').textContent = info.realm.name;
    if ($('hudRealmBar')) $('hudRealmBar').style.width = info.pct + '%';
    if ($('hudRealmXp')) $('hudRealmXp').textContent = info.isMax ? (info.xp + ' 修为 · 圆满') : (info.inStage + ' / ' + info.needInStage + ' 修为');
  }
  function awardCultivation(amount, showArenaFloat) {
    const res = Engine.gainCultivation(state.run, amount);
    updateRealmHud();
    if (showArenaFloat && res.gain > 0 && state.run && !state.run.isQuickPractice) Arena.triggerXpGain(res.gain);
    if (res.brokeThrough) {
      Sound.SFX.breakthrough();
      if (state.view === 'combat' && state.run && !state.run.isQuickPractice) Arena.triggerBreakthrough(res.realm.name);
      showToast('境界突破！晋升【' + res.realm.name + '】（' + res.realm.bandHint + '）');
    }
    return res;
  }

  function updateTopHud() {
    updateRealmHud();
    const hud = $('runHud'), r = state.run;
    const isQuick = Boolean(state.view === 'combat' && r && r.isQuickPractice);
    const isClimb = Boolean(state.view === 'map' || state.view === 'rest' || state.view === 'loot' || (state.view === 'combat' && r && !r.isQuickPractice));
    if ($('navHomeBtn')) $('navHomeBtn').classList.toggle('active', state.view === 'title');
    if ($('navPracticeBtn')) $('navPracticeBtn').classList.toggle('active', isQuick);
    if ($('navMapBtn')) $('navMapBtn').classList.toggle('active', isClimb);
    if ($('navVocabBtn')) $('navVocabBtn').classList.toggle('active', state.view === 'vocab');
    updateBackBar();
    if (!hud) return;
    if (!r || r.isQuickPractice || ['title', 'vocab', 'end', 'daily', 'daily_report', 'mock', 'timed_reading', 'writing'].includes(state.view)) { hud.hidden = true; return; }
    hud.hidden = false;
    const totalFloors = r.totalFloors || (r.map ? r.map.length : 5) || 5;
    const activeFloor = (state.combat && state.combat.node && state.combat.node.floor) || (state.view === 'rest' && state.restNode && state.restNode.floor) || r.floor || 0;
    if ($('hudFloor')) $('hudFloor').textContent = activeFloor + '/' + totalFloors;
    if ($('hudHp')) $('hudHp').textContent = r.hp + '/' + r.maxHp;
  }

  function stopRoundTimer() { if (state.timerIntervalId) { clearInterval(state.timerIntervalId); state.timerIntervalId = null; } }
  function startRoundTimer() {
    stopRoundTimer();
    const c = state.combat; if (!c) return;
    c.roundStartedAt = Date.now(); c.lastElapsedMs = 0; c.overtimeShieldTicks = 0; c.overtimeShieldTotal = 0;
    const updateTick = function () {
      const badge = $('questionTimerBadge'), curC = state.combat;
      if (!curC || curC.turnResolved) return;
      const sec = Math.floor((Date.now() - curC.roundStartedAt) / 1000), target = Engine.getTargetSec(curC.mode);
      if (!curC.isQuickPractice && Engine.isPacePressureActive(null, curC.enemy) && sec > target && curC.enemy && curC.enemy.hp > 0) {
        const wantedTicks = Math.min(3, 1 + Math.floor((sec - target - 1) / 15));
        while ((curC.overtimeShieldTicks || 0) < wantedTicks) {
          curC.overtimeShieldTicks = (curC.overtimeShieldTicks || 0) + 1;
          const gain = Engine.calcOvertimeShieldGain(curC.overtimeShieldTicks, curC.enemy.isBoss);
          if (gain > 0) {
            curC.enemy.shield = (curC.enemy.shield || 0) + gain;
            curC.overtimeShieldTotal = (curC.overtimeShieldTotal || 0) + gain;
            Sound.SFX.shield();
            if (UI.syncArena) UI.syncArena();
            showToast('超时提醒：' + curC.enemy.name + ' 凝聚 +' + gain + ' 护盾，先扫关键词再精读');
          }
        }
      }
      if (badge) {
        badge.textContent = '用时 ' + sec + 's / 建议 ' + target + 's' + (curC.overtimeShieldTotal > 0 ? (' · 敌盾+' + curC.overtimeShieldTotal) : '');
        badge.classList.toggle('overtime', sec > target);
      }
    };
    state.timerIntervalId = setInterval(updateTick, 500);
    setTimeout(updateTick, 20);
  }

  function getRoundElapsedMs() {
    const c = state.combat; if (!c || !c.roundStartedAt) return 0;
    c.lastElapsedMs = Math.max(200, Date.now() - c.roundStartedAt);
    return c.lastElapsedMs;
  }
  function renderTimerPillHtml(mode) {
    const c = state.combat, target = Engine.getTargetSec(mode);
    const sec = (c && c.turnResolved && c.lastElapsedMs) ? (c.lastElapsedMs / 1000).toFixed(1) : (c && c.roundStartedAt ? Math.floor((Date.now() - c.roundStartedAt) / 1000) : 0);
    const suffix = (c && c.overtimeShieldTotal > 0) ? (' · 敌盾+' + c.overtimeShieldTotal) : '';
    return '<span class="timer-pill' + (Number(sec) > target ? ' overtime' : '') + '" id="questionTimerBadge">用时 ' + sec + 's / 建议 ' + target + 's' + suffix + '</span>';
  }
  function buildEloMetricHtml(eloRes) {
    if (!eloRes) return '';
    const delta = Number.isFinite(eloRes.playerDelta) ? eloRes.playerDelta : (Number(eloRes.delta) || 0);
    const bandText = (eloRes.bandAfter != null && eloRes.bandAfter !== '') ? String(eloRes.bandAfter) : '待测';
    return '<div class="elo-metric-strip"><span class="elo-chip">耗时 ' + ((Number(eloRes.timeMs) || 0) / 1000).toFixed(1) + 's' + (eloRes.overtime ? '（超时）' : '') + '</span><span class="elo-chip">估分 ' + Engine.escapeHtml(bandText) + '</span><span class="elo-chip ' + (delta >= 0 ? 'up' : 'down') + '">能力分 ' + eloRes.playerBefore + ' → ' + eloRes.playerAfter + ' (' + (delta >= 0 ? '+' : '') + delta + ')</span><span class="elo-chip">题难分 ' + eloRes.itemBefore + ' → ' + eloRes.itemAfter + '</span></div>';
  }
  function stopWaveAnim() { if (state.waveAnimId) { cancelAnimationFrame(state.waveAnimId); state.waveAnimId = null; } }
  function startWaveAnim(canvasId) {
    stopWaveAnim(); const canvas = $(canvasId); if (!canvas) return;
    const ctx = canvas.getContext('2d'); let phase = 0;
    function draw() {
      const w = canvas.width = canvas.clientWidth || 240, h = canvas.height = 42, speaking = Sound.isSpeaking(), bars = 32, step = w / bars;
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < bars; i++) {
        const amp = speaking ? (0.28 + 0.66 * Math.abs(Math.sin(phase * 0.12 + i * 0.48) * Math.cos(phase * 0.05 + i * 0.21))) : 0.15;
        const barH = Math.max(4, amp * (h - 8));
        ctx.fillStyle = speaking ? '#148f77' : 'rgba(77,108,102,0.28)';
        ctx.fillRect(i * step + 2, (h - barH) / 2, Math.max(2, step - 4), barH);
      }
      phase++; state.waveAnimId = requestAnimationFrame(draw);
    }
    draw();
  }

  /* ==================== Launchers & Clean Home Screen ==================== */
  function loadScriptOnce(src) {
    return new Promise(function (resolve, reject) {
      const s = document.createElement('script'); s.src = src; s.async = false;
      s.onload = resolve; s.onerror = function () { reject(new Error('载入模块失败：' + src)); };
      (document.body || document.head || document.documentElement).appendChild(s);
    });
  }
  function ensureVocabModules() {
    if (global.SpireVocabTrainer && Array.isArray(global.SpireVocabBank)) return Promise.resolve();
    if (!state.vocabLoadPromise) {
      state.vocabLoadPromise = (Array.isArray(global.SpireVocabBank) ? Promise.resolve() : loadScriptOnce('js/vocab-bank.js'))
        .then(function () { return global.SpireVocabTrainer ? Promise.resolve() : loadScriptOnce('js/vocab-trainer.js'); })
        .catch(function (err) { state.vocabLoadPromise = null; throw err; });
    }
    return state.vocabLoadPromise;
  }
  function getCachedVocabStats() {
    if (global.SpireVocabTrainer) return global.SpireVocabTrainer.getStats();
    try { const p = JSON.parse(localStorage.getItem('synonym_spire_vocab_v1') || '{}'); return { totalWords: 1616, masteredCount: Object.keys((p && p.mastered) || {}).length }; } catch (e) { return { totalWords: 1616, masteredCount: 0 }; }
  }

  function openVocabTrainer(replaceHistory, initialSubTab) {
    if (isErrorTagGateBlocked('vocab')) { if (state.view !== 'title' && !hasActiveUntaggedFeedback()) renderTitle(true); return; }
    if (UI.leaveFocusChrome) UI.leaveFocusChrome();
    if (UI.cancelPendingAi) UI.cancelPendingAi();
    Sound.stopSpeech(); stopWaveAnim(); stopRoundTimer(); Arena.detach();
    const wantTab = initialSubTab === 'browse' ? 'browse' : 'practice';
    state.view = 'vocab'; state.combat = null;
    updateTopHud();
    syncRoute({ key: 'vocab:' + wantTab, view: 'vocab', subTab: wantTab, hash: wantTab === 'browse' ? '#vocab-browse' : '#vocab' }, Boolean(replaceHistory));
    const mountNow = function () {
      if (state.view !== 'vocab' || !global.SpireVocabTrainer) return;
      global.SpireVocabTrainer.mount($('stage'), {
        awardCultivation: function (xp) { awardCultivation(xp, false); },
        showToast: showToast,
        onExit: renderTitle,
        onSubTabChange: function (tabName) { syncRoute({ key: 'vocab:' + tabName, view: 'vocab', subTab: tabName, hash: tabName === 'browse' ? '#vocab-browse' : '#vocab' }, false); }
      });
      if (wantTab === 'browse' && global.SpireVocabTrainer.setSubTab) global.SpireVocabTrainer.setSubTab('browse', true);
      updateBackBar();
    };
    if (global.SpireVocabTrainer) { mountNow(); return; }
    $('stage').innerHTML = '<div class="room-center"><section class="room-sheet"><h2>正在按需载入 1616 核心词库…</h2><p class="room-lead">首次进入听写模块自动加载，后续切换零延迟。</p></section></div>';
    ensureVocabModules().then(mountNow).catch(function () {
      if (state.view !== 'vocab') return;
      $('stage').innerHTML = '<div class="room-center"><section class="room-sheet"><h2>词库加载失败</h2><p class="room-lead">请检查网络后重试。</p><button type="button" class="primary-btn" id="retryVocabLoadBtn">重新加载</button></section></div>';
      if ($('retryVocabLoadBtn')) $('retryVocabLoadBtn').addEventListener('click', function () { openVocabTrainer(true, wantTab); });
    });
  }

  function startClimbOrResume(forceNew, replaceHistory) {
    if (isErrorTagGateBlocked('map')) { if (state.view !== 'title' && !hasActiveUntaggedFeedback()) renderTitle(true); return; }
    if (UI.leaveFocusChrome) UI.leaveFocusChrome();
    if (UI.cancelPendingAi) UI.cancelPendingAi();
    if (!forceNew && state.run && !state.run.isQuickPractice && (state.run.hp <= 0 || state.run.pendingDefeat)) { if (UI.finishRun) { UI.finishRun(false); return; } }
    const saved = Engine.loadRun();
    state.run = (!forceNew && saved && saved.status === 'map' && Array.isArray(saved.map) && saved.map.length === 5) ? saved : Engine.createNewRun('balanced');
    UI.renderMap(Boolean(replaceHistory));
  }

  function startQuickPractice(mode, replaceHistory) {
    if (isErrorTagGateBlocked('practice')) { if (state.view !== 'title' && !hasActiveUntaggedFeedback()) renderTitle(true); return; }
    if (UI.leaveFocusChrome) UI.leaveFocusChrome();
    const cleanMode = Engine.ROOM_META[mode] ? mode : 'listening_dictation';
    state.run = Engine.createQuickPracticeRun(cleanMode);
    if (UI.startQuickPracticeView) UI.startQuickPracticeView(cleanMode, Boolean(replaceHistory));
  }

  const QUICK_MODES_LISTENING = [
    { id: 'listening_dictation',  name: '听力填空', desc: '听语音拼写关键词，攻克单复数与数字陷阱' },
    { id: 'listening_distractor', name: '听力干扰', desc: '识别对话改口与转折词，选出最终正确项' },
    { id: 'listening_map',        name: '听力地图', desc: '跟随方位指引，在平面图上点选正确地点' }
  ];

  const QUICK_MODES_READING = [
    { id: 'reading_tfng',    name: '阅读 T/F/NG', desc: '对照原文判断正误，练习区分 FALSE 与 NOT GIVEN' },
    { id: 'reading_synonym', name: '同义替换',    desc: '快速连线题干与原文的剑雅高频同义表达' },
    { id: 'reading_heading', name: '段落主旨',    desc: '抓段落核心句，匹配最准确的标题（Headings）' },
    { id: 'reading_summary', name: '摘要填空',    desc: '完成原文摘要填空与段落信息定位匹配' }
  ];

  function renderTitle(replaceHistory) {
    closeAnn(); if (UI.leaveFocusChrome) UI.leaveFocusChrome();
    if (UI.cancelPendingAi) UI.cancelPendingAi();
    if (global.SpireVocabTrainer) global.SpireVocabTrainer.unmount();
    Sound.stopSpeech(); stopWaveAnim(); stopRoundTimer(); Arena.detach();
    state.view = 'title'; state.combat = null; updateTopHud();
    syncRoute({ key: 'title', view: 'title', hash: '#home' }, Boolean(replaceHistory));

    const meta = Engine.loadMeta(), savedRun = Engine.loadRun();
    const hasSaved5 = Boolean(savedRun && savedRun.status === 'map' && Array.isArray(savedRun.map) && savedRun.map.length === 5);
    const rInfo = Engine.getRealmInfo(meta.cultivationXp);
    const totalAnswered = (meta.listeningTotal || 0) + (meta.readingTotal || 0), vocabStats = getCachedVocabStats();
    const renderModeBtn = function (m, skillCls) {
      return '<button type="button" class="quick-mode-tile ' + skillCls + '" data-quick-mode="' + m.id + '"><span class="qm-name">' + Engine.escapeHtml(m.name) + '</span><span class="qm-desc">' + Engine.escapeHtml(m.desc) + '</span></button>';
    };
    const climbBtnText = hasSaved5 ? ('继续 5 关闯关（第 ' + (savedRun.floor || 1) + '/5 关）') : '开始 5 关闯关';
    const dailyHeroHtml = (global.SpireDailyView && global.SpireDailyView.buildDailyHomeHeroHtml)
      ? global.SpireDailyView.buildDailyHomeHeroHtml()
      : '<header class="home-hero"><h1 class="title-h1">词境飞升</h1><p class="title-sub">国风雅思听读训练：答对真题即可出剑退敌、积累修为，答错自动记入错题本并定位弱项。</p></header>';

    $('stage').innerHTML =
      '<section class="title-stage"><div class="home-shell">' +
        dailyHeroHtml +
        '<details class="home-tools-drawer">' +
          '<summary class="home-tools-summary"><span>自主练习工具箱（自由选 7 题型 · 5 关闯关 · 1616 词听写）</span><span class="muted-note">展开自选</span></summary>' +
          '<div class="home-tools-body">' +
            '<section class="home-block" aria-labelledby="quickPracticeHeading">' +
              '<div class="home-block-head"><h2 id="quickPracticeHeading">自由选题直练</h2><span class="muted-note">点选任意雅思题型，1 秒直接做题</span></div>' +
              '<div class="quick-group-label">雅思听力（3 类）</div><div class="quick-mode-grid cols-3">' + QUICK_MODES_LISTENING.map(function (m) { return renderModeBtn(m, 'skill-l'); }).join('') + '</div>' +
              '<div class="quick-group-label" style="margin-top:14px;">雅思阅读（4 类）</div><div class="quick-mode-grid cols-4">' + QUICK_MODES_READING.map(function (m) { return renderModeBtn(m, 'skill-r'); }).join('') + '</div>' +
            '</section>' +
            '<div class="home-feature-row">' +
              '<section class="home-block home-feature-card"><h2>整套听读限时模考</h2><p class="home-feature-desc">周六固定模考日推荐：听力+阅读严格限时整套作答，自动按模考 Band 校准七维 Elo。</p><div class="home-card-actions"><button type="button" class="primary-btn" id="openMockFromTitleBtn">进入整套限时模考</button></div></section>' +
              '<section class="home-block home-feature-card"><h2>阅读整篇限时（20 分钟/篇）</h2><p class="home-feature-desc">20 分钟整篇四题型限时测验，精准统计各题型正确率与耗时，自动优先排最弱题型。</p><div class="home-card-actions"><button type="button" class="primary-btn" id="openTimedReadFromTitleBtn">开始 20 分钟整篇限时</button></div></section>' +
            '</div>' +
            '<div class="home-feature-row">' +
              '<section class="home-block home-feature-card"><h2>丹青文试 · Task 1/2 限时写作与强制重修</h2><p class="home-feature-desc">20/40 分钟限时写作 → AI 官方四项打分与逐句改错 → 强制重写问题段，记录历次版本与分数曲线。</p><div class="home-card-actions"><button type="button" class="primary-btn" id="openWritingFromTitleBtn">进入限时写作台</button></div></section>' +
              '<section class="home-block home-feature-card"><h2>5 关闯关 & 1616 核心词听写</h2><p class="home-feature-desc">5 关快节奏斩妖闯关，或按 SM-2 与听力高频场景听写核心词（已掌握 ' + vocabStats.masteredCount + ' / ' + vocabStats.totalWords + ' 词）。</p><div class="home-card-actions"><button type="button" class="primary-btn" id="startRunBtn">' + Engine.escapeHtml(climbBtnText) + '</button>' + (hasSaved5 ? '<button type="button" class="ghost-btn" id="restartRunBtn">重新开局</button>' : '') + '<button type="button" class="ghost-btn" id="openVocabFromTitleBtn">听写背词</button></div></section>' +
            '</div>' +
          '</div>' +
        '</details>' +
        '<footer class="home-status-bar"><span>当前修为：<strong>' + Engine.escapeHtml(rInfo.realm.name) + '</strong>（' + rInfo.xp + ' 修为） · 累计已答 ' + totalAnswered + ' 题 · 待复习错题 ' + meta.nemesisPool.length + ' 题</span><button type="button" class="text-link-btn" id="homeOpenCodexBtn">查看错题本、自律周复盘与七维诊断 →</button></footer>' +
      '</div></section>';

    if (global.SpireDailyView && global.SpireDailyView.bindDailyHomeEvents) global.SpireDailyView.bindDailyHomeEvents();
    document.querySelectorAll('[data-quick-mode]').forEach(function (btn) { btn.addEventListener('click', function () { Sound.SFX.click(); startQuickPractice(btn.getAttribute('data-quick-mode')); }); });
    if ($('openMockFromTitleBtn') && UI.openMockExam) $('openMockFromTitleBtn').addEventListener('click', function () { Sound.SFX.click(); UI.openMockExam(false); });
    if ($('openTimedReadFromTitleBtn') && UI.openTimedReading) $('openTimedReadFromTitleBtn').addEventListener('click', function () { Sound.SFX.click(); UI.openTimedReading(false); });
    if ($('openWritingFromTitleBtn') && UI.openWritingStudio) $('openWritingFromTitleBtn').addEventListener('click', function () { Sound.SFX.click(); UI.openWritingStudio(false); });
    $('startRunBtn').addEventListener('click', function () { Sound.SFX.click(); startClimbOrResume(false); });
    if ($('restartRunBtn')) $('restartRunBtn').addEventListener('click', function () { Sound.SFX.click(); startClimbOrResume(true); });
    $('openVocabFromTitleBtn').addEventListener('click', function () { Sound.SFX.click(); openVocabTrainer(); });
    $('homeOpenCodexBtn').addEventListener('click', function () { Sound.SFX.click(); UI.openCodexDialog('analytics'); });
  }

  /* ==================== Optional API Settings Dialog (Hardened) ==================== */
  function refreshApiUrlWarning() {
    const warn = $('apiUrlWarn'); if (!warn) return;
    const checked = document.querySelector('input[name="protocol"]:checked');
    const proto = checked ? checked.value : 'gemini';
    if (proto === 'antigravity') { warn.hidden = true; return; }
    const check = API.validateBaseUrl($('apiBaseUrlInput').value, proto);
    if (!check.ok) { warn.hidden = false; warn.className = 'api-url-warn bad'; warn.textContent = '⚠ ' + check.error; }
    else if (!check.trusted) { warn.hidden = false; warn.className = 'api-url-warn'; warn.textContent = '⚠ 注意：' + check.host + ' 是自定义第三方接口域名，保存后你的 API Key 将直接发往该地址，请务必确认其可信。'; }
    else warn.hidden = true;
  }

  function openApiDialog() {
    const dlg = $('apiDialog'), cfg = API.loadConfig();
    const isWeb = API.isStaticWebMode && API.isStaticWebMode();
    const activeProto = (isWeb && cfg.protocol === 'antigravity') ? 'gemini' : cfg.protocol;
    $('geminiModelPresets').innerHTML = API.GEMINI_MODELS.map(function (m) { return '<option value="' + m.value + '">' + Engine.escapeHtml(m.label) + '</option>'; }).join('');
    $('agyModelSelect').innerHTML = API.AGY_MODELS.map(function (m) { return '<option value="' + m.value + '">' + Engine.escapeHtml(m.label) + '</option>'; }).join('');
    document.querySelectorAll('input[name="protocol"]').forEach(function (r) { const w = r.closest('.seg-opt'); if (r.value === 'antigravity' && w) w.hidden = isWeb; r.checked = (r.value === activeProto); });
    $('apiKeyInput').value = cfg.apiKey; $('apiBaseUrlInput').value = cfg.baseUrl; $('apiModelInput').value = cfg.model;
    if ($('apiSessionOnlyCheck')) $('apiSessionOnlyCheck').checked = cfg.sessionOnlyKey !== false;
    $('agyModelSelect').value = cfg.agyModel || ''; $('targetBandSelect').value = cfg.targetBand || '6.5';
    $('customTopicInput').value = cfg.customTopic || ''; $('autoAiRoomsCheck').checked = Boolean(cfg.autoAiRooms);
    $('apiTestMsg').hidden = true; state.lastApiProto = activeProto; state.lastApiHost = API.validateBaseUrl(cfg.baseUrl, activeProto).host || '';
    syncProtocolFields(activeProto, false); refreshApiUrlWarning();
    if (dlg && !dlg.open) { pushModalHistory('apiDialog'); dlg.showModal(); }
  }

  function syncProtocolFields(proto, isUserSwitch) {
    const isAgy = proto === 'antigravity';
    $('apiKeyFields').hidden = isAgy; $('agyBridgeFields').hidden = !isAgy;
    if (isUserSwitch && proto !== state.lastApiProto && $('apiKeyInput').value) {
      $('apiKeyInput').value = '';
      showToast('已切换接入协议并自动清空 API Key，请填入对应平台的新 Key');
    }
    state.lastApiProto = proto;
    if (isAgy) {
      $('agyBridgeStatus').textContent = state.serverInfo.agyInstalled ? ('本地 Antigravity CLI 桥接已就绪（' + (state.serverInfo.version || '已安装') + '）。') : '未检测到本地 agy 命令，请切换 Gemini 或 OpenAI 兼容接口。';
    } else if (proto === 'gemini') {
      if (!$('apiBaseUrlInput').value || /openai|deepseek/i.test($('apiBaseUrlInput').value)) $('apiBaseUrlInput').value = 'https://generativelanguage.googleapis.com';
      if (!$('apiModelInput').value || /gpt|deepseek/i.test($('apiModelInput').value)) $('apiModelInput').value = 'gemini-helium';
    } else if (proto === 'openai') {
      if (!$('apiBaseUrlInput').value || /googleapis/i.test($('apiBaseUrlInput').value)) $('apiBaseUrlInput').value = 'https://api.deepseek.com';
      if (!$('apiModelInput').value || /^gemini/i.test($('apiModelInput').value)) $('apiModelInput').value = 'deepseek-chat';
    }
    state.lastApiHost = API.validateBaseUrl($('apiBaseUrlInput').value, proto).host || '';
    refreshApiUrlWarning();
  }

  function readApiForm() {
    const checked = document.querySelector('input[name="protocol"]:checked');
    return { protocol: checked ? checked.value : 'gemini', apiKey: $('apiKeyInput').value.trim(), sessionOnlyKey: $('apiSessionOnlyCheck') ? $('apiSessionOnlyCheck').checked : true, baseUrl: $('apiBaseUrlInput').value.trim(), model: $('apiModelInput').value.trim(), agyModel: $('agyModelSelect').value, targetBand: $('targetBandSelect').value, customTopic: $('customTopicInput').value.trim() || '学术随机', autoAiRooms: $('autoAiRoomsCheck').checked };
  }

  /* ==================== Global Shell Wiring & Bootstrap ==================== */
  function bindGlobalEvents() {
    $('brandHomeBtn').addEventListener('click', function () { if (isErrorTagGateBlocked('title')) return; Sound.SFX.click(); renderTitle(); });
    if ($('navHomeBtn')) $('navHomeBtn').addEventListener('click', function () { if (isErrorTagGateBlocked('title')) return; Sound.SFX.click(); renderTitle(); });
    if ($('globalBackBtn')) $('globalBackBtn').addEventListener('click', function () { goBack(); });
    if ($('navPracticeBtn')) $('navPracticeBtn').addEventListener('click', function () { Sound.SFX.click(); startQuickPractice((state.combat && state.combat.mode) || 'listening_dictation'); });
    if ($('navMapBtn')) $('navMapBtn').addEventListener('click', function () { Sound.SFX.click(); startClimbOrResume(false); });
    if ($('navVocabBtn')) $('navVocabBtn').addEventListener('click', function () { Sound.SFX.click(); openVocabTrainer(); });
    $('navCodexBtn').addEventListener('click', function () { closeAnn(); Sound.SFX.click(); UI.openCodexDialog(); });
    if ($('navAudioBtn')) $('navAudioBtn').addEventListener('click', function () { closeAnn(); Sound.SFX.click(); UI.openLibraryDialog(); });
    $('navApiBtn').addEventListener('click', function () { closeAnn(); Sound.SFX.click(); openApiDialog(); });
    $('navMuteBtn').addEventListener('click', function () { const m = Sound.setMuted(!Sound.isMuted()); $('navMuteBtn').textContent = m ? '🔇' : '🔊'; showToast(m ? '音效已静音' : '音效已开启'); });
    if ($('consentAcceptBtn')) $('consentAcceptBtn').addEventListener('click', function () { if (global.SpireTelemetry) global.SpireTelemetry.setConsent('granted'); updateConsentBanner(); showToast('已同意匿名课题统计，随时可在「错题与报告」关闭或删除'); });
    if ($('consentDeclineBtn')) $('consentDeclineBtn').addEventListener('click', function () { if (global.SpireTelemetry) global.SpireTelemetry.setConsent('declined'); updateConsentBanner(); showToast('已设为仅本地使用，不会向云端上报任何数据'); });
    document.querySelectorAll('[data-close-dialog]').forEach(function (btn) { btn.addEventListener('click', function () { const dlg = $(btn.getAttribute('data-close-dialog')); if (dlg) dlg.close(); }); });
    document.querySelectorAll('dialog.spire-dialog').forEach(function (dlg) {
      dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
      dlg.addEventListener('close', function () { handleDialogCloseCleanup(dlg.id); });
    });
    if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('popstate', handlePopState);
    document.querySelectorAll('input[name="protocol"]').forEach(function (r) { r.addEventListener('change', function () { syncProtocolFields(r.value, true); }); });
    $('apiBaseUrlInput').addEventListener('input', refreshApiUrlWarning);
    $('apiBaseUrlInput').addEventListener('change', function () {
      const checked = document.querySelector('input[name="protocol"]:checked'), proto = checked ? checked.value : 'gemini';
      const nextHost = API.validateBaseUrl($('apiBaseUrlInput').value, proto).host || '';
      if (state.lastApiHost && nextHost && nextHost !== state.lastApiHost && $('apiKeyInput').value) { $('apiKeyInput').value = ''; showToast('检测到接口域名变更为 ' + nextHost + '，已清空原 API Key 防误发'); }
      state.lastApiHost = nextHost; refreshApiUrlWarning();
    });
    $('toggleKeyVisBtn').addEventListener('click', function () { const inp = $('apiKeyInput'), h = inp.type === 'password'; inp.type = h ? 'text' : 'password'; $('toggleKeyVisBtn').textContent = h ? '隐藏' : '显示'; });
    if ($('clearApiKeyBtn')) $('clearApiKeyBtn').addEventListener('click', function () { API.clearApiKey(); $('apiKeyInput').value = ''; $('autoAiRoomsCheck').checked = false; updateApiStatusDot(); showToast('已清除浏览器中的 API Key'); if (state.view === 'combat' && UI.renderCombatBody) UI.renderCombatBody(); });
    $('testApiBtn').addEventListener('click', async function () {
      const msg = $('apiTestMsg'); msg.hidden = false; msg.className = 'api-test-msg'; msg.textContent = '正在测试连通性…';
      try { await API.testConnection(readApiForm()); msg.className = 'api-test-msg ok'; msg.textContent = '接口已接通！刷题时可随时调用 AI 生成新题。'; }
      catch (err) { msg.className = 'api-test-msg bad'; msg.textContent = '连接失败：' + err.message; }
    });
    $('apiForm').addEventListener('submit', function (e) {
      e.preventDefault();
      try { API.saveConfig(readApiForm()); updateApiStatusDot(); $('apiDialog').close(); showToast('AI 扩展配置已保存'); if (state.view === 'combat' && UI.renderCombatBody) UI.renderCombatBody(); }
      catch (err) { const msg = $('apiTestMsg'); msg.hidden = false; msg.className = 'api-test-msg bad'; msg.textContent = err.message; }
    });
    if (UI.bindCodexEvents) UI.bindCodexEvents();
    if (UI.bindLibraryEvents) UI.bindLibraryEvents();
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (document.querySelector('dialog.spire-dialog[open]')) return;
        const active = document.activeElement, tag = active && active.tagName ? active.tagName.toLowerCase() : '';
        if (tag === 'input' || tag === 'textarea' || tag === 'select') { if (typeof active.blur === 'function') active.blur(); return; }
        if (state.view !== 'title') { e.preventDefault(); goBack(); return; }
      }
      if (UI.handleCombatKeydown) UI.handleCombatKeydown(e);
    });
  }

  async function init() {
    if (Engine.setStorageErrorHandler) Engine.setStorageErrorHandler(showToast);
    if (global.SpireSRS && global.SpireSRS.setStorageErrorHandler) global.SpireSRS.setStorageErrorHandler(showToast);
    if (global.SpireDiscipline && global.SpireDiscipline.setStorageErrorHandler) global.SpireDiscipline.setStorageErrorHandler(showToast);
    if (global.SpireWriting && global.SpireWriting.setStorageErrorHandler) global.SpireWriting.setStorageErrorHandler(showToast);
    if (global.SpireDailyView && global.SpireDailyView.bindGlobalDailyDialogEvents) global.SpireDailyView.bindGlobalDailyDialogEvents();
    if (global.SpireExamView && global.SpireExamView.bindGlobalExamEvents) global.SpireExamView.bindGlobalExamEvents();
    if (global.SpireTelemetry) global.SpireTelemetry.init();
    if (API.isStaticWebMode && API.isStaticWebMode()) {
      if ($('syncNotebookBtn')) $('syncNotebookBtn').hidden = true;
      if ($('navAudioBtn')) $('navAudioBtn').hidden = true;
    }
    Sound.onSpeakingChange(function (playing) { if (UI.syncAudioButtons) UI.syncAudioButtons(playing); });
    bindGlobalEvents(); hydrateInitialRoute(); updateConsentBanner();
    state.serverInfo = await API.checkServerHealth();
    Sound.setServerTts(state.serverInfo.ttsReady, state.serverInfo.ttsVoice);
    if (state.serverInfo.server && state.serverInfo.audioCount > 0) {
      API.fetchCambridgeAudioList().then(function (tracks) {
        state.cambridgeTracks = tracks || [];
        Sound.setAvailableAudioIds(state.cambridgeTracks.map(function (t) { return t.id; }));
      }).catch(function () {});
    }
    updateApiStatusDot();
    const cfg = API.loadConfig();
    if (!cfg.apiKey && state.serverInfo.agyInstalled && !localStorage.getItem('synonym_spire_api_cfg_v1')) {
      API.saveConfig({ protocol: 'antigravity' }); updateApiStatusDot();
    }
  }

  const UI = {
    $: $, state: state, showToast: showToast, updateConsentBanner: updateConsentBanner,
    isAiReady: isAiReady, updateApiStatusDot: updateApiStatusDot, updateRealmHud: updateRealmHud,
    awardCultivation: awardCultivation, updateTopHud: updateTopHud,
    syncRoute: syncRoute, pushModalHistory: pushModalHistory, handlePopState: handlePopState, updateBackBar: updateBackBar, goBack: goBack,
    hydrateInitialRoute: hydrateInitialRoute, hasActiveUntaggedFeedback: hasActiveUntaggedFeedback, isErrorTagGateBlocked: isErrorTagGateBlocked,
    stopRoundTimer: stopRoundTimer, startRoundTimer: startRoundTimer, getRoundElapsedMs: getRoundElapsedMs,
    renderTimerPillHtml: renderTimerPillHtml, buildEloMetricHtml: buildEloMetricHtml,
    stopWaveAnim: stopWaveAnim, startWaveAnim: startWaveAnim,
    openVocabTrainer: openVocabTrainer, startClimbOrResume: startClimbOrResume,
    startQuickPractice: startQuickPractice, renderTitle: renderTitle, openApiDialog: openApiDialog
  };

  global.SpireUI = UI;
  document.addEventListener('DOMContentLoaded', init);
})(window);
