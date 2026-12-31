(function (global) {
  'use strict';

  const UI = global.SpireUI;
  const API = global.SpireAPI;
  const Sound = global.SpireSound;
  const Engine = global.SpireEngine;
  const Arena = global.SpireArena;
  if (!UI) return;

  const $ = UI.$;
  const state = UI.state;

  let aiRequestSeq = 0;
  let activeAiAbort = null;

  function cancelPendingAi() {
    aiRequestSeq += 1;
    if (activeAiAbort) {
      try { activeAiAbort.abort(); } catch (e) {}
      activeAiAbort = null;
    }
    if (state.combat) state.combat.loadingAi = false;
  }

  const ALL_PRACTICE_MODES = [
    { id: 'listening_dictation',  label: '听力填空', skill: 'listening' },
    { id: 'listening_distractor', label: '听力干扰', skill: 'listening' },
    { id: 'listening_map',        label: '听力地图', skill: 'listening' },
    { id: 'reading_tfng',         label: '阅读 T/F/NG', skill: 'reading' },
    { id: 'reading_synonym',      label: '同义替换', skill: 'reading' },
    { id: 'reading_heading',      label: '段落主旨', skill: 'reading' },
    { id: 'reading_summary',      label: '摘要填空', skill: 'reading' }
  ];

  /* ==================== Launchers: 5-Stage Climb Combat & Quick Practice ==================== */
  function startQuickPracticeView(mode, replaceHistory) {
    cancelPendingAi();
    if (global.SpireVocabTrainer) global.SpireVocabTrainer.unmount();
    Sound.stopSpeech();
    UI.stopWaveAnim();
    UI.stopRoundTimer();
    Arena.detach();

    const cleanMode = Engine.ROOM_META[mode] ? mode : 'listening_dictation';
    if (!state.run || !state.run.isQuickPractice) {
      state.run = Engine.createQuickPracticeRun(cleanMode);
    }
    state.run.practiceMode = cleanMode;
    Engine.advanceReviewSeq();

    state.view = 'combat';
    state.combat = {
      isQuickPractice: true,
      isDailyTask: false,
      node: null,
      enemy: { id: 'practice', name: '自由练习', hp: 999, maxHp: 999, shield: 0, atk: 0, isBoss: false, isElite: false },
      mode: cleanMode,
      item: null,
      subIndex: 0,
      turnIndex: 0,
      consecutiveMisses: 0,
      seenNemesisKeys: [],
      roundStartedAt: Date.now(),
      lastElapsedMs: 0,
      usedHintThisRound: false,
      usedAiReroll: false,
      usedAiInNode: false,
      revealedTranscriptThisRound: false,
      intent: null,
      turnResolved: false,
      advancing: false,
      victoryHandled: false,
      feedback: null,
      loadingAi: false,
      usedSlowThisTurn: false,
      blindMode: true,
      forceTtsFallback: false,
      speakingLineIdx: -1,
      turnSignalFlashed: false,
      pinnedSentenceIdx: null,
      lensHintIdx: null,
      lensHintPara: null,
      lensHintNote: '',
      eliminatedOptions: [],
      eliminatedPins: [],
      synonymState: null,
      dictationHintRevealed: false,
      aiDiagnosisText: '',
      aiDiagnosing: false
    };

    UI.updateTopHud();
    if (UI.syncRoute) UI.syncRoute({ key: 'practice:' + cleanMode, view: 'practice', mode: cleanMode, hash: '#practice-' + cleanMode }, Boolean(replaceHistory));
    $('stage').innerHTML = '<div class="combat-wrap quick-practice-wrap" id="combatWrap"><div id="combatBody"></div></div>';
    loadNextRoundItem(false);
  }

  function mountDailyCombatQuestion(mode, seg, forcedSrsCard, restoredSnapshot) {
    cancelPendingAi();
    Sound.stopSpeech();
    UI.stopWaveAnim();
    UI.stopRoundTimer();

    const cleanMode = Engine.ROOM_META[mode] ? mode : 'listening_dictation';
    if (!state.run || !state.run.isDailyTaskRun) {
      state.run = Engine.createQuickPracticeRun(cleanMode);
      state.run.isDailyTaskRun = true;
      state.run.seenDailyNemesisKeys = [];
      if (!Array.isArray(state.run.usedIds)) state.run.usedIds = [];
      if (global.SpireDiscipline && global.SpireDiscipline.getTodayEarnedKeys) {
        const earned = global.SpireDiscipline.getTodayEarnedKeys();
        earned.forEach(function (k) {
          const parts = String(k).split(':');
          const idPart = (parts.length > 1 ? parts.slice(1).join(':') : k).split('#')[0];
          if (idPart && !state.run.usedIds.includes(idPart)) state.run.usedIds.push(idPart);
        });
      }
    }
    if (!Array.isArray(state.run.usedIds)) state.run.usedIds = [];
    state.run.practiceMode = cleanMode;
    Engine.advanceReviewSeq();

    state.view = 'daily';
    state.combat = {
      isQuickPractice: true,
      isDailyTask: true,
      dailySegId: seg ? seg.id : 'review',
      dailySegNote: seg && seg.note ? seg.note : '',
      dailyResolution: null,
      node: null,
      enemy: { id: 'daily', name: '今日修行', hp: 999, maxHp: 999, shield: 0, atk: 0, isBoss: false, isElite: false },
      mode: cleanMode,
      item: null,
      subIndex: 0,
      turnIndex: 0,
      consecutiveMisses: 0,
      seenNemesisKeys: state.run.seenDailyNemesisKeys || [],
      roundStartedAt: Date.now(),
      lastElapsedMs: 0,
      usedHintThisRound: false,
      usedAiReroll: false,
      usedAiInNode: false,
      revealedTranscriptThisRound: false,
      intent: null,
      turnResolved: false,
      advancing: false,
      victoryHandled: false,
      feedback: null,
      loadingAi: false,
      usedSlowThisTurn: false,
      blindMode: true,
      forceTtsFallback: false,
      speakingLineIdx: -1,
      turnSignalFlashed: false,
      pinnedSentenceIdx: null,
      lensHintIdx: null,
      lensHintPara: null,
      lensHintNote: '',
      eliminatedOptions: [],
      eliminatedPins: [],
      synonymState: null,
      dictationHintRevealed: false,
      aiDiagnosisText: '',
      aiDiagnosing: false
    };

    if (restoredSnapshot && Engine.resolveBankItem) {
      const restored = Engine.resolveBankItem(restoredSnapshot.mode, restoredSnapshot.itemId, restoredSnapshot.parentId, restoredSnapshot.subIndex);
      if (restored) {
        if (restoredSnapshot.isNemesisRevenge) restored.isNemesisRevenge = true;
        applyEncounterItem(restored);
        return;
      }
    }
    if (forcedSrsCard && Engine.resolveBankItem) {
      const resolved = Engine.resolveBankItem(forcedSrsCard.mode, forcedSrsCard.itemId, forcedSrsCard.parentId, forcedSrsCard.subIndex);
      if (resolved) {
        resolved.isNemesisRevenge = true;
        applyEncounterItem(resolved);
        return;
      }
    }
    const preferNemesis = Boolean(seg && (seg.id === 'review' || seg.id === 'min10'));
    const pickOpts = { excludeNemesisKeys: state.combat.seenNemesisKeys };
    applyEncounterItem(Engine.pickFromBank(state.run, cleanMode, preferNemesis, pickOpts));
  }

  function saveEnemySnapshot(run, node, enemy) {
    if (!run || run.isQuickPractice || !node || !enemy) return;
    node.enemyState = {
      id: enemy.id,
      name: enemy.name,
      subtitle: enemy.subtitle || '',
      portrait: enemy.portrait || '',
      icon: enemy.icon || 'rune',
      isBoss: Boolean(enemy.isBoss),
      isElite: Boolean(enemy.isElite),
      combatMode: enemy.combatMode,
      phases: Array.isArray(enemy.phases) ? enemy.phases.slice() : undefined,
      phaseIndex: Number(enemy.phaseIndex) || 0,
      maxHp: enemy.maxHp,
      hp: enemy.hp,
      shield: enemy.shield || 0,
      atk: enemy.atk,
      tribulationScale: enemy.tribulationScale || 1,
      vulnerable: 0,
      pattern: Array.isArray(enemy.pattern) ? enemy.pattern.slice() : ['attack', 'attack', 'heavy'],
      badge: enemy.badge || ''
    };
  }

  function startCombat(node) {
    cancelPendingAi();
    if (global.SpireVocabTrainer) global.SpireVocabTrainer.unmount();
    const run = state.run;
    if (!run || run.hp <= 0 || run.pendingDefeat) { finishRun(false); return; }
    Engine.advanceReviewSeq();
    // Resume persisted enemy HP/phase if returning to an in-progress node (prevents retreat-reset XP farming)
    const resumed = Boolean(node && node.enemyState && Number.isFinite(node.enemyState.hp) && node.enemyState.hp > 0);
    const enemy = resumed ? Object.assign({}, node.enemyState) : Engine.buildEnemyForNode(run, node);
    run.lockedNodeId = node.id;
    run.shield = 0;
    const activeMode = enemy.isBoss
      ? ((enemy.phases && enemy.phases[enemy.phaseIndex || 0]) || enemy.phases[0])
      : enemy.combatMode;

    state.view = 'combat';
    state.combat = {
      isQuickPractice: false,
      isDailyTask: false,
      node: node,
      enemy: enemy,
      mode: activeMode,
      item: null,
      subIndex: 0,
      turnIndex: 0,
      consecutiveMisses: 0,
      seenNemesisKeys: [],
      roundStartedAt: Date.now(),
      lastElapsedMs: 0,
      usedHintThisRound: false,
      usedAiReroll: false,
      usedAiInNode: false,
      revealedTranscriptThisRound: false,
      intent: Engine.computeEnemyIntent(enemy, 0),
      turnResolved: false,
      advancing: false,
      victoryHandled: false,
      feedback: null,
      loadingAi: false,
      usedSlowThisTurn: false,
      blindMode: true,
      forceTtsFallback: false,
      speakingLineIdx: -1,
      turnSignalFlashed: false,
      pinnedSentenceIdx: null,
      lensHintIdx: null,
      lensHintPara: null,
      lensHintNote: '',
      eliminatedOptions: [],
      eliminatedPins: [],
      synonymState: null,
      dictationHintRevealed: false,
      aiDiagnosisText: '',
      aiDiagnosing: false
    };

    saveEnemySnapshot(run, node, enemy);
    Engine.saveRun(run);
    UI.updateTopHud();
    if (UI.syncRoute) UI.syncRoute({ key: 'stage:' + (node.floor || 1), view: 'stage', hash: '#climb-stage-' + (node.floor || 1) }, false);

    $('stage').innerHTML =
      '<div class="combat-wrap" id="combatWrap">' +
        '<section class="arena-stage-shell arena-compact">' +
          '<canvas id="battleStageCanvas" class="arena-canvas"></canvas>' +
          '<div class="arena-top-strip" id="arenaTopStrip"></div>' +
        '</section>' +
        '<div id="combatBody"></div>' +
      '</div>';

    Arena.attach($('battleStageCanvas'));
    syncArena();
    loadNextRoundItem(false);
  }

  function syncArena() {
    const c = state.combat;
    const r = state.run;
    if (!c || !r || c.isQuickPractice) return;
    const realm = Engine.getRealmInfo(Engine.loadMeta().cultivationXp).realm;

    Arena.syncState({
      heroName: r.archetypeName || '词境修行者', heroRealm: realm.name,
      heroHp: r.hp, heroMaxHp: r.maxHp, heroShield: r.shield || 0,
      heroCombo: r.combo, heroWeak: 0, heroBuffCount: 0,
      enemyIcon: c.enemy.icon || 'rune', enemyName: c.enemy.name, enemyBadge: c.enemy.badge,
      enemyHp: c.enemy.hp, enemyMaxHp: c.enemy.maxHp, enemyShield: c.enemy.shield || 0,
      enemyVuln: 0, enemyIsBoss: c.enemy.isBoss, enemyIsElite: c.enemy.isElite,
      intent: c.intent
    });

    const strip = $('arenaTopStrip');
    if (strip) {
      const modeInfo = Engine.ROOM_META[c.mode] || { label: c.mode };
      const displayFloor = (c.node && c.node.floor) || (r.floor + 1) || 1;
      const dots = c.enemy.isBoss
        ? '<span class="boss-phase-dots">' + c.enemy.phases.map(function (_, i) {
            return '<span class="phase-dot ' + (i < c.enemy.phaseIndex ? 'done' : (i === c.enemy.phaseIndex ? 'active' : '')) + '"></span>';
          }).join('') + '</span>'
        : '';
      strip.innerHTML = '<span>第 ' + displayFloor + '/5 关 · ' + Engine.escapeHtml(modeInfo.label) + '</span>' + dots;
    }
  }

  function applyHintReveal(c) {
    if (!c.item) return;
    c.usedHintThisRound = true;
    if (c.mode === 'reading_tfng') {
      const claim = c.item.claims[c.subIndex];
      c.lensHintIdx = claim.evidenceIdx || null;
      c.lensHintNote = claim.evidenceIdx
        ? ('线索提示：请重点精读左侧第 [' + claim.evidenceIdx + '] 句。')
        : '线索提示：原文未直接提及该比较或事实，注意 NOT GIVEN。';
    } else if (c.mode === 'reading_synonym' && c.synonymState) {
      c.synonymState.usedHint = true;
      const remaining = c.synonymState.pairs.find(function (p) { return !c.synonymState.matchedIds.includes(p.idx); });
      if (remaining) {
        c.synonymState.matchedIds.push(remaining.idx);
        Engine.recordParaphrase(remaining.stem, remaining.match, c.item.topic);
        Sound.SFX.shatter(c.synonymState.matchedIds.length);
        if (!c.isQuickPractice) Arena.triggerShieldBreak();
        UI.showToast('已提示一组：' + remaining.stem + ' ↔ ' + remaining.match);
        if (c.synonymState.matchedIds.length >= c.synonymState.pairs.length) { completeSynonymSweep(); return; }
      }
    } else if (c.mode === 'listening_distractor' || c.mode === 'reading_heading') {
      const wrongs = c.item.options.map(function (_, i) { return i; }).filter(function (i) { return i !== c.item.correctIndex && !c.eliminatedOptions.includes(i); });
      if (wrongs.length) { c.eliminatedOptions.push(Engine.pickRandom(wrongs)); UI.showToast('线索提示：已排除 1 个干扰选项'); }
    } else if (c.mode === 'listening_map') {
      const m = c.item.missions[c.subIndex];
      const wrongs = c.item.pins.map(function (p) { return p.id; }).filter(function (id) { return id !== m.correctPin && !c.eliminatedPins.includes(id); });
      c.eliminatedPins = c.eliminatedPins.concat(Engine.shuffle(wrongs).slice(0, 2));
      UI.showToast('线索提示：已排除 2 个错误坐标');
    } else if (c.mode === 'listening_dictation') {
      const ans = c.item.displayAnswer;
      c.dictationHintRevealed = true;
      c.lensHintNote = '提示：首尾字母 ' + ans[0] + ' … ' + ans[ans.length - 1] + '（共 ' + ans.length + ' 字符）· ' + c.item.hint;
    } else if (c.mode === 'reading_summary') {
      const task = (c.item.tasks || [])[c.subIndex] || (c.item.tasks || [])[0];
      if (!task) return;
      c.lensHintPara = task.evidencePara || null;
      if (c.item.subtype === 'para_match' && Array.isArray(task.options)) {
        const wrongs = task.options.map(function (_, i) { return i; }).filter(function (i) { return i !== task.correctIndex && !c.eliminatedOptions.includes(i); });
        if (wrongs.length) c.eliminatedOptions.push(Engine.pickRandom(wrongs));
        c.lensHintNote = '线索提示：已排除 1 个干扰段落，聚焦「' + (task.stemTerm || '') + '」';
      } else {
        const ans = String(task.displayAnswer || '');
        c.lensHintNote = '线索提示：请精读 [' + (task.evidencePara || 'A') + '] 段' + (ans ? ('（首字母 ' + ans[0] + '，共 ' + ans.length + ' 字母）') : '');
      }
    }
  }

  function loadNextRoundItem(forceAi) {
    const c = state.combat;
    const run = state.run;
    if (!c) return;
    if (global.SpireAnnotator && global.SpireAnnotator.closeOverlays) global.SpireAnnotator.closeOverlays();

    if (!c.isQuickPractice && c.enemy.isBoss) {
      const hpRatio = c.enemy.hp / c.enemy.maxHp;
      const phases = c.enemy.phases || ['listening_distractor', 'reading_tfng'];
      const targetPhase = phases.length <= 2
        ? (hpRatio <= 0.52 ? 1 : 0)
        : (hpRatio <= 0.34 ? 2 : (hpRatio <= 0.67 ? 1 : 0));
      if (targetPhase !== c.enemy.phaseIndex && phases[targetPhase]) {
        c.enemy.phaseIndex = targetPhase;
        c.mode = phases[targetPhase];
        if (UI.updateBackBar) UI.updateBackBar();
        UI.showToast('终极关切换至第 ' + (targetPhase + 1) + ' 阶段：' + Engine.ROOM_META[c.mode].label);
      }
    }

    c.turnResolved = false; c.advancing = false; c.feedback = null; c.usedSlowThisTurn = false;
    c.usedHintThisRound = false; c.usedAiReroll = Boolean(forceAi); c.revealedTranscriptThisRound = false; c.forceTtsFallback = false;
    c.speakingLineIdx = -1; c.turnSignalFlashed = false;
    c.pinnedSentenceIdx = null; c.lensHintIdx = null; c.lensHintPara = null; c.lensHintNote = '';
    c.eliminatedOptions = []; c.eliminatedPins = [];
    c.dictationHintRevealed = false; c.aiDiagnosisText = ''; c.aiDiagnosing = false;

    if (!c.isQuickPractice && c.enemy.isElite && !forceAi) {
      const dueCur = Engine.getDueNemeses(c.mode, c.seenNemesisKeys, false);
      if (!dueCur.length) {
        const dueOther = Engine.getDueNemeses(null, c.seenNemesisKeys, false);
        if (dueOther.length) {
          c.mode = dueOther[0].nem.mode;
          c.enemy.badge = '错题复仇 · ' + Engine.ROOM_META[c.mode].short;
        }
      }
    }

    cancelPendingAi();
    const pickOpts = { excludeNemesisKeys: c.seenNemesisKeys };
    const cfg = API.loadConfig();
    const canAi = !c.isDailyTask && c.mode !== 'listening_map' && UI.isAiReady();
    const isAutoAi = Boolean(!c.isDailyTask && !forceAi && cfg.autoAiRooms && canAi);
    // Policy: Both manual AI reroll (forceAi) and automatic AI generation (autoAiRooms) are treated identically
    // (usedAiReroll = true -> 0 XP & excluded from daily progress) so enabling autoAiRooms cannot farm infinite XP.
    c.usedAiReroll = Boolean(forceAi || isAutoAi);
    if (!c.isDailyTask && (forceAi || isAutoAi)) {
      const reqSeq = ++aiRequestSeq;
      const reqMode = c.mode;
      const ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      activeAiAbort = ac;
      c.loadingAi = true;
      UI.stopRoundTimer();
      syncArena();
      renderCombatBody();
      const weakWords = Engine.loadMeta().nemesisPool.map(function (m) { return m.correctAnswer; }).filter(Boolean);
      API.generateEncounter(reqMode, {
        band: cfg.targetBand,
        topic: cfg.customTopic,
        weakWords: weakWords,
        signal: ac ? ac.signal : undefined
      })
        .then(function (aiItem) {
          if (state.view !== 'combat' || state.combat !== c || reqSeq !== aiRequestSeq || c.mode !== reqMode) return;
          if (activeAiAbort === ac) activeAiAbort = null;
          c.loadingAi = false;
          c.usedAiReroll = true;
          applyEncounterItem(aiItem);
          UI.showToast('AI 已生成新题（Band ' + (aiItem.band || cfg.targetBand) + '，AI 生成题供拓展练习不发修为）');
        })
        .catch(function (err) {
          if (state.view !== 'combat' || state.combat !== c || reqSeq !== aiRequestSeq || c.mode !== reqMode) return;
          if (activeAiAbort === ac) activeAiAbort = null;
          c.loadingAi = false;
          if (err && err.name === 'AbortError') return;
          if (!forceAi) c.usedAiReroll = false; // Fell back cleanly to built-in static bank
          UI.showToast('AI 出题失败，已切换内置精编题库：' + (err && err.message ? err.message : '网络异常'));
          applyEncounterItem(Engine.pickFromBank(run, c.mode, !c.isQuickPractice && c.enemy.isElite, pickOpts));
        });
      return;
    }

    applyEncounterItem(Engine.pickFromBank(run, c.mode, !c.isQuickPractice && c.enemy.isElite, pickOpts));
  }

  function applyEncounterItem(item) {
    const c = state.combat;
    c.item = item;
    c.subIndex = (item && typeof item.initialSubIndex === 'number') ? item.initialSubIndex : 0;
    c.usedHintThisRound = false;
    if (item && item.nemesisKey && !c.seenNemesisKeys.includes(item.nemesisKey)) {
      c.seenNemesisKeys.push(item.nemesisKey);
    }
    if (c.isDailyTask && item && item.id && global.SpireDiscipline && global.SpireDiscipline.saveActiveQuestionSnapshot) {
      const subModes = ['reading_tfng', 'listening_map', 'reading_summary'];
      const snapItemId = subModes.includes(c.mode) ? (item.id + '#' + c.subIndex) : item.id;
      global.SpireDiscipline.saveActiveQuestionSnapshot({
        kind: 'combat',
        mode: c.mode,
        itemId: snapItemId,
        parentId: item.id,
        subIndex: c.subIndex,
        isNemesisRevenge: Boolean(item.isNemesisRevenge)
      });
    }

    if (c.mode === 'reading_synonym') {
      const pairs = (item.pairs || []).map(function (p, i) { return { idx: i, stem: p.stem, match: p.match, note: p.note || '' }; });
      c.synonymState = { pairs: pairs, rightOrder: Engine.shuffle(pairs.map(function (p) { return p.idx; })), matchedIds: [], selectedLeft: null, selectedRight: null, wrongFlash: null, mistakes: 0, usedHint: false };
    } else {
      c.synonymState = null;
    }

    UI.startRoundTimer();
    syncArena();
    renderCombatBody();
    if (c.mode === 'listening_dictation' || c.mode === 'listening_distractor' || c.mode === 'listening_map') {
      setTimeout(function () { if (state.combat === c && !c.turnResolved) playCurrentCombatAudio(0.96, true); }, 240);
    }
  }

  /* ==================== Combat Audio & Authentic Cambridge MP3 Clips ==================== */
  function syncAudioButtons(playing) {
    const btn = $('playAudioBtn');
    if (!btn || !state.combat) return;
    if (playing) {
      btn.textContent = '⏹ 停止播放';
    } else {
      const m = state.combat.mode;
      btn.textContent = m === 'listening_distractor' ? '▶ 播放对话' : (m === 'listening_map' ? '▶ 播放方位指引' : '▶ 播放音频');
    }
  }

  function formatClipSec(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  function hasRealClipForItem(item) {
    return Boolean(item && item.audioId && typeof item.startSec === 'number' && typeof item.endSec === 'number' && Sound.hasAudioClip(item.audioId));
  }

  function renderAudioSourceBadge(item, forceTts) {
    if (hasRealClipForItem(item) && !forceTts) {
      const spanText = formatClipSec(item.startSec) + '–' + formatClipSec(item.endSec);
      const label = (item.accentLabel || '剑雅原声切片') + ' · ' + spanText;
      return '<span class="audio-source-pill real">🎧 ' + Engine.escapeHtml(label) + '</span>';
    }
    return '';
  }

  async function playCurrentCombatAudio(rate, isAuto) {
    const c = state.combat;
    if (!c || !c.item) return;
    const speed = rate || 0.96;

    const handleBlocked = function () {
      if (isAuto) UI.showToast('请点击「▶ 播放音频」开始收听');
    };
    const handleErr = function () {
      UI.showToast('语音播放异常，请检查浏览器音量或切换文本查看');
    };

    const useRealClip = hasRealClipForItem(c.item) && !c.forceTtsFallback;

    if (c.mode === 'listening_dictation') {
      UI.startWaveAnim('combatWaveCanvas');
      if (useRealClip) {
        const ok = await Sound.speakClip(c.item.audioId, c.item.startSec, c.item.endSec, { rate: speed, onAutoplayBlocked: handleBlocked });
        if (ok) return;
      }
      Sound.speakText(c.item.spoken, { rate: speed, onAutoplayBlocked: handleBlocked, onError: handleErr });
    } else if (c.mode === 'listening_map') {
      Sound.speakText((c.item.missions[c.subIndex] || c.item.missions[0]).spoken, { rate: speed, onAutoplayBlocked: handleBlocked, onError: handleErr });
      UI.startWaveAnim('combatWaveCanvas');
    } else if (c.mode === 'listening_distractor') {
      c.speakingLineIdx = 0; c.turnSignalFlashed = false;
      UI.startWaveAnim('combatWaveCanvas');
      const onLineStart = function (idx) {
        if (state.combat !== c) return;
        c.speakingLineIdx = idx;
        highlightDialogueLine(idx);
      };
      const onComplete = function () { if (state.combat === c) { c.speakingLineIdx = -1; highlightDialogueLine(-1); } };

      if (useRealClip) {
        const ok = await Sound.speakClip(c.item.audioId, c.item.startSec, c.item.endSec, {
          rate: speed, lines: c.item.lines, onAutoplayBlocked: handleBlocked, onLineStart: onLineStart, onComplete: onComplete
        });
        if (ok) return;
      }
      Sound.speakDialogue(c.item.lines, { rate: speed, onAutoplayBlocked: handleBlocked, onError: handleErr, onLineStart: onLineStart, onComplete: onComplete });
    }
  }

  function highlightDialogueLine(activeIdx) {
    document.querySelectorAll('.dialogue-line').forEach(function (el, i) {
      el.classList.toggle('speaking', i === activeIdx);
    });
  }

  /* ==================== Outcome & Damage Resolution ==================== */
  function dealDamageToEnemy(baseDamage, options) {
    const opts = options || {};
    const run = state.run;
    const c = state.combat;
    const isListening = c.mode.startsWith('listening');

    run.combo += 1;
    c.consecutiveMisses = 0;
    if (run.combo > run.maxCombo) run.maxCombo = run.combo;

    let xpGain = opts.singleHitOnly ? 6 : (opts.isCrit ? 18 : 12);

    if (opts.itemId) {
      const nem = Engine.progressNemesis(c.mode, opts.itemId, {
        usedHint: Boolean(c.usedHintThisRound || c.dictationHintRevealed),
        overtime: Boolean(c.overtimeShieldTotal > 0),
        timeMs: c.lastElapsedMs || 0
      });
      if (nem.wasNemesis) {
        run.runStats.nemesisDefeated += 1;
        xpGain += 8;
        const srsSuffix = nem.srsNextDays ? (' · SM-2 已排 ' + nem.srsNextDays + ' 天后复测') : '';
        UI.showToast(nem.sealed ? ('旧错题连续答对 3 次，已移出错题本！' + srsSuffix) : ('旧错题复习成功！还差 ' + nem.remaining + ' 次即可彻底掌握' + srsSuffix));
      }
    }

    const antiFarmKey = opts.itemKey || (c.mode + ':' + (opts.itemId || (c.item && c.item.id) || ''));
    const alreadyMastered = Boolean(!opts.singleHitOnly && (
      (global.SpireSRS && global.SpireSRS.isCardMastered && global.SpireSRS.isCardMastered(antiFarmKey)) ||
      (Engine.isItemMastered && Engine.isItemMastered(antiFarmKey))
    ));
    if (c.usedAiReroll || (c.item && c.item.isAiGenerated)) c.usedAiInNode = true;
    const shouldCommitKey = opts.commitReward !== undefined ? Boolean(opts.commitReward) : !opts.singleHitOnly;
    const antiFarm = (global.SpireDiscipline && global.SpireDiscipline.evaluateReward)
      ? global.SpireDiscipline.evaluateReward({
          itemKey: antiFarmKey,
          correct: true,
          alreadyMastered: alreadyMastered,
          usedHint: Boolean(opts.usedHint || c.usedHintThisRound || c.dictationHintRevealed),
          usedSlow: Boolean(c.usedSlowThisTurn),
          revealedTranscript: Boolean(c.mode === 'listening_distractor' && (c.revealedTranscriptThisRound || !c.blindMode)),
          usedAiReroll: Boolean(c.usedAiReroll),
          commit: shouldCommitKey
        })
      : { factor: 1, countsForDaily: true, duplicateToday: false, reason: '' };
    xpGain = Math.round(xpGain * antiFarm.factor);

    const buildNote = function (granted) {
      if (granted > 0) return ' · +' + granted + ' 修为' + (antiFarm.reason ? ('（' + antiFarm.reason + '）') : '');
      return antiFarm.reason ? (' · +0 修为（' + antiFarm.reason + '）') : '';
    };

    if (c.isQuickPractice) {
      if (opts.isCrit) Sound.SFX.crit(); else Sound.SFX.hit(run.combo);
      if (xpGain > 0) UI.awardCultivation(xpGain, false);
      UI.updateTopHud();
      return { dmg: 0, xpGain: xpGain, countsForDaily: antiFarm.countsForDaily, duplicateToday: antiFarm.duplicateToday, extraNote: buildNote(xpGain) };
    }

    let perHit = baseDamage + (isListening ? run.listeningBonus : run.readingBonus) + Math.min(10, (run.combo - 1) * 3);
    if (opts.isCrit) {
      perHit = Math.round(perHit * 1.3);
      run.runStats.crits += 1;
    }

    let dmg = perHit;
    if (c.enemy.shield > 0) {
      const absorbed = Math.min(c.enemy.shield, dmg);
      c.enemy.shield -= absorbed;
      dmg -= absorbed;
    }
    c.enemy.hp = Math.max(0, c.enemy.hp - dmg);
    run.runStats.damageDealt += dmg;

    if (opts.isCrit) Sound.SFX.crit(); else Sound.SFX.hit(run.combo);
    Arena.triggerPlayerStrike(dmg, opts.isCrit, isListening ? 'sonic' : 'slash');

    // Enforce per-node battle XP budget so retreating/re-entering can never farm infinite XP
    const maxNodeXp = c.enemy.isBoss ? 90 : (c.enemy.isElite ? 60 : 40);
    const prevNodeXp = (c.node && Number(c.node.battleXpEarned)) || 0;
    const allowedXp = Math.max(0, Math.min(xpGain, maxNodeXp - prevNodeXp));
    if (c.node) c.node.battleXpEarned = prevNodeXp + allowedXp;
    if (allowedXp > 0) UI.awardCultivation(allowedXp, true);

    saveEnemySnapshot(run, c.node, c.enemy);
    Engine.saveRun(run);
    UI.updateTopHud();
    syncArena();

    return { dmg: dmg, xpGain: allowedXp, countsForDaily: antiFarm.countsForDaily, duplicateToday: antiFarm.duplicateToday, extraNote: buildNote(allowedXp) };
  }

  function notifyDailyResolution(c, ok, itemKey, dealRes, forceAdvanceOnComplete) {
    let countsForDaily = true;
    if ((ok || forceAdvanceOnComplete) && dealRes) {
      countsForDaily = dealRes.countsForDaily !== false;
    } else if (!ok) {
      if (global.SpireDiscipline && global.SpireDiscipline.evaluateReward) {
        // Wrong answer does NOT consume the same-day reward slot (correct: false records dailyWrongItems only)
        const chk = global.SpireDiscipline.evaluateReward({ itemKey: itemKey, correct: false, usedAiReroll: Boolean(c.usedAiReroll), commit: true });
        countsForDaily = chk.countsForDaily !== false;
      } else {
        countsForDaily = !c.usedAiReroll;
      }
    }
    if (c.isDailyTask && global.SpireDailyView && global.SpireDailyView.handleDailyQuestionResolved) {
      c.dailyResolution = global.SpireDailyView.handleDailyQuestionResolved({
        correct: Boolean(ok),
        xpGain: (ok || forceAdvanceOnComplete) && dealRes ? (dealRes.xpGain || 0) : 0,
        countsForDaily: countsForDaily
      });
    }
  }

  function applyEnemyCounter(multiplier) {
    const run = state.run;
    const c = state.combat;
    run.combo = 0;
    c.consecutiveMisses = (c.consecutiveMisses || 0) + 1;

    if (c.isQuickPractice) {
      Sound.SFX.hurt();
      UI.updateTopHud();
      return { rawAtk: 0, blocked: 0, hpLoss: 0, halfNote: '' };
    }

    const intent = c.intent || { kind: 'attack', dmg: c.enemy.atk, shield: 0 };
    const streakMult = 1 + Math.min(0.4, (c.consecutiveMisses - 1) * 0.15);
    const rawAtk = Math.max(6, Math.round((intent.dmg || c.enemy.atk) * (multiplier || 1) * streakMult));
    const blocked = Math.min(run.shield || 0, rawAtk);
    run.shield = Math.max(0, (run.shield || 0) - blocked);
    const hpLoss = rawAtk - blocked;
    run.hp = Math.max(0, run.hp - hpLoss);

    Sound.SFX.hurt();
    Arena.triggerEnemyStrike(hpLoss, blocked);
    saveEnemySnapshot(run, c.node, c.enemy);
    if (run.hp <= 0) {
      // Immediately clear saved climb run on 0 HP so browser reload or retreating cannot resurrect at 1 HP
      run.pendingDefeat = true;
      Engine.saveRun(null);
    } else {
      Engine.saveRun(run);
    }
    UI.updateTopHud();
    syncArena();
    return { rawAtk: rawAtk, blocked: blocked, hpLoss: hpLoss, halfNote: '' };
  }

  function handleCombatAdvance() {
    const run = state.run;
    const c = state.combat;
    if (!c || c.advancing) return;
    // Mandatory Phase 2 Error-Cause Attribution Gate: every wrong answer must pick 1 of the 6 core causes before advancing
    if (c.feedback && !c.feedback.ok && c.feedback.attemptId && !c.feedback.selectedErrorTag) {
      UI.showToast('请先标注本题错因（没听清 / 拼写错 / 同义替换没识别 / 定位错 / 被干扰项骗 / 时间不够），再进入下一题');
      return;
    }
    c.advancing = true;

    if (global.SpireAnnotator && global.SpireAnnotator.closeOverlays) global.SpireAnnotator.closeOverlays();
    if (c.isDailyTask && global.SpireDailyView && global.SpireDailyView.handleDailyAdvance) {
      global.SpireDailyView.handleDailyAdvance();
      return;
    }

    if (!c.isQuickPractice) {
      if (run.hp <= 0) { finishRun(false); return; }
      if (c.enemy.hp <= 0) { handleCombatVictory(); return; }
      c.turnIndex += 1;
      c.intent = Engine.computeEnemyIntent(c.enemy, c.turnIndex);
    } else {
      c.turnIndex += 1;
    }

    if (c.mode === 'reading_tfng' && c.item && !c.item.isNemesisRevenge && c.subIndex + 1 < c.item.claims.length) {
      c.subIndex += 1; c.turnResolved = false; c.advancing = false; c.feedback = null; c.pinnedSentenceIdx = null; c.lensHintIdx = null; c.lensHintNote = ''; c.aiDiagnosisText = ''; c.usedHintThisRound = false;
      UI.startRoundTimer(); syncArena(); renderCombatBody(); return;
    }
    if (c.mode === 'listening_map' && c.item && !c.item.isNemesisRevenge && c.subIndex + 1 < c.item.missions.length) {
      c.subIndex += 1; c.turnResolved = false; c.advancing = false; c.feedback = null; c.eliminatedPins = []; c.aiDiagnosisText = ''; c.usedHintThisRound = false;
      UI.startRoundTimer(); syncArena(); renderCombatBody();
      setTimeout(function () { playCurrentCombatAudio(0.96); }, 220);
      return;
    }
    if (c.mode === 'reading_summary' && c.item && !c.item.isNemesisRevenge && c.subIndex + 1 < (c.item.tasks || []).length) {
      c.subIndex += 1; c.turnResolved = false; c.advancing = false; c.feedback = null; c.lensHintPara = null; c.lensHintNote = ''; c.eliminatedOptions = []; c.aiDiagnosisText = ''; c.usedHintThisRound = false;
      UI.startRoundTimer(); syncArena(); renderCombatBody(); return;
    }
    loadNextRoundItem(false);
  }

  function handleCombatVictory() {
    const run = state.run;
    const c = state.combat;
    if (!c || c.victoryHandled) return;
    c.victoryHandled = true;

    Sound.stopSpeech();
    UI.stopWaveAnim();
    UI.stopRoundTimer();
    Arena.detach();
    Sound.SFX.victory();

    if (global.SpireAnnotator && global.SpireAnnotator.closeOverlays) global.SpireAnnotator.closeOverlays();
    run.runStats.roomsCleared += 1;
    const nodeSave = (c.node && Engine.completeNode) ? Engine.completeNode(run, c.node) : { ok: true };

    // Stage clear XP strictly obeys AI reroll anti-farm policy (AI-rerolled nodes grant 0 clear XP)
    const clearXp = (nodeSave && nodeSave.ok && !c.usedAiInNode) ? (c.enemy.isBoss ? 100 : (c.enemy.isElite ? 45 : 26)) : 0;
    const cultRes = clearXp > 0 ? UI.awardCultivation(clearXp, false) : { brokeThrough: false, realm: Engine.getRealmInfo(Engine.loadMeta().cultivationXp).realm };

    if (c.enemy.isBoss) { state.combat = null; finishRun(true); return; }

    const healGain = Math.min(run.maxHp - run.hp, 8);
    run.hp += healGain;

    state.lootData = {
      enemyName: c.enemy.name,
      xpGain: clearXp,
      healGain: healGain,
      brokeThrough: cultRes.brokeThrough ? cultRes.realm.name : ''
    };
    state.combat = null;
    state.view = 'loot';
    const postSave = Engine.saveRun(run);
    if (!postSave || !postSave.ok) UI.showToast('通关进度未能写入本地存储（旧存档已清理以防回档异常）');
    UI.updateTopHud();
    UI.renderLoot();
  }

  function finishRun(isVictory) {
    const run = state.run;
    if (!run || run.status === 'victory' || run.status === 'defeat') return;
    run.status = isVictory ? 'victory' : 'defeat';

    Sound.stopSpeech();
    UI.stopWaveAnim();
    UI.stopRoundTimer();
    Arena.detach();
    if (isVictory) Sound.SFX.breakthrough();
    else Sound.SFX.defeat();

    if (global.SpireAnnotator && global.SpireAnnotator.closeOverlays) global.SpireAnnotator.closeOverlays();
    const meta = Engine.loadMeta();
    if (isVictory) meta.victories += 1;
    const metaSave = Engine.saveMeta(meta);
    const clearSave = Engine.saveRun(null);
    if ((metaSave && !metaSave.ok) || (clearSave && !clearSave.ok)) {
      UI.showToast('本局结算写入本地存储失败，建议导出 JSON/CSV 备份');
    }

    state.combat = null;
    state.view = 'end';
    UI.updateTopHud();
    UI.renderEndScreen(isVictory);
  }

  /* ==================== Render Clean Combat / Quick Practice Body ==================== */
  function renderCombatBody() {
    const body = $('combatBody');
    const c = state.combat;
    const run = state.run;
    if (!body || !c) return;

    const deskHtml = c.loadingAi
      ? '<section class="encounter-desk"><h2>AI 正在生成新题…</h2><p class="muted-note">请稍候片刻，超过 20 秒将自动切回内置精编题库，也可随时手动取消。</p><div style="margin-top:12px;"><button type="button" class="ghost-btn" id="cancelAiLoadBtn">取消等待，改用内置题库</button></div></section>'
      : renderEncounterDesk();

    const aiBlocked = c.loadingAi || c.turnResolved || (!c.isQuickPractice && (c.enemy.hp <= 0 || run.hp <= 0 || run.pendingDefeat));
    const aiBtnHtml = (c.mode !== 'listening_map' && UI.isAiReady())
      ? '<button type="button" class="ghost-btn" id="forgeAiQuestionBtn"' + (aiBlocked ? ' disabled' : '') + '>AI 换新题</button>'
      : '';

    if (c.isDailyTask) {
      const segNoteHtml = c.dailySegNote
        ? (Engine.escapeHtml(c.dailySegNote) + ' · 提示/原文/慢放修为折算 ×0.5')
        : '专注模式：真实独立作答全额发奖；使用提示、原文或慢放修为折算 ×0.5。';
      body.innerHTML =
        '<div class="focus-tactical-bar daily-assist-bar">' +
          '<div class="dock-left"><span class="muted-note">' + segNoteHtml + '</span></div>' +
          '<div class="dock-right">' +
            '<button type="button" class="ghost-btn" id="focusHintBtn"' + (c.turnResolved || c.loadingAi || c.usedHintThisRound ? ' disabled' : '') + '>💡 线索提示 (×0.5)</button>' +
          '</div>' +
        '</div>' +
        deskHtml;
      bindCombatEvents();
      return;
    }

    if (c.isQuickPractice) {
      const doneCount = (run.runStats.listeningTotal || 0) + (run.runStats.readingTotal || 0);
      const rightCount = (run.runStats.listeningCorrect || 0) + (run.runStats.readingCorrect || 0);
      const accText = doneCount > 0 ? (Math.round((rightCount / doneCount) * 100) + '%') : '待作答';

      const switcherHtml = ALL_PRACTICE_MODES.map(function (m) {
        const active = c.mode === m.id;
        return '<button type="button" class="qp-mode-chip' + (active ? ' active' : '') + '" data-switch-qp-mode="' + m.id + '">' + Engine.escapeHtml(m.label) + '</button>';
      }).join('');

      body.innerHTML =
        '<div class="quick-practice-bar">' +
          '<div class="qp-top-row">' +
            '<div class="qp-stats-line"><strong>自由选题直练</strong><span>本轮已答 ' + doneCount + ' 题 · 正确率 ' + accText + ' · 本轮修为 +' + (run.runStats.xpGained || 0) + '</span></div>' +
            '<div class="dock-right">' +
              '<button type="button" class="ghost-btn" id="focusHintBtn"' + (c.turnResolved || c.loadingAi || c.usedHintThisRound ? ' disabled' : '') + '>💡 线索提示</button>' +
              aiBtnHtml +
            '</div>' +
          '</div>' +
          '<div class="qp-mode-strip" role="tablist" aria-label="切换题型">' + switcherHtml + '</div>' +
        '</div>' +
        deskHtml;
      bindCombatEvents();
      return;
    }

    const paceActive = Engine.isPacePressureActive(null, c.enemy);
    const guideLine = paceActive
      ? '超时提醒生效中：超过建议时长，敌方会凝聚护盾。'
      : '玩法：完成下方雅思题即可出剑攻打妖兽，答错扣气血并自动收入错题本。';

    body.innerHTML =
      '<div class="focus-tactical-bar">' +
        '<div class="dock-left"><span class="muted-note">' + Engine.escapeHtml(guideLine) + '</span></div>' +
        '<div class="dock-right">' +
          '<button type="button" class="ghost-btn" id="focusHintBtn"' + (c.turnResolved || c.loadingAi || c.usedHintThisRound ? ' disabled' : '') + '>💡 线索提示</button>' +
          aiBtnHtml +
        '</div>' +
      '</div>' +
      deskHtml;

    bindCombatEvents();
  }

  function renderEncounterDesk() {
    const c = state.combat;
    if (!c.item) return '';
    if (c.mode === 'listening_dictation') return renderDictationDesk();
    if (c.mode === 'listening_distractor') return renderDistractorDesk();
    if (c.mode === 'listening_map') return renderMapDesk();
    if (c.mode === 'reading_tfng') return renderTfngDesk();
    if (c.mode === 'reading_heading') return renderHeadingDesk();
    if (c.mode === 'reading_summary') return renderSummaryDesk();
    return renderSynonymDesk();
  }

  function renderDictationDesk() {
    const c = state.combat;
    const item = c.item;
    const extraHint = (c.dictationHintRevealed || c.lensHintNote)
      ? '<div class="relic-hint-line">' + Engine.escapeHtml(c.lensHintNote || ('提示：' + item.hint)) + '</div>'
      : '';

    const tagBadge = item.sourceTag ? '<span class="source-tag-inline">' + Engine.escapeHtml(item.sourceTag) + '</span>' : '';
    const nemBadge = item.isNemesisRevenge ? '<span class="nemesis-revenge-badge">错题复习</span>' : '';
    const clipToggleBtn = hasRealClipForItem(item)
      ? '<button type="button" class="ghost-btn" id="toggleAudioSourceBtn">' + (c.forceTtsFallback ? '切回真题原声' : '切语音合成') + '</button>'
      : '';
    return '<section class="encounter-desk">' +
      '<div class="encounter-head"><h2>' + Engine.escapeHtml('听力填空 · ' + item.part + ' · ' + item.topic) + tagBadge + nemBadge + '</h2><div class="encounter-meta-right">' + renderAudioSourceBadge(item, c.forceTtsFallback) + UI.renderTimerPillHtml(c.mode) + '<span class="encounter-sub">字数要求：' + Engine.escapeHtml(item.wordLimit) + '</span></div></div>' +
      '<div class="audio-console"><button type="button" class="primary-btn" id="playAudioBtn">▶ 播放音频</button><button type="button" class="ghost-btn" id="slowAudioBtn">0.78× 慢放</button>' + clipToggleBtn + '<canvas id="combatWaveCanvas" class="wave-canvas"></canvas></div>' +
      '<p class="dictation-prompt">' + Engine.escapeHtml(item.sentenceBefore) + '<span class="blank-slot">' + (c.turnResolved ? Engine.escapeHtml(item.displayAnswer) : '________') + '</span>' + Engine.escapeHtml(item.sentenceAfter) + '</p>' +
      '<form class="dictation-form" id="dictationForm"><input type="text" id="dictationInput" class="text-input" placeholder="输入听到的答案词（注意单复数与拼写）" autocomplete="off" spellcheck="false"' + (c.turnResolved ? ' disabled' : '') + '><button type="submit" class="primary-btn"' + (c.turnResolved ? ' disabled' : '') + '>提交答案</button></form>' +
      extraHint + renderFeedbackBlock() +
    '</section>';
  }

  function renderDistractorDesk() {
    const c = state.combat;
    const item = c.item;
    const showLines = !c.blindMode || c.turnResolved;
    const linesHtml = showLines
      ? '<div class="dialogue-feed">' + item.lines.map(function (ln, idx) {
          const isTurn = ln.isTurnSignal && c.turnResolved;
          return '<div class="dialogue-line' + (c.speakingLineIdx === idx ? ' speaking' : '') + (isTurn ? ' turn-alert' : '') + '"><span class="speaker-name">' + Engine.escapeHtml(ln.speaker) + '</span><span>' + Engine.escapeHtml(ln.text) + '</span></div>';
        }).join('') + '</div>'
      : '<div class="blind-mask">盲听模式：留意对话中的转折改口词，点击下方选项作答（盲听答对享额外修为）。</div>';

    const optsHtml = item.options.map(function (opt, idx) {
      let cls = 'option-card';
      if (c.eliminatedOptions.includes(idx)) cls += ' eliminated';
      if (c.turnResolved) { if (idx === item.correctIndex) cls += ' correct'; else if (c.feedback && c.feedback.pickedIndex === idx) cls += ' wrong'; }
      return '<button type="button" class="' + cls + '" data-distractor-opt="' + idx + '"' + (c.turnResolved || c.eliminatedOptions.includes(idx) ? ' disabled' : '') + '><span class="opt-key">' + (idx + 1) + '</span><span>' + Engine.escapeHtml(opt) + '</span></button>';
    }).join('');

    const tagBadge = item.sourceTag ? '<span class="source-tag-inline">' + Engine.escapeHtml(item.sourceTag) + '</span>' : '';
    const nemBadge = item.isNemesisRevenge ? '<span class="nemesis-revenge-badge">错题复习</span>' : '';
    const clipToggleBtn = hasRealClipForItem(item)
      ? '<button type="button" class="ghost-btn" id="toggleAudioSourceBtn">' + (c.forceTtsFallback ? '切回真题原声' : '切语音合成') + '</button>'
      : '';
    return '<section class="encounter-desk">' +
      '<div class="encounter-head"><h2>' + Engine.escapeHtml('听力干扰 · ' + item.part + ' · ' + item.topic) + tagBadge + nemBadge + '</h2><div class="encounter-meta-right">' + renderAudioSourceBadge(item, c.forceTtsFallback) + UI.renderTimerPillHtml(c.mode) + '<span class="encounter-sub">快捷键 1-4 作答</span></div></div>' +
      '<div class="audio-console"><button type="button" class="primary-btn" id="playAudioBtn">▶ 播放对话</button><button type="button" class="ghost-btn" id="slowAudioBtn">0.82× 慢放</button><button type="button" class="ghost-btn" id="toggleBlindBtn">' + (c.blindMode ? '显示对话原文' : '切回盲听') + '</button>' + clipToggleBtn + '<canvas id="combatWaveCanvas" class="wave-canvas"></canvas></div>' +
      linesHtml + '<p class="question-stem">' + Engine.escapeHtml(item.question) + '</p><div class="option-grid">' + optsHtml + '</div>' + renderFeedbackBlock() +
    '</section>';
  }

  function renderMapDesk() {
    const c = state.combat;
    const item = c.item;
    const mission = item.missions[c.subIndex] || item.missions[0];
    const roadsSvg = item.roads.map(function (rd) { return '<line class="tmap-road" x1="' + rd.x1 + '" y1="' + rd.y1 + '" x2="' + rd.x2 + '" y2="' + rd.y2 + '"/><line class="tmap-road-center" x1="' + rd.x1 + '" y1="' + rd.y1 + '" x2="' + rd.x2 + '" y2="' + rd.y2 + '"/>'; }).join('');
    const landmarksSvg = item.landmarks.map(function (lm) { return '<rect class="tmap-landmark ' + lm.kind + '" x="' + (lm.x - lm.w / 2) + '" y="' + (lm.y - lm.h / 2) + '" width="' + lm.w + '" height="' + lm.h + '" rx="6"/><text class="tmap-label" x="' + lm.x + '" y="' + lm.y + '">' + Engine.escapeHtml(lm.label) + '</text>'; }).join('');
    const pinsSvg = item.pins.map(function (pin) {
      if (c.eliminatedPins.includes(pin.id)) return '';
      let cls = 'tmap-pin';
      if (c.turnResolved) { if (pin.id === mission.correctPin) cls += ' pin-correct'; else if (c.feedback && c.feedback.pickedPin === pin.id) cls += ' pin-wrong'; }
      const a11yAttrs = c.turnResolved ? '' : (' tabindex="0" role="button" aria-label="选择地图坐标 ' + Engine.escapeHtml(pin.id) + '"');
      return '<g class="' + cls + '" data-map-pin="' + pin.id + '"' + a11yAttrs + '><circle cx="' + pin.x + '" cy="' + pin.y + '" r="17"/><text x="' + pin.x + '" y="' + pin.y + '">' + pin.id + '</text></g>';
    }).join('');
    const compassSvg = '<g transform="translate(508,42)"><circle r="22" fill="#ffffff" stroke="rgba(20,143,119,0.45)" stroke-width="1.5"/><text x="0" y="-10" fill="#148f77" font-size="11" font-weight="800" text-anchor="middle">N</text><text x="0" y="16" fill="#4d6c66" font-size="10" text-anchor="middle">S</text><text x="-13" y="4" fill="#4d6c66" font-size="10" text-anchor="middle">W</text><text x="13" y="4" fill="#4d6c66" font-size="10" text-anchor="middle">E</text></g>';

    const tagBadge = item.sourceTag ? '<span class="source-tag-inline">' + Engine.escapeHtml(item.sourceTag) + '</span>' : '';
    const nemBadge = item.isNemesisRevenge ? '<span class="nemesis-revenge-badge">错题复习</span>' : '';
    return '<section class="encounter-desk">' +
      '<div class="encounter-head"><h2>听力地图 · ' + Engine.escapeHtml(item.title) + tagBadge + nemBadge + '</h2><div class="encounter-meta-right">' + UI.renderTimerPillHtml(c.mode) + '<span class="encounter-sub">目标地点：' + Engine.escapeHtml(mission.target) + '（' + (c.subIndex + 1) + '/' + item.missions.length + '）</span></div></div>' +
      '<div class="map-room-grid">' +
        '<svg class="tactical-map-svg" viewBox="0 0 560 320" role="group" aria-label="听力平面地图，可使用键盘 Tab 选择字母坐标">' + roadsSvg + landmarksSvg + pinsSvg + compassSvg + '</svg>' +
        '<div><div class="audio-console"><button type="button" class="primary-btn" id="playAudioBtn">▶ 播放方位指引</button><button type="button" class="ghost-btn" id="slowAudioBtn">0.80× 慢放</button><canvas id="combatWaveCanvas" class="wave-canvas"></canvas></div>' +
        '<p class="question-stem">听方位描述，在左侧地图点击 <strong>' + Engine.escapeHtml(mission.target) + '</strong> 的字母坐标。</p>' +
        (c.turnResolved ? '<p class="muted-note" style="margin-top:8px;">听力原文：' + Engine.escapeHtml(mission.spoken) + '</p>' : '') +
        renderFeedbackBlock() + '</div></div></section>';
  }

  function renderTfngDesk() {
    const c = state.combat;
    const item = c.item;
    const claim = item.claims[c.subIndex] || item.claims[0];
    const scopeKey = 'tfng:' + (item.id || 'item');
    const sentencesHtml = item.sentences.map(function (s) {
      let cls = 'passage-sentence is-selectable';
      if (c.pinnedSentenceIdx === s.idx) cls += ' pinned';
      if (c.lensHintIdx === s.idx) cls += ' lens-hint';
      if (c.turnResolved && claim.evidenceIdx === s.idx) cls += ' evidence-hit';
      return '<div class="' + cls + '" data-pin-sent="' + s.idx + '" data-ann-block="s-' + s.idx + '">' +
        '<button type="button" class="sent-pin-btn" data-pin-btn="' + s.idx + '"' + (c.turnResolved ? ' disabled' : '') + ' title="点击标记第 ' + s.idx + ' 句为依据（标对享暴击）" aria-label="标记第 ' + s.idx + ' 句为依据">[' + s.idx + ']</button>' +
        '<span class="ann-text">' + Engine.escapeHtml(s.text) + '</span>' +
      '</div>';
    }).join('');

    const pinHint = c.pinnedSentenceIdx
      ? '已标记第 [' + c.pinnedSentenceIdx + '] 句为依据（标对依据可获暴击与额外修为）'
      : '可选技巧：点句首 [编号] 或轻点句子标依据；拖选任意词句可机考高亮 / 记笔记。';

    const tagBadge = item.sourceTag ? '<span class="source-tag-inline">' + Engine.escapeHtml(item.sourceTag) + '</span>' : '';
    const nemBadge = item.isNemesisRevenge ? '<span class="nemesis-revenge-badge">错题复习</span>' : '';
    return '<section class="encounter-desk">' +
      '<div class="encounter-head"><h2>' + Engine.escapeHtml('阅读 T/F/NG · ' + item.topic) + tagBadge + nemBadge + '</h2><div class="encounter-meta-right">' + UI.renderTimerPillHtml(c.mode) + '<span class="encounter-sub">第 ' + (c.subIndex + 1) + '/' + item.claims.length + ' 题 · 快捷键 1/2/3</span></div></div>' +
      '<div class="reading-ann-root" data-ann-scope="' + Engine.escapeHtml(scopeKey) + '">' +
        '<div class="verdict-grid">' +
          '<article class="passage-box"><h3 class="passage-title">' + Engine.escapeHtml(item.title) + '</h3>' + sentencesHtml + '</article>' +
          '<div class="claim-box"><div class="claim-card" data-ann-block="claim-' + c.subIndex + '"><p class="claim-text ann-text">' + Engine.escapeHtml(claim.statement) + '</p></div><div class="pin-status">' + Engine.escapeHtml(c.lensHintNote || pinHint) + '</div>' +
            '<div class="stamp-row"><button type="button" class="stamp-btn stamp-true" data-verdict="TRUE"' + (c.turnResolved ? ' disabled' : '') + '>TRUE (1)</button><button type="button" class="stamp-btn stamp-false" data-verdict="FALSE"' + (c.turnResolved ? ' disabled' : '') + '>FALSE (2)</button><button type="button" class="stamp-btn stamp-ng" data-verdict="NOT GIVEN"' + (c.turnResolved ? ' disabled' : '') + '>NOT GIVEN (3)</button></div>' +
            renderFeedbackBlock() + '</div></div>' +
      '</div></section>';
  }

  function renderHeadingDesk() {
    const c = state.combat;
    const item = c.item;
    const scopeKey = 'heading:' + (item.id || 'item');
    const optsHtml = item.options.map(function (opt, idx) {
      let cls = 'option-card';
      if (c.eliminatedOptions.includes(idx)) cls += ' eliminated';
      if (c.turnResolved) { if (idx === item.correctIndex) cls += ' correct'; else if (c.feedback && c.feedback.pickedIndex === idx) cls += ' wrong'; }
      return '<button type="button" class="' + cls + '" data-heading-opt="' + idx + '"' + (c.turnResolved || c.eliminatedOptions.includes(idx) ? ' disabled' : '') + '><span class="opt-key">' + (idx + 1) + '</span><span>' + Engine.escapeHtml(opt) + '</span></button>';
    }).join('');
    const tagBadge = item.sourceTag ? '<span class="source-tag-inline">' + Engine.escapeHtml(item.sourceTag) + '</span>' : '';
    const nemBadge = item.isNemesisRevenge ? '<span class="nemesis-revenge-badge">错题复习</span>' : '';
    return '<section class="encounter-desk"><div class="encounter-head"><h2>' + Engine.escapeHtml('段落主旨 · ' + item.topic) + tagBadge + nemBadge + '</h2><div class="encounter-meta-right">' + UI.renderTimerPillHtml(c.mode) + '<span class="encounter-sub">快捷键 1-4 作答</span></div></div>' +
      '<div class="reading-ann-root" data-ann-scope="' + Engine.escapeHtml(scopeKey) + '">' +
        '<div class="heading-passage" data-ann-block="h-0"><span class="ann-text">' + Engine.escapeHtml(item.paragraph) + '</span></div>' +
      '</div>' +
      '<p class="question-stem">选出最准确概括本段主旨的标题：</p><div class="option-grid">' + optsHtml + '</div>' + renderFeedbackBlock() + '</section>';
  }

  function renderSummaryDesk() {
    const c = state.combat;
    const item = c.item;
    const task = (item.tasks || [])[c.subIndex] || (item.tasks || [])[0];
    if (!task) return '';

    const scopeKey = 'summary:' + (item.id || 'item');
    const isParaMatch = item.subtype === 'para_match';
    const isWordBank = !isParaMatch && item.inputMode === 'wordbank';
    const parasHtml = (item.paragraphs || []).map(function (p) {
      let cls = 'para-block';
      if (c.lensHintPara === p.label && !c.turnResolved) cls += ' lens-hint';
      if (c.turnResolved && task.evidencePara === p.label) cls += ' evidence-hit';
      return '<div class="' + cls + '" data-ann-block="p-' + Engine.escapeHtml(p.label) + '"><span class="para-tag">[' + Engine.escapeHtml(p.label) + ']</span><span class="ann-text">' + Engine.escapeHtml(p.text) + '</span></div>';
    }).join('');

    let rightTaskHtml = '';
    if (isParaMatch) {
      const optsHtml = (task.options || []).map(function (opt, idx) {
        let cls = 'option-card';
        if (c.eliminatedOptions.includes(idx)) cls += ' eliminated';
        if (c.turnResolved) {
          if (idx === task.correctIndex) cls += ' correct';
          else if (c.feedback && c.feedback.pickedIndex === idx) cls += ' wrong';
        }
        return '<button type="button" class="' + cls + '" data-summary-opt="' + idx + '"' + (c.turnResolved || c.eliminatedOptions.includes(idx) ? ' disabled' : '') + '><span class="opt-key">' + (idx + 1) + '</span><span>' + Engine.escapeHtml(opt) + '</span></button>';
      }).join('');
      rightTaskHtml =
        '<div class="claim-card" data-ann-block="pm-' + c.subIndex + '"><div class="summary-task-label">' + Engine.escapeHtml(task.prompt || 'Which paragraph contains the following information?') + '</div><p class="claim-text ann-text">' + Engine.escapeHtml(task.statement) + '</p></div>' +
        (c.lensHintNote ? '<div class="relic-hint-line">' + Engine.escapeHtml(c.lensHintNote) + '</div>' : '') +
        '<div class="option-grid">' + optsHtml + '</div>';
    } else if (isWordBank) {
      const chipsHtml = (task.wordBank || []).map(function (word, idx) {
        let cls = 'wordbank-chip';
        if (c.turnResolved) {
          if (word.toLowerCase() === String(task.displayAnswer || '').toLowerCase()) cls += ' correct';
          else if (c.feedback && c.feedback.pickedWord === word) cls += ' wrong';
        }
        return '<button type="button" class="' + cls + '" data-summary-word="' + Engine.escapeHtml(word) + '"' + (c.turnResolved ? ' disabled' : '') + '><span class="opt-key">' + (idx + 1) + '</span><span>' + Engine.escapeHtml(word) + '</span></button>';
      }).join('');
      rightTaskHtml =
        '<div class="summary-card">' +
          '<div class="summary-task-label">' + Engine.escapeHtml(task.prompt || '摘要填空 · 词库选词') + '</div>' +
          '<p class="summary-body"><span data-ann-block="sb-' + c.subIndex + '"><span class="ann-text">' + Engine.escapeHtml(task.summaryBefore) + '</span></span><span class="blank-slot">' + (c.turnResolved ? Engine.escapeHtml(task.displayAnswer) : '________') + '</span><span data-ann-block="sa-' + c.subIndex + '"><span class="ann-text">' + Engine.escapeHtml(task.summaryAfter) + '</span></span></p>' +
        '</div>' +
        (c.lensHintNote ? '<div class="relic-hint-line">' + Engine.escapeHtml(c.lensHintNote) + '</div>' : '') +
        '<div class="wordbank-grid">' + chipsHtml + '</div>';
    } else {
      rightTaskHtml =
        '<div class="summary-card">' +
          '<div class="summary-task-label">' + Engine.escapeHtml(task.prompt || '摘要填空 · 原文原词') + '（' + Engine.escapeHtml(task.wordLimit || 'ONE WORD ONLY') + '）</div>' +
          '<p class="summary-body"><span data-ann-block="sb-' + c.subIndex + '"><span class="ann-text">' + Engine.escapeHtml(task.summaryBefore) + '</span></span><span class="blank-slot">' + (c.turnResolved ? Engine.escapeHtml(task.displayAnswer) : '________') + '</span><span data-ann-block="sa-' + c.subIndex + '"><span class="ann-text">' + Engine.escapeHtml(task.summaryAfter) + '</span></span></p>' +
        '</div>' +
        (c.lensHintNote ? '<div class="relic-hint-line">' + Engine.escapeHtml(c.lensHintNote) + '</div>' : '') +
        '<form class="dictation-form" id="summaryTextForm">' +
          '<input type="text" id="summaryTextInput" class="text-input" placeholder="输入原文原词（' + Engine.escapeHtml(task.wordLimit || 'ONE WORD ONLY') + '）" autocomplete="off" spellcheck="false"' + (c.turnResolved ? ' disabled' : '') + '>' +
          '<button type="submit" class="primary-btn"' + (c.turnResolved ? ' disabled' : '') + '>提交答案</button>' +
        '</form>';
    }

    const tagBadge = item.sourceTag ? '<span class="source-tag-inline">' + Engine.escapeHtml(item.sourceTag) + '</span>' : '';
    const nemBadge = item.isNemesisRevenge ? '<span class="nemesis-revenge-badge">错题复习</span>' : '';
    const modeSub = isParaMatch ? '段落信息匹配 · 1-4 作答' : (isWordBank ? '词库选词 · 1-6 作答' : '原文原词填空');
    return '<section class="encounter-desk">' +
      '<div class="encounter-head"><h2>' + Engine.escapeHtml('摘要填空 · ' + item.topic) + tagBadge + nemBadge + '</h2><div class="encounter-meta-right">' + UI.renderTimerPillHtml(c.mode) + '<span class="encounter-sub">第 ' + (c.subIndex + 1) + '/' + item.tasks.length + ' 题 · ' + modeSub + '</span></div></div>' +
      '<div class="reading-ann-root" data-ann-scope="' + Engine.escapeHtml(scopeKey) + '">' +
        '<div class="verdict-grid">' +
          '<article class="passage-box"><h3 class="passage-title">' + Engine.escapeHtml(item.title) + '</h3>' + parasHtml + '</article>' +
          '<div class="claim-box">' + rightTaskHtml + renderFeedbackBlock() + '</div>' +
        '</div>' +
      '</div>' +
    '</section>';
  }

  function renderSynonymDesk() {
    const c = state.combat;
    const s = c.synonymState;
    if (!s) return '';
    const pipsHtml = s.pairs.map(function (p) { return '<span class="shield-pip' + (s.matchedIds.includes(p.idx) ? ' broken' : '') + '"></span>'; }).join('');
    const leftHtml = s.pairs.map(function (p) {
      const m = s.matchedIds.includes(p.idx);
      const sel = s.selectedLeft === p.idx;
      const w = s.wrongFlash && s.wrongFlash.left === p.idx;
      return '<button type="button" class="syn-tile' + (m ? ' matched' : '') + (sel ? ' selected' : '') + (w ? ' wrong-flash' : '') + '" data-syn-left="' + p.idx + '"' + (m || c.turnResolved ? ' disabled' : '') + '>' + Engine.escapeHtml(p.stem) + (m ? ' · ' + Engine.escapeHtml(p.note) : '') + '</button>';
    }).join('');
    const rightHtml = s.rightOrder.map(function (origIdx) {
      const p = s.pairs[origIdx];
      const m = s.matchedIds.includes(p.idx);
      const sel = s.selectedRight === p.idx;
      const w = s.wrongFlash && s.wrongFlash.right === p.idx;
      return '<button type="button" class="syn-tile' + (m ? ' matched' : '') + (sel ? ' selected' : '') + (w ? ' wrong-flash' : '') + '" data-syn-right="' + p.idx + '"' + (m || c.turnResolved ? ' disabled' : '') + '>' + Engine.escapeHtml(p.match) + '</button>';
    }).join('');
    const tagBadge = c.item.sourceTag ? '<span class="source-tag-inline">' + Engine.escapeHtml(c.item.sourceTag) + '</span>' : '';
    const nemBadge = c.item.isNemesisRevenge ? '<span class="nemesis-revenge-badge">错题复习</span>' : '';
    return '<section class="encounter-desk"><div class="encounter-head"><h2>' + Engine.escapeHtml('同义替换 · ' + c.item.topic) + tagBadge + nemBadge + '</h2><div class="encounter-meta-right">' + UI.renderTimerPillHtml(c.mode) + '<span class="encounter-sub">剩余 ' + (s.pairs.length - s.matchedIds.length) + '/' + s.pairs.length + ' 组 · 点左侧词再点右侧同义表达</span></div></div>' +
      '<div class="shield-status-bar">' + pipsHtml + '</div><div class="synonym-columns"><div class="syn-col"><div class="syn-col-title">题干关键词</div>' + leftHtml + '</div><div class="syn-col"><div class="syn-col-title">原文 / 音频同义替换</div>' + rightHtml + '</div></div>' + renderFeedbackBlock() + '</section>';
  }

  function renderFeedbackBlock() {
    const c = state.combat;
    if (!c.turnResolved || !c.feedback) return '';
    const fb = c.feedback;
    let nextLabel = c.isQuickPractice
      ? '下一题 (Enter)'
      : (state.run.hp <= 0 ? '查看本局复盘 (Enter)' : (c.enemy.hp <= 0 ? (c.enemy.isBoss ? '通关飞升！(Enter)' : '本关通关，继续 (Enter)') : '下一题 (Enter)'));
    if (c.isDailyTask && c.dailyResolution) {
      if (c.dailyResolution.planCompleted) nextLabel = '查看今日战报 ✓ (Enter)';
      else if (c.dailyResolution.segmentJustCompleted) nextLabel = '进入下一段任务 → (Enter)';
      else nextLabel = '继续下一题 (Enter)';
    }

    // Folded by default for clean, distraction-free reading
    let detailInner = '';
    if (fb.analysis) {
      detailInner += '<div class="analysis-rows">' +
        (fb.analysis.locate ? '<div class="analysis-row"><strong>【原文定位】</strong>' + Engine.escapeHtml(fb.analysis.locate) + '</div>' : '') +
        (fb.analysis.paraphrase ? '<div class="analysis-row"><strong>【同义替换】</strong>' + Engine.escapeHtml(fb.analysis.paraphrase) + '</div>' : '') +
        (fb.analysis.trap ? '<div class="analysis-row"><strong>【避坑点拨】</strong>' + Engine.escapeHtml(fb.analysis.trap) + '</div>' : '') +
      '</div>';
    }
    if (fb.paraphraseText) {
      detailInner += '<div class="paraphrase-strip" style="margin-top:8px;">已记入同义替换本：' + Engine.escapeHtml(fb.paraphraseText) + '</div>';
    }
    if (fb.eloHtml) {
      detailInner += fb.eloHtml;
    }

    const analysisHtml = detailInner
      ? '<details class="analysis-card">' +
          '<summary>展开真题精讲与评分详情' + (fb.sourceTag ? ('（' + Engine.escapeHtml(fb.sourceTag) + '）') : '') + '</summary>' +
          detailInner +
        '</details>'
      : '';

    let errorTagHtml = '';
    const needMandatoryTag = Boolean(!fb.ok && fb.attemptId && !fb.selectedErrorTag);
    if (!fb.ok && fb.attemptId) {
      const tags = Engine.getErrorTagsForMode(fb.mode || c.mode);
      const keys = ['A', 'B', 'C', 'D', 'E', 'F'];
      const chips = tags.map(function (t, idx) {
        const picked = fb.selectedErrorTag === t.id;
        return '<button type="button" class="error-tag-chip' + (picked ? ' active' : '') + '" data-error-tag="' + Engine.escapeHtml(t.id) + '">' + (picked ? '✓ ' : ('[' + (keys[idx] || '') + '] ')) + Engine.escapeHtml(t.label) + '</button>';
      }).join('');
      const statusText = fb.selectedErrorTag ? '✓ 已记录错因，将自动调整明日任务流配比' : '必选：请点选 1 项错因（或按 A–F 键）后进入下一题';
      errorTagHtml =
        '<div class="error-tag-box' + (needMandatoryTag ? ' is-required' : '') + '">' +
          '<div class="error-tag-head"><strong>错因必选标注（驱动 SM-2 与明日配比）</strong><span class="error-tag-status" id="errorTagStatus">' + statusText + '</span></div>' +
          '<div class="error-tag-chips">' + chips + '</div>' +
        '</div>';
    }

    const isListeningMode = String(fb.mode || c.mode || '').startsWith('listening');
    const intensiveBtnHtml = (isListeningMode && UI.openIntensiveListening)
      ? '<button type="button" class="ghost-btn" id="openIntensiveListenBtn">🎧 精听原声与原文对照</button>'
      : '';
    const isWeb = API.isStaticWebMode && API.isStaticWebMode();
    const pdfBtnHtml = (!isWeb && fb.bookNum)
      ? '<button type="button" class="ghost-btn" id="openSourceBookBtn" data-book-num="' + fb.bookNum + '">查阅《剑' + fb.bookNum + '》</button>'
      : '';
    const aiAutopsyHtml = (!fb.ok && UI.isAiReady())
      ? '<button type="button" class="ghost-btn" id="aiDiagnoseBtn"' + (c.aiDiagnosing ? ' disabled' : '') + '>' + (c.aiDiagnosing ? 'AI 解析中…' : 'AI 补充解析') + '</button>'
      : '';

    const nextBtnText = needMandatoryTag ? '请先选 1 个错因，再进入下一题' : nextLabel;
    return '<div class="feedback-panel ' + (fb.ok ? 'ok' : 'bad') + '">' +
      '<div class="feedback-title">' + Engine.escapeHtml(fb.title) + '</div>' +
      '<div class="feedback-body">' + fb.bodyHtml + '</div>' +
      errorTagHtml +
      '<div class="feedback-actions"><button type="button" class="primary-btn" id="nextTurnBtn" data-next-label="' + Engine.escapeHtml(nextLabel) + '"' + (needMandatoryTag ? ' disabled' : '') + '>' + Engine.escapeHtml(nextBtnText) + '</button>' + intensiveBtnHtml + pdfBtnHtml + aiAutopsyHtml + '</div>' +
      analysisHtml +
      (c.aiDiagnosisText ? '<div class="ai-box">' + Engine.escapeHtml(c.aiDiagnosisText) + '</div>' : '') +
    '</div>';
  }

  function bindCombatEvents() {
    const c = state.combat;
    if (!c) return;

    document.querySelectorAll('[data-switch-qp-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const nextMode = btn.getAttribute('data-switch-qp-mode');
        if (!nextMode || nextMode === c.mode) return;
        // Mandatory Error-Cause Closure: do not allow switching modes while current wrong answer is untagged!
        if (c.turnResolved && c.feedback && !c.feedback.ok && c.feedback.attemptId && !c.feedback.selectedErrorTag) {
          UI.showToast('请先为本题选择 1 个错因标签，再切换题型！');
          return;
        }
        Sound.SFX.click();
        Sound.stopSpeech();
        if (global.SpireAnnotator && global.SpireAnnotator.closeOverlays) global.SpireAnnotator.closeOverlays();
        c.mode = nextMode;
        if (state.run) state.run.practiceMode = nextMode;
        if (UI.syncRoute) UI.syncRoute({ key: 'practice:' + nextMode, view: 'practice', mode: nextMode, hash: '#practice-' + nextMode }, true);
        loadNextRoundItem(false);
      });
    });

    if ($('focusHintBtn')) {
      $('focusHintBtn').addEventListener('click', function () {
        if (c.turnResolved || c.loadingAi) return;
        Sound.SFX.shield();
        applyHintReveal(c);
        renderCombatBody();
      });
    }

    document.querySelectorAll('[data-error-tag]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectErrorTagForFeedback(btn.getAttribute('data-error-tag'));
      });
    });
    if ($('openIntensiveListenBtn') && UI.openIntensiveListening) {
      $('openIntensiveListenBtn').addEventListener('click', function () {
        Sound.SFX.click();
        UI.openIntensiveListening(c.item, c.subIndex);
      });
    }

    if ($('cancelAiLoadBtn')) {
      $('cancelAiLoadBtn').addEventListener('click', function () {
        if (!c.loadingAi) return;
        Sound.SFX.click();
        cancelPendingAi();
        UI.showToast('已取消 AI 等待，切换至内置精编题库');
        applyEncounterItem(Engine.pickFromBank(state.run, c.mode, !c.isQuickPractice && c.enemy.isElite, { excludeNemesisKeys: c.seenNemesisKeys }));
      });
    }
    if ($('forgeAiQuestionBtn')) {
      $('forgeAiQuestionBtn').addEventListener('click', function () {
        if (c.loadingAi || c.turnResolved) return;
        if (!c.isQuickPractice && (state.run.hp <= 0 || state.run.pendingDefeat || c.enemy.hp <= 0)) {
          handleCombatAdvance();
          return;
        }
        Sound.stopSpeech();
        loadNextRoundItem(true);
      });
    }
    if ($('playAudioBtn')) {
      $('playAudioBtn').addEventListener('click', function () {
        if (Sound.isSpeaking()) Sound.stopSpeech();
        else playCurrentCombatAudio(0.96, false);
      });
    }
    if ($('slowAudioBtn')) {
      $('slowAudioBtn').addEventListener('click', function () {
        c.usedSlowThisTurn = true;
        playCurrentCombatAudio(0.78);
      });
    }
    if ($('toggleBlindBtn')) $('toggleBlindBtn').addEventListener('click', function () { c.blindMode = !c.blindMode; if (!c.blindMode) c.revealedTranscriptThisRound = true; renderCombatBody(); });
    if ($('toggleAudioSourceBtn')) {
      $('toggleAudioSourceBtn').addEventListener('click', function () {
        Sound.stopSpeech();
        c.forceTtsFallback = !c.forceTtsFallback;
        renderCombatBody();
      });
    }
    if ($('dictationForm')) {
      const inp = $('dictationInput');
      if (inp && !c.turnResolved) setTimeout(function () { inp.focus(); }, 40);
      $('dictationForm').addEventListener('submit', function (e) { e.preventDefault(); if (!c.turnResolved) submitDictation(inp ? inp.value : ''); });
    }
    if ($('summaryTextForm')) {
      const sinp = $('summaryTextInput');
      if (sinp && !c.turnResolved) setTimeout(function () { sinp.focus(); }, 40);
      $('summaryTextForm').addEventListener('submit', function (e) { e.preventDefault(); if (!c.turnResolved) submitSummary(sinp ? sinp.value : ''); });
    }
    document.querySelectorAll('[data-summary-word]').forEach(function (btn) {
      btn.addEventListener('click', function () { if (!c.turnResolved) submitSummary(btn.getAttribute('data-summary-word')); });
    });
    document.querySelectorAll('[data-summary-opt]').forEach(function (btn) {
      btn.addEventListener('click', function () { if (!c.turnResolved) submitSummary(Number(btn.getAttribute('data-summary-opt'))); });
    });
    document.querySelectorAll('[data-distractor-opt]').forEach(function (btn) { btn.addEventListener('click', function () { submitDistractor(Number(btn.getAttribute('data-distractor-opt'))); }); });
    document.querySelectorAll('[data-heading-opt]').forEach(function (btn) { btn.addEventListener('click', function () { submitHeading(Number(btn.getAttribute('data-heading-opt'))); }); });
    document.querySelectorAll('[data-map-pin]').forEach(function (pin) {
      const activatePin = function () { if (!c.turnResolved) submitMapPin(pin.getAttribute('data-map-pin')); };
      pin.addEventListener('click', activatePin);
      pin.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activatePin(); }
      });
    });
    document.querySelectorAll('[data-pin-sent]').forEach(function (el) {
      el.addEventListener('click', function (e) {
        if (c.turnResolved) return;
        // Never hijack text selection or clicking existing IELTS Highlight/Note marks!
        const selText = (window.getSelection && window.getSelection().toString()) || '';
        if (selText.trim()) return;
        if (e.target && e.target.closest && e.target.closest('.ielts-ann, .ann-note-chip')) return;
        Sound.SFX.click();
        const idx = Number(el.getAttribute('data-pin-sent'));
        c.pinnedSentenceIdx = (c.pinnedSentenceIdx === idx) ? null : idx;
        renderCombatBody();
      });
    });
    document.querySelectorAll('[data-verdict]').forEach(function (btn) { btn.addEventListener('click', function () { if (!c.turnResolved) submitTfng(btn.getAttribute('data-verdict')); }); });
    document.querySelectorAll('[data-syn-left]').forEach(function (btn) { btn.addEventListener('click', function () { selectSynonymSide('left', Number(btn.getAttribute('data-syn-left'))); }); });
    document.querySelectorAll('[data-syn-right]').forEach(function (btn) { btn.addEventListener('click', function () { selectSynonymSide('right', Number(btn.getAttribute('data-syn-right'))); }); });
    if ($('nextTurnBtn')) $('nextTurnBtn').addEventListener('click', function () { Sound.SFX.click(); handleCombatAdvance(); });
    if ($('openSourceBookBtn')) {
      $('openSourceBookBtn').addEventListener('click', function () {
        const bNum = Number($('openSourceBookBtn').getAttribute('data-book-num')) || 21;
        UI.openLibraryDialog({ book: bNum, tab: bNum <= 19 ? 'analysis' : 'test' });
      });
    }
    if ($('aiDiagnoseBtn')) $('aiDiagnoseBtn').addEventListener('click', runMistakeAutopsy);
    if (c.mode.startsWith('listening')) UI.startWaveAnim('combatWaveCanvas');
    if (global.SpireAnnotator && global.SpireAnnotator.mountIn) global.SpireAnnotator.mountIn($('combatBody'));
  }

  /* ==================== Answer Evaluators ==================== */
  function okHeadline(c, res, critLabel) {
    if (c.isQuickPractice) return '✓ 回答正确' + (critLabel ? ('（' + critLabel + '）') : '') + res.extraNote;
    return '✓ ' + (critLabel ? (critLabel + '！') : '回答正确！') + '出剑造成 ' + res.dmg + ' 伤害' + res.extraNote;
  }

  function badHeadline(c, hit) {
    if (c.isQuickPractice) return '✕ 回答有误 · 已自动加入错题本';
    return '✕ 回答有误 · 受到反击 -' + hit.hpLoss + ' 气血（已记入错题本）';
  }

  function submitDictation(userVal) {
    const c = state.combat;
    if (!c || !c.item || c.turnResolved || c.loadingAi) return;
    c.turnResolved = true;
    const item = c.item; Sound.stopSpeech();
    const timeMs = UI.getRoundElapsedMs(); UI.stopRoundTimer();
    const ok = Engine.checkDictationAnswer(userVal, item.answers);
    const eloRes = Engine.recordAttempt(state.run, {
      mode: 'listening_dictation', skill: 'listening', itemKey: item.id, band: item.band,
      sourceTag: item.sourceTag || item.part, correct: ok, timeMs: timeMs,
      overtimeShield: c.overtimeShieldTotal || 0,
      usedHint: c.usedHintThisRound || c.dictationHintRevealed,
      userAnswer: userVal.trim() || '(空)', correctAnswer: item.displayAnswer
    });
    let paraText = '';
    if (item.paraphrase && item.paraphrase.stem && item.paraphrase.match) { Engine.recordParaphrase(item.paraphrase.stem, item.paraphrase.match, item.topic); paraText = item.paraphrase.stem + ' ↔ ' + item.paraphrase.match; }
    let dealRes = null;
    if (ok) {
      const cleanCrit = !c.usedSlowThisTurn && !eloRes.overtime;
      dealRes = dealDamageToEnemy(20, { isCrit: cleanCrit, itemId: item.id, itemKey: 'listening_dictation:' + item.id });
      c.feedback = { ok: true, attemptId: eloRes.attemptId, mode: c.mode, eloHtml: UI.buildEloMetricHtml(eloRes), sourceTag: item.sourceTag, bookNum: item.bookNum, analysis: item.analysis || null, title: okHeadline(c, dealRes, cleanCrit ? '常速暴击' : ''), bodyHtml: Engine.escapeHtml(item.explanation) + '<br><span class="muted-note">原音：' + Engine.escapeHtml(item.spoken) + '</span>', paraphraseText: paraText };
    } else {
      const hit = applyEnemyCounter(1);
      Engine.recordMistake({ mode: 'listening_dictation', itemId: item.id, parentId: item.id, itemSnapshot: item.isAiGenerated ? item : null, label: item.topic, trap: item.trapType, correctAnswer: item.displayAnswer, userAnswer: userVal.trim() || '(空)', paraphrase: item.paraphrase });
      c.feedback = { ok: false, attemptId: eloRes.attemptId, mode: c.mode, selectedErrorTag: '', eloHtml: UI.buildEloMetricHtml(eloRes), sourceTag: item.sourceTag, bookNum: item.bookNum, analysis: item.analysis || null, title: badHeadline(c, hit), bodyHtml: '拼写对比：' + Engine.buildSpellingDiff(userVal, item.displayAnswer) + '<br>' + Engine.escapeHtml(item.explanation), paraphraseText: paraText, autopsyContext: { modeLabel: '雅思听力填空', prompt: item.sentenceBefore + '____' + item.sentenceAfter + ' | ' + item.spoken, userAnswer: userVal.trim() || '(空)', correctAnswer: item.displayAnswer, note: item.explanation } };
    }
    notifyDailyResolution(c, ok, 'listening_dictation:' + item.id, dealRes);
    renderCombatBody();
  }

  function submitDistractor(pickedIdx) {
    const c = state.combat;
    if (!c || !c.item || c.turnResolved || c.loadingAi) return;
    c.turnResolved = true;
    const item = c.item; Sound.stopSpeech();
    const timeMs = UI.getRoundElapsedMs(); UI.stopRoundTimer();
    const ok = pickedIdx === item.correctIndex;
    const eloRes = Engine.recordAttempt(state.run, {
      mode: 'listening_distractor', skill: 'listening', itemKey: item.id, band: item.band,
      sourceTag: item.sourceTag || item.part, correct: ok, timeMs: timeMs,
      overtimeShield: c.overtimeShieldTotal || 0,
      usedHint: c.usedHintThisRound || c.revealedTranscriptThisRound || !c.blindMode,
      userAnswer: item.options[pickedIdx], correctAnswer: item.options[item.correctIndex]
    });
    let paraText = '';
    if (item.paraphrase && item.paraphrase.stem && item.paraphrase.match) { Engine.recordParaphrase(item.paraphrase.stem, item.paraphrase.match, item.topic); paraText = item.paraphrase.stem + ' ↔ ' + item.paraphrase.match; }
    let dealRes = null;
    if (ok) {
      const blindPure = c.blindMode && !c.revealedTranscriptThisRound;
      dealRes = dealDamageToEnemy(20, { isCrit: blindPure, itemId: item.id, itemKey: 'listening_distractor:' + item.id });
      c.feedback = { ok: true, attemptId: eloRes.attemptId, mode: c.mode, eloHtml: UI.buildEloMetricHtml(eloRes), pickedIndex: pickedIdx, sourceTag: item.sourceTag, bookNum: item.bookNum, analysis: item.analysis || null, title: okHeadline(c, dealRes, blindPure ? '盲听暴击' : ''), bodyHtml: '转折信号：<strong>' + Engine.escapeHtml(item.turnSignalWord) + '</strong> · ' + Engine.escapeHtml(item.trapExplanation), paraphraseText: paraText };
    } else {
      const hit = applyEnemyCounter(1);
      Engine.recordMistake({ mode: 'listening_distractor', itemId: item.id, parentId: item.id, itemSnapshot: item.isAiGenerated ? item : null, label: item.topic, trap: '转折干扰 · ' + item.turnSignalWord, correctAnswer: item.options[item.correctIndex], userAnswer: item.options[pickedIdx], paraphrase: item.paraphrase });
      c.feedback = { ok: false, attemptId: eloRes.attemptId, mode: c.mode, selectedErrorTag: '', eloHtml: UI.buildEloMetricHtml(eloRes), pickedIndex: pickedIdx, sourceTag: item.sourceTag, bookNum: item.bookNum, analysis: item.analysis || null, title: badHeadline(c, hit), bodyHtml: '正确答案：<strong>' + Engine.escapeHtml(item.options[item.correctIndex]) + '</strong><br>' + Engine.escapeHtml(item.trapExplanation), paraphraseText: paraText, autopsyContext: { modeLabel: '雅思听力干扰选择', prompt: item.question, userAnswer: item.options[pickedIdx], correctAnswer: item.options[item.correctIndex], note: item.trapExplanation } };
    }
    notifyDailyResolution(c, ok, 'listening_distractor:' + item.id, dealRes);
    renderCombatBody();
  }

  function submitHeading(pickedIdx) {
    const c = state.combat;
    if (!c || !c.item || c.turnResolved || c.loadingAi) return;
    c.turnResolved = true;
    const item = c.item;
    const timeMs = UI.getRoundElapsedMs(); UI.stopRoundTimer();
    const ok = pickedIdx === item.correctIndex;
    const eloRes = Engine.recordAttempt(state.run, {
      mode: 'reading_heading', skill: 'reading', itemKey: item.id, band: item.band,
      sourceTag: item.sourceTag || item.topic, correct: ok, timeMs: timeMs,
      overtimeShield: c.overtimeShieldTotal || 0,
      usedHint: c.usedHintThisRound,
      userAnswer: item.options[pickedIdx], correctAnswer: item.options[item.correctIndex]
    });
    let paraText = '';
    if (item.paraphrase && item.paraphrase.stem && item.paraphrase.match) { Engine.recordParaphrase(item.paraphrase.stem, item.paraphrase.match, item.topic); paraText = item.paraphrase.stem + ' ↔ ' + item.paraphrase.match; }
    let dealRes = null;
    if (ok) {
      dealRes = dealDamageToEnemy(20, { isCrit: !eloRes.overtime, itemId: item.id, itemKey: 'reading_heading:' + item.id });
      c.feedback = { ok: true, attemptId: eloRes.attemptId, mode: c.mode, eloHtml: UI.buildEloMetricHtml(eloRes), pickedIndex: pickedIdx, sourceTag: item.sourceTag, bookNum: item.bookNum, analysis: item.analysis || null, title: okHeadline(c, dealRes, ''), bodyHtml: Engine.escapeHtml(item.explanation), paraphraseText: paraText };
    } else {
      const hit = applyEnemyCounter(1);
      Engine.recordMistake({ mode: 'reading_heading', itemId: item.id, parentId: item.id, itemSnapshot: item.isAiGenerated ? item : null, label: item.topic, trap: '主旨偏离', correctAnswer: item.options[item.correctIndex], userAnswer: item.options[pickedIdx], paraphrase: item.paraphrase });
      c.feedback = { ok: false, attemptId: eloRes.attemptId, mode: c.mode, selectedErrorTag: '', eloHtml: UI.buildEloMetricHtml(eloRes), pickedIndex: pickedIdx, sourceTag: item.sourceTag, bookNum: item.bookNum, analysis: item.analysis || null, title: badHeadline(c, hit), bodyHtml: '正确主旨：<strong>' + Engine.escapeHtml(item.options[item.correctIndex]) + '</strong><br>' + Engine.escapeHtml(item.explanation), paraphraseText: paraText, autopsyContext: { modeLabel: '雅思阅读段落主旨', prompt: item.paragraph, userAnswer: item.options[pickedIdx], correctAnswer: item.options[item.correctIndex], note: item.explanation } };
    }
    notifyDailyResolution(c, ok, 'reading_heading:' + item.id, dealRes);
    renderCombatBody();
  }

  function submitMapPin(pinId) {
    const c = state.combat;
    if (!c || !c.item || c.turnResolved || c.loadingAi) return;
    c.turnResolved = true;
    const mission = c.item.missions[c.subIndex] || c.item.missions[0]; Sound.stopSpeech();
    const timeMs = UI.getRoundElapsedMs(); UI.stopRoundTimer();
    const ok = pinId === mission.correctPin;
    const exactItemKey = c.item.id + '#' + c.subIndex;
    const eloRes = Engine.recordAttempt(state.run, {
      mode: 'listening_map', skill: 'listening', itemKey: exactItemKey, band: c.item.band,
      sourceTag: c.item.sourceTag || c.item.title, correct: ok, timeMs: timeMs,
      overtimeShield: c.overtimeShieldTotal || 0,
      usedHint: c.usedHintThisRound || c.dictationHintRevealed,
      userAnswer: '坐标 ' + pinId, correctAnswer: '坐标 ' + mission.correctPin
    });
    let dealRes = null;
    if (ok) {
      dealRes = dealDamageToEnemy(20, { isCrit: !c.usedSlowThisTurn && !eloRes.overtime, itemId: exactItemKey, itemKey: 'listening_map:' + exactItemKey });
      c.feedback = { ok: true, attemptId: eloRes.attemptId, mode: c.mode, eloHtml: UI.buildEloMetricHtml(eloRes), sourceTag: c.item.sourceTag, bookNum: c.item.bookNum, analysis: mission.analysis || null, pickedPin: pinId, title: okHeadline(c, dealRes, ''), bodyHtml: Engine.escapeHtml(mission.explanation) + '<br><span class="muted-note">路径关键词：' + Engine.escapeHtml(mission.keywords) + '</span>' };
    } else {
      const hit = applyEnemyCounter(1);
      Engine.recordMistake({ mode: 'listening_map', itemId: exactItemKey, parentId: c.item.id, subIndex: c.subIndex, label: c.item.title + ' · ' + mission.target, trap: '方位定位', correctAnswer: '坐标 ' + mission.correctPin, userAnswer: '坐标 ' + pinId });
      c.feedback = { ok: false, attemptId: eloRes.attemptId, mode: c.mode, selectedErrorTag: '', eloHtml: UI.buildEloMetricHtml(eloRes), sourceTag: c.item.sourceTag, bookNum: c.item.bookNum, analysis: mission.analysis || null, pickedPin: pinId, title: badHeadline(c, hit), bodyHtml: '正确坐标：<strong>' + mission.correctPin + '</strong>。' + Engine.escapeHtml(mission.explanation), autopsyContext: { modeLabel: '雅思听力地图题', prompt: mission.target + ' | ' + mission.spoken, userAnswer: pinId, correctAnswer: mission.correctPin, note: mission.explanation } };
    }
    notifyDailyResolution(c, ok, 'listening_map:' + exactItemKey, dealRes);
    renderCombatBody();
  }

  function submitSummary(userChoice) {
    const c = state.combat;
    if (!c || !c.item || c.turnResolved || c.loadingAi) return;
    const item = c.item;
    const task = (item.tasks || [])[c.subIndex] || (item.tasks || [])[0];
    if (!task) return;
    c.turnResolved = true;

    const timeMs = UI.getRoundElapsedMs();
    UI.stopRoundTimer();
    const isParaMatch = item.subtype === 'para_match';
    const isWordBank = !isParaMatch && item.inputMode === 'wordbank';
    const exactItemKey = item.id + '#' + c.subIndex;

    let ok = false;
    let userLabel = '';
    let correctLabel = String(task.displayAnswer || '');
    let pickedIndex = -1;
    let pickedWord = '';

    if (isParaMatch) {
      pickedIndex = Number(userChoice);
      ok = pickedIndex === task.correctIndex;
      userLabel = (task.options && task.options[pickedIndex]) || String(pickedIndex);
      correctLabel = (task.options && task.options[task.correctIndex]) || correctLabel;
    } else if (isWordBank) {
      pickedWord = String(userChoice || '');
      ok = pickedWord.trim().toLowerCase() === correctLabel.trim().toLowerCase();
      userLabel = pickedWord || '(空)';
    } else {
      userLabel = String(userChoice || '').trim() || '(空)';
      ok = Engine.checkDictationAnswer(userChoice, task.answers || [task.displayAnswer]);
    }

    const eloRes = Engine.recordAttempt(state.run, {
      mode: 'reading_summary', skill: 'reading', itemKey: exactItemKey, band: item.band,
      sourceTag: item.sourceTag || item.topic, correct: ok, timeMs: timeMs,
      overtimeShield: c.overtimeShieldTotal || 0,
      usedHint: c.usedHintThisRound,
      userAnswer: userLabel, correctAnswer: correctLabel
    });

    let paraText = '';
    if (task.stemTerm && task.passageTerm) {
      Engine.recordParaphrase(task.stemTerm, task.passageTerm, item.topic);
      paraText = task.stemTerm + ' ↔ ' + task.passageTerm;
    }

    let dealRes = null;
    if (ok) {
      dealRes = dealDamageToEnemy(20, { isCrit: !eloRes.overtime && !c.usedHintThisRound, itemId: exactItemKey, itemKey: 'reading_summary:' + exactItemKey });
      c.feedback = {
        ok: true, attemptId: eloRes.attemptId, mode: c.mode, eloHtml: UI.buildEloMetricHtml(eloRes),
        pickedIndex: pickedIndex, pickedWord: pickedWord,
        sourceTag: item.sourceTag, bookNum: item.bookNum, analysis: task.analysis || null,
        title: okHeadline(c, dealRes, ''),
        bodyHtml: '定位 <strong>[' + Engine.escapeHtml(task.evidencePara || 'A') + '] 段</strong> · 答案 <strong>' + Engine.escapeHtml(correctLabel) + '</strong>。<br>' + Engine.escapeHtml(task.explanation),
        paraphraseText: paraText
      };
    } else {
      const hit = applyEnemyCounter(1);
      Engine.recordMistake({
        mode: 'reading_summary', itemId: exactItemKey, parentId: item.id, subIndex: c.subIndex,
        itemSnapshot: item.isAiGenerated ? item : null,
        label: item.title + ' (#' + (c.subIndex + 1) + ')',
        trap: isParaMatch ? '段落信息匹配失误' : '摘要填空定位/拼写失误',
        correctAnswer: correctLabel, userAnswer: userLabel,
        paraphrase: (task.stemTerm && task.passageTerm) ? { stem: task.stemTerm, match: task.passageTerm } : null
      });
      const diffLine = (!isParaMatch && !isWordBank)
        ? ('拼写对比：' + Engine.buildSpellingDiff(String(userChoice || ''), correctLabel) + '<br>')
        : ('正确答案：<strong>' + Engine.escapeHtml(correctLabel) + '</strong>（见 [' + Engine.escapeHtml(task.evidencePara || 'A') + '] 段）<br>');
      c.feedback = {
        ok: false, attemptId: eloRes.attemptId, mode: c.mode, selectedErrorTag: '', eloHtml: UI.buildEloMetricHtml(eloRes),
        pickedIndex: pickedIndex, pickedWord: pickedWord,
        sourceTag: item.sourceTag, bookNum: item.bookNum, analysis: task.analysis || null,
        title: badHeadline(c, hit),
        bodyHtml: diffLine + Engine.escapeHtml(task.explanation),
        paraphraseText: paraText,
        autopsyContext: {
          modeLabel: isParaMatch ? '雅思阅读段落信息匹配' : '雅思阅读摘要填空',
          prompt: (task.statement || (task.summaryBefore + '____' + task.summaryAfter)),
          userAnswer: userLabel, correctAnswer: correctLabel, note: task.explanation
        }
      };
    }
    notifyDailyResolution(c, ok, 'reading_summary:' + exactItemKey, dealRes);
    renderCombatBody();
  }

  function submitTfng(verdict) {
    const c = state.combat;
    if (!c || !c.item || c.turnResolved || c.loadingAi) return;
    c.turnResolved = true;
    const claim = c.item.claims[c.subIndex] || c.item.claims[0]; Sound.SFX.stamp();
    const timeMs = UI.getRoundElapsedMs(); UI.stopRoundTimer();
    const ok = verdict === claim.verdict;
    const exactItemKey = c.item.id + '#' + c.subIndex;
    const eloRes = Engine.recordAttempt(state.run, {
      mode: 'reading_tfng', skill: 'reading', itemKey: exactItemKey, band: c.item.band,
      sourceTag: c.item.sourceTag || c.item.title, correct: ok, timeMs: timeMs,
      overtimeShield: c.overtimeShieldTotal || 0,
      usedHint: c.usedHintThisRound,
      userAnswer: verdict, correctAnswer: claim.verdict
    });
    let paraText = '';
    if (claim.stemTerm && claim.passageTerm && claim.verdict !== 'NOT GIVEN') { Engine.recordParaphrase(claim.stemTerm, claim.passageTerm, c.item.topic); paraText = claim.stemTerm + ' ↔ ' + claim.passageTerm; }
    let dealRes = null;
    if (ok) {
      const evidenceHit = Boolean(claim.evidenceIdx && c.pinnedSentenceIdx === claim.evidenceIdx);
      dealRes = dealDamageToEnemy(20, { isCrit: evidenceHit, itemId: exactItemKey, itemKey: 'reading_tfng:' + exactItemKey });
      c.feedback = { ok: true, attemptId: eloRes.attemptId, mode: c.mode, eloHtml: UI.buildEloMetricHtml(eloRes), sourceTag: c.item.sourceTag, bookNum: c.item.bookNum, analysis: claim.analysis || null, title: okHeadline(c, dealRes, evidenceHit ? '举证暴击' : ''), bodyHtml: '结论：<strong>' + claim.verdict + '</strong>。' + Engine.escapeHtml(claim.explanation), paraphraseText: paraText };
    } else {
      const hit = applyEnemyCounter(1);
      Engine.recordMistake({ mode: 'reading_tfng', itemId: exactItemKey, parentId: c.item.id, subIndex: c.subIndex, itemSnapshot: c.item.isAiGenerated ? c.item : null, label: c.item.title + ' (#' + (c.subIndex + 1) + ')', trap: 'T/F/NG 判真失误', correctAnswer: claim.verdict, userAnswer: verdict, paraphrase: claim.verdict !== 'NOT GIVEN' ? { stem: claim.stemTerm, match: claim.passageTerm } : null });
      c.feedback = { ok: false, attemptId: eloRes.attemptId, mode: c.mode, selectedErrorTag: '', eloHtml: UI.buildEloMetricHtml(eloRes), sourceTag: c.item.sourceTag, bookNum: c.item.bookNum, analysis: claim.analysis || null, title: badHeadline(c, hit), bodyHtml: '正确答案：<strong>' + claim.verdict + '</strong>' + (claim.evidenceIdx ? '（见第 [' + claim.evidenceIdx + '] 句）' : '') + '。' + Engine.escapeHtml(claim.explanation), paraphraseText: paraText, autopsyContext: { modeLabel: '雅思阅读 T/F/NG', prompt: claim.statement, userAnswer: verdict, correctAnswer: claim.verdict, note: claim.explanation } };
    }
    notifyDailyResolution(c, ok, 'reading_tfng:' + exactItemKey, dealRes);
    renderCombatBody();
  }

  function selectSynonymSide(side, idx) {
    const c = state.combat; const s = c && c.synonymState;
    if (!c || !s || c.turnResolved || c.loadingAi || s.matchedIds.includes(idx)) return;
    Sound.SFX.click(); s.wrongFlash = null;
    if (side === 'left') s.selectedLeft = (s.selectedLeft === idx) ? null : idx;
    else s.selectedRight = (s.selectedRight === idx) ? null : idx;

    if (s.selectedLeft !== null && s.selectedRight !== null) {
      const l = s.selectedLeft, r = s.selectedRight;
      s.selectedLeft = null; s.selectedRight = null;
      if (l === r) {
        s.matchedIds.push(l);
        const pair = s.pairs[l];
        Engine.recordParaphrase(pair.stem, pair.match, c.item.topic);
        Sound.SFX.shatter(s.matchedIds.length);
        if (!c.isQuickPractice) Arena.triggerShieldBreak();
        // Per-pair same-day idempotency prevents exiting & re-entering the same synonym set to farm per-pair XP
        dealDamageToEnemy(7, {
          singleHitOnly: true,
          commitReward: true,
          itemKey: 'reading_synonym:' + c.item.id + ':pair_' + l
        });
        if (s.matchedIds.length >= s.pairs.length || (!c.isQuickPractice && c.enemy.hp <= 0)) { completeSynonymSweep(); return; }
      } else {
        s.mistakes = (s.mistakes || 0) + 1;
        s.wrongFlash = { left: l, right: r };
        const pair = s.pairs[l];
        const hit = applyEnemyCounter(0.55);
        Engine.recordMistake({ mode: 'reading_synonym', itemId: c.item.id, parentId: c.item.id, itemSnapshot: c.item.isAiGenerated ? c.item : null, label: c.item.topic, trap: '同义替换错配', correctAnswer: pair.stem + ' ↔ ' + pair.match, userAnswer: pair.stem + ' ≠ ' + s.pairs[r].match, paraphrase: { stem: pair.stem, match: pair.match } });
        // Persist a pending error-cause entry immediately so leaving mid-synonym still requires mandatory attribution!
        if (!s.pendingTempId && Engine.addPendingErrorTag) {
          s.pendingTempId = 'syn_mid_' + c.item.id + '_' + Date.now().toString(36);
          Engine.addPendingErrorTag({
            attemptId: s.pendingTempId,
            mode: 'reading_synonym',
            itemId: c.item.id,
            label: '同义替换：' + c.item.topic,
            userAnswer: pair.stem + ' ≠ ' + s.pairs[r].match,
            correctAnswer: pair.stem + ' ↔ ' + pair.match
          });
        }
        UI.showToast(c.isQuickPractice ? '配对有误，请重试' : ('配对有误，损气血 ' + hit.hpLoss));
        if (!c.isQuickPractice && state.run.hp <= 0) { finishRun(false); return; }
      }
    }
    renderCombatBody();
  }

  function completeSynonymSweep() {
    const c = state.combat;
    if (!c || c.turnResolved) return;
    c.turnResolved = true;
    const s = c.synonymState;
    const timeMs = UI.getRoundElapsedMs(); UI.stopRoundTimer();
    const allMatched = Boolean(s && s.matchedIds.length >= s.pairs.length);
    const hasMistakes = Boolean(s && (s.mistakes || 0) > 0);
    const usedHint = Boolean(c.usedHintThisRound || (s && s.usedHint));
    // Hinted sweep is NEVER cleanSweep (cannot seal nemesis or earn crit)!
    const cleanSweep = Boolean(allMatched && !hasMistakes && !usedHint);
    let eloRes = null;
    if (allMatched || hasMistakes) {
      eloRes = Engine.recordAttempt(state.run, {
        mode: 'reading_synonym', skill: 'reading', itemKey: c.item.id, band: c.item.band,
        sourceTag: c.item.sourceTag || c.item.topic, correct: cleanSweep, timeMs: timeMs,
        overtimeShield: c.overtimeShieldTotal || 0,
        usedHint: usedHint,
        userAnswer: cleanSweep ? '全对无误' : (allMatched ? ('失误 ' + s.mistakes + ' 次' + (usedHint ? '·含提示' : '')) : ('提前击杀·失误 ' + s.mistakes + ' 次')),
        correctAnswer: c.item.topic
      });
      // Replace mid-session temporary pending tag with the real attemptId recorded by recordAttempt
      if (s && s.pendingTempId && Engine.removePendingErrorTag) {
        Engine.removePendingErrorTag(s.pendingTempId);
        s.pendingTempId = '';
      }
    }
    const nemId = cleanSweep ? c.item.id : null;
    const setItemKey = 'reading_synonym:' + c.item.id;
    // Discount XP when either hint was used OR synonym mismatches occurred!
    const res = (c.isQuickPractice || c.enemy.hp > 0)
      ? dealDamageToEnemy(18, { isCrit: cleanSweep && !(eloRes && eloRes.overtime), itemId: nemId, itemKey: setItemKey, usedHint: Boolean(usedHint || hasMistakes) })
      : (nemId ? (function () {
          const nem = Engine.progressNemesis(c.mode, nemId, { timeMs: timeMs });
          if (nem.wasNemesis) UI.showToast(nem.sealed ? '旧错题连续答对 3 次，已移出错题本！' : ('旧错题复习成功！还差 ' + nem.remaining + ' 次'));
          return { dmg: 0, xpGain: 0, countsForDaily: true, extraNote: '' };
        })() : { dmg: 0, xpGain: 0, countsForDaily: true, extraNote: '' });

    const titleText = cleanSweep
      ? okHeadline(c, res, '全组零失误')
      : ('配对完成（本轮失误 ' + (s ? s.mistakes : 0) + ' 次）' + res.extraNote);
    const bodyText = cleanSweep
      ? '全部同义替换词组已自动收录进「同义替换本」。'
      : '全部词组已收录进「同义替换本」（零失误全配对才计入错题本消减）。';

    // Mandatory error-cause gate MUST trigger whenever any mistake occurred (including early-kill!)
    const feedbackOk = cleanSweep || (!hasMistakes && !allMatched);
    c.feedback = {
      ok: feedbackOk,
      attemptId: eloRes ? eloRes.attemptId : '',
      mode: c.mode,
      selectedErrorTag: '',
      eloHtml: UI.buildEloMetricHtml(eloRes),
      sourceTag: c.item.sourceTag,
      bookNum: c.item.bookNum,
      analysis: c.item.analysis || null,
      title: titleText,
      bodyHtml: bodyText
    };
    // Completing full synonym set ALWAYS advances daily progress when not a same-day duplicate
    notifyDailyResolution(c, cleanSweep, setItemKey, res, allMatched);
    renderCombatBody();
  }

  async function runMistakeAutopsy() {
    const c = state.combat;
    if (!c || !c.feedback || !c.feedback.autopsyContext || c.aiDiagnosing) return;
    if (!UI.isAiReady()) { UI.showToast('请先在设置中配置 AI 接口'); UI.openApiDialog(); return; }
    c.aiDiagnosing = true; renderCombatBody();
    try {
      const reply = await API.diagnoseMistake(c.feedback.autopsyContext);
      if (state.combat === c) { c.aiDiagnosisText = reply; c.aiDiagnosing = false; renderCombatBody(); }
    } catch (err) {
      if (state.combat === c) { c.aiDiagnosisText = 'AI 解析失败：' + err.message; c.aiDiagnosing = false; renderCombatBody(); }
    }
  }

  function selectErrorTagForFeedback(tid) {
    const c = state.combat;
    if (!c || !c.feedback || !c.feedback.attemptId) return false;
    const tag = Engine.tagAttemptError(c.feedback.attemptId, tid);
    if (!tag) return false;
    Sound.SFX.click();
    c.feedback.selectedErrorTag = tag.id;
    const keys = ['A', 'B', 'C', 'D', 'E', 'F'];
    const chips = document.querySelectorAll('[data-error-tag]');
    chips.forEach(function (b, idx) {
      const act = b.getAttribute('data-error-tag') === tag.id;
      b.classList.toggle('active', act);
      const tDef = Engine.getErrorTagById(b.getAttribute('data-error-tag'));
      b.textContent = (act ? '✓ ' : ('[' + (keys[idx] || '') + '] ')) + (tDef ? tDef.label : b.textContent);
    });
    if ($('errorTagStatus')) $('errorTagStatus').textContent = '✓ 已记录「' + tag.label + '」，将自动调整明日任务流配比';
    const box = document.querySelector('.error-tag-box');
    if (box) box.classList.remove('is-required');
    const nextBtn = $('nextTurnBtn');
    if (nextBtn) {
      nextBtn.disabled = false;
      const origLbl = nextBtn.getAttribute('data-next-label');
      if (origLbl) nextBtn.textContent = origLbl;
    }
    return true;
  }

  function handleCombatKeydown(e) {
    if ((state.view !== 'combat' && state.view !== 'daily') || !state.combat) return;
    if (document.querySelector('dialog[open]')) return;
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    const c = state.combat;
    if (c.turnResolved && c.feedback && !c.feedback.ok && c.feedback.attemptId) {
      const kIdx = ['a', 'b', 'c', 'd', 'e', 'f'].indexOf(String(e.key || '').toLowerCase());
      if (kIdx >= 0) {
        const causes = Engine.getErrorTagsForMode(c.feedback.mode || c.mode);
        if (causes[kIdx]) { e.preventDefault(); selectErrorTagForFeedback(causes[kIdx].id); return; }
      }
    }
    if (e.key === 'Enter' && c.turnResolved) { e.preventDefault(); handleCombatAdvance(); return; }
    if (!c.turnResolved && !c.loadingAi) {
      if (c.mode === 'reading_tfng') { if (e.key === '1') submitTfng('TRUE'); else if (e.key === '2') submitTfng('FALSE'); else if (e.key === '3') submitTfng('NOT GIVEN'); }
      else if (c.mode === 'listening_distractor') { const n = Number(e.key); if (n >= 1 && n <= c.item.options.length && !c.eliminatedOptions.includes(n - 1)) submitDistractor(n - 1); }
      else if (c.mode === 'reading_heading') { const n = Number(e.key); if (n >= 1 && n <= c.item.options.length && !c.eliminatedOptions.includes(n - 1)) submitHeading(n - 1); }
      else if (c.mode === 'reading_summary') {
        const task = (c.item.tasks || [])[c.subIndex] || (c.item.tasks || [])[0];
        const n = Number(e.key);
        if (task && c.item.subtype === 'para_match' && n >= 1 && n <= (task.options || []).length && !c.eliminatedOptions.includes(n - 1)) submitSummary(n - 1);
        else if (task && c.item.inputMode === 'wordbank' && n >= 1 && n <= (task.wordBank || []).length) submitSummary(task.wordBank[n - 1]);
      }
    }
  }

  UI.cancelPendingAi = cancelPendingAi;
  UI.startCombat = startCombat;
  UI.startQuickPracticeView = startQuickPracticeView;
  UI.mountDailyCombatQuestion = mountDailyCombatQuestion;
  UI.handleCombatVictory = handleCombatVictory;
  UI.finishRun = finishRun;
  UI.syncArena = syncArena;
  UI.renderCombatBody = renderCombatBody;
  UI.syncAudioButtons = syncAudioButtons;
  UI.handleCombatKeydown = handleCombatKeydown;
})(window);
