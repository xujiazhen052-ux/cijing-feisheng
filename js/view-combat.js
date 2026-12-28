(function (global) {
  'use strict';

  const UI = global.SpireUI;
  const Data = global.SpireData;
  const API = global.SpireAPI;
  const Sound = global.SpireSound;
  const Engine = global.SpireEngine;
  const Arena = global.SpireArena;
  if (!UI) return;

  const $ = UI.$;
  const state = UI.state;

  /* ==================== Combat Deck Engine ==================== */
  function freshTurnBuffs() {
    return { bonusDmg: 0, listenBonus: 0, dmgMult: 1, hitCount: 1, pierce: false, critBonus: 0, healOnCrit: 0, shieldSlamRatio: 0, goldOnHit: 0, xpBonus: 0, selfRiskHp: 0, comboScale: 0, bonusIfVuln: 0 };
  }

  function drawCards(c, count) {
    for (let i = 0; i < count; i++) {
      if (c.hand.length >= 6) break;
      if (!c.drawPile.length) {
        if (!c.discardPile.length) break;
        c.drawPile = Engine.shuffle(c.discardPile);
        c.discardPile = [];
      }
      c.hand.push(c.drawPile.pop());
    }
    Sound.SFX.cardDraw();
  }

  function startNewCombatTurn(c) {
    const run = state.run;
    c.discardPile = c.discardPile.concat(c.hand);
    c.hand = [];
    c.maxEnergy = Engine.hasRelic(run, 'brass_battery') ? 4 : 3;
    c.energy = c.maxEnergy;
    c.turnBuffs = freshTurnBuffs();
    c.intent = Engine.computeEnemyIntent(c.enemy, c.turnIndex);
    drawCards(c, 4);
  }

  function startCombat(node) {
    const run = state.run;
    Engine.advanceReviewSeq();
    const enemy = Engine.buildEnemyForNode(run, node);
    run.shield = Engine.hasRelic(run, 'iron_proofread') ? 12 : 0;
    const activeMode = enemy.isBoss ? enemy.phases[0] : enemy.combatMode;

    state.view = 'combat';
    state.combat = {
      node: node, enemy: enemy, mode: activeMode, item: null, subIndex: 0, turnIndex: 0,
      maxEnergy: Engine.hasRelic(run, 'brass_battery') ? 4 : 3, energy: 3,
      drawPile: Engine.shuffle(run.deck.slice()), hand: [], discardPile: [],
      turnBuffs: freshTurnBuffs(), playerWeak: 0, consecutiveMisses: 0,
      seenNemesisKeys: [], roundStartedAt: Date.now(), lastElapsedMs: 0, usedHintThisRound: false,
      intent: Engine.computeEnemyIntent(enemy, 0),
      turnResolved: false, feedback: null, loadingAi: false,
      firstHitHalvedUsed: false, freeSlowLeft: Engine.hasRelic(run, 'cassette_looper') ? 2 : 0,
      usedSlowThisTurn: false, blindMode: true, forceTtsFallback: false, speakingLineIdx: -1, turnSignalFlashed: false,
      pinnedSentenceIdx: null, lensHintIdx: null, lensHintPara: null, lensHintNote: '',
      eliminatedOptions: [], eliminatedPins: [], synonymState: null,
      dictationHintRevealed: false, aiDiagnosisText: '', aiDiagnosing: false
    };

    startNewCombatTurn(state.combat);
    Engine.saveRun(run);
    UI.updateTopHud();

    $('stage').innerHTML =
      '<div class="combat-wrap" id="combatWrap">' +
        '<section class="arena-stage-shell">' +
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
    if (!c || !r) return;
    const realm = Engine.getRealmInfo(Engine.loadMeta().cultivationXp).realm;
    const activeBuffCount = (c.turnBuffs.bonusDmg > 0 ? 1 : 0) + (c.turnBuffs.dmgMult > 1 ? 1 : 0) + (c.turnBuffs.hitCount > 1 ? 1 : 0) + (c.turnBuffs.pierce ? 1 : 0);

    Arena.syncState({
      heroName: r.archetypeName, heroRealm: realm.name,
      heroHp: r.hp, heroMaxHp: r.maxHp, heroShield: r.shield,
      heroCombo: r.combo, heroWeak: c.playerWeak, heroBuffCount: activeBuffCount,
      enemyIcon: c.enemy.icon || 'rune', enemyName: c.enemy.name, enemyBadge: c.enemy.badge,
      enemyHp: c.enemy.hp, enemyMaxHp: c.enemy.maxHp, enemyShield: c.enemy.shield || 0,
      enemyVuln: c.enemy.vulnerable || 0, enemyIsBoss: c.enemy.isBoss, enemyIsElite: c.enemy.isElite,
      intent: c.intent
    });

    const strip = $('arenaTopStrip');
    if (strip) {
      const modeInfo = Engine.ROOM_META[c.mode];
      const dots = c.enemy.isBoss
        ? '<span class="boss-phase-dots">' + c.enemy.phases.map(function (_, i) {
            return '<span class="phase-dot ' + (i < c.enemy.phaseIndex ? 'done' : (i === c.enemy.phaseIndex ? 'active' : '')) + '"></span>';
          }).join('') + '</span>'
        : '';
      strip.innerHTML = '<span>第 ' + r.floor + ' 境 · ' + Engine.escapeHtml(modeInfo.label) + '</span>' + dots;
    }
  }

  function applyHintReveal(c) {
    if (!c.item) return;
    c.usedHintThisRound = true;
    if (c.mode === 'reading_tfng') {
      const claim = c.item.claims[c.subIndex];
      c.lensHintIdx = claim.evidenceIdx || null;
      c.lensHintNote = claim.evidenceIdx
        ? ('天眼锁定：直指第 [' + claim.evidenceIdx + '] 句真意！')
        : '天眼扫描：通篇未见直接比较句，高度警惕 NOT GIVEN！';
    } else if (c.mode === 'reading_synonym' && c.synonymState) {
      c.synonymState.usedHint = true;
      const remaining = c.synonymState.pairs.find(function (p) { return !c.synonymState.matchedIds.includes(p.idx); });
      if (remaining) {
        c.synonymState.matchedIds.push(remaining.idx);
        Engine.recordParaphrase(remaining.stem, remaining.match, c.item.topic);
        Sound.SFX.shatter(c.synonymState.matchedIds.length);
        Arena.triggerShieldBreak();
        UI.showToast('天眼破阵：' + remaining.stem + ' ↔ ' + remaining.match);
        if (c.synonymState.matchedIds.length >= c.synonymState.pairs.length) { completeSynonymSweep(); return; }
      }
    } else if (c.mode === 'listening_distractor' || c.mode === 'reading_heading') {
      const wrongs = c.item.options.map(function (_, i) { return i; }).filter(function (i) { return i !== c.item.correctIndex && !c.eliminatedOptions.includes(i); });
      if (wrongs.length) { c.eliminatedOptions.push(Engine.pickRandom(wrongs)); UI.showToast('天眼破妄：已剔除 1 个干扰幻象！'); }
    } else if (c.mode === 'listening_map') {
      const m = c.item.missions[c.subIndex];
      const wrongs = c.item.pins.map(function (p) { return p.id; }).filter(function (id) { return id !== m.correctPin && !c.eliminatedPins.includes(id); });
      c.eliminatedPins = c.eliminatedPins.concat(Engine.shuffle(wrongs).slice(0, 2));
      UI.showToast('天眼破阵：已排除 2 处错误阵位！');
    } else if (c.mode === 'listening_dictation') {
      const ans = c.item.displayAnswer;
      c.dictationHintRevealed = true;
      c.lensHintNote = '天眼字形：' + ans[0] + ' … ' + ans[ans.length - 1] + '（共 ' + ans.length + ' 字）· ' + c.item.hint;
    } else if (c.mode === 'reading_summary') {
      const task = (c.item.tasks || [])[c.subIndex] || (c.item.tasks || [])[0];
      if (!task) return;
      c.lensHintPara = task.evidencePara || null;
      if (c.item.subtype === 'para_match' && Array.isArray(task.options)) {
        const wrongs = task.options.map(function (_, i) { return i; }).filter(function (i) { return i !== task.correctIndex && !c.eliminatedOptions.includes(i); });
        if (wrongs.length) c.eliminatedOptions.push(Engine.pickRandom(wrongs));
        c.lensHintNote = '天眼破妄：已剔除 1 个干扰段落，聚焦关键信息「' + (task.stemTerm || '') + '」';
        UI.showToast('天眼破妄：已剔除 1 个干扰段落！');
      } else {
        const ans = String(task.displayAnswer || '');
        c.lensHintNote = '天眼锁定：请精读 [' + (task.evidencePara || 'A') + '] 段！线索：' + (task.stemTerm || '') + (ans ? ('（首字母 ' + ans[0] + '，共 ' + ans.length + ' 字母）') : '');
        UI.showToast('天眼锁定目标证据段 [' + (task.evidencePara || 'A') + ']！');
      }
    }
  }

  function playCard(handIdx) {
    const c = state.combat;
    const run = state.run;
    if (!c || c.turnResolved || c.loadingAi) return;
    const inst = c.hand[handIdx];
    if (!inst) return;
    const def = Engine.getCardDef(inst);
    if (!def) return;
    if (c.energy < def.cost) { UI.showToast('灵力不足！当前仅余 ' + c.energy + ' 灵力'); return; }

    c.energy -= def.cost;
    c.hand.splice(handIdx, 1);
    c.discardPile.push(inst);
    run.runStats.cardsPlayed += 1;
    Sound.SFX.cardPlay(def.type);

    const ef = def.effect || {};
    const callouts = [];

    if (ef.shield) { run.shield += ef.shield; callouts.push('+' + ef.shield + ' 灵盾'); }
    if (ef.heal) { const gain = Math.min(run.maxHp - run.hp, ef.heal); run.hp += gain; if (gain > 0) Arena.triggerHeal(gain); callouts.push('+' + gain + ' 气血'); }
    if (ef.cleanse && c.playerWeak > 0) { c.playerWeak = 0; callouts.push('清心驱弱'); }
    if (ef.gainEnergy) { c.energy += ef.gainEnergy; callouts.push('+' + ef.gainEnergy + ' 灵力'); }
    if (ef.energyIfCombo && run.combo >= 2) { c.energy += ef.energyIfCombo; callouts.push('连击聚灵 +' + ef.energyIfCombo); }
    if (ef.bonusDmg) { c.turnBuffs.bonusDmg += ef.bonusDmg; callouts.push('剑气 +' + ef.bonusDmg); }
    if (ef.listenBonus) c.turnBuffs.listenBonus += ef.listenBonus;
    if (ef.hitCount && ef.hitCount > 1) { c.turnBuffs.hitCount += (ef.hitCount - 1); callouts.push(c.turnBuffs.hitCount + '连剑势!'); }
    if (ef.pierce) { c.turnBuffs.pierce = true; callouts.push('破甲剑意'); }
    if (ef.dmgMult && ef.dmgMult > 1) { c.turnBuffs.dmgMult = Number((c.turnBuffs.dmgMult * ef.dmgMult).toFixed(2)); callouts.push('剑气 ×' + c.turnBuffs.dmgMult); }
    if (ef.critBonus) { c.turnBuffs.critBonus += ef.critBonus; callouts.push('暴击 +' + ef.critBonus); }
    if (ef.healOnCrit) c.turnBuffs.healOnCrit += ef.healOnCrit;
    if (ef.shieldSlamRatio) { c.turnBuffs.shieldSlamRatio = Math.max(c.turnBuffs.shieldSlamRatio, ef.shieldSlamRatio); callouts.push('太极反震就绪'); }
    if (ef.goldOnHit) c.turnBuffs.goldOnHit += ef.goldOnHit;
    if (ef.xpBonus) c.turnBuffs.xpBonus += ef.xpBonus;
    if (ef.selfRiskHp) c.turnBuffs.selfRiskHp += ef.selfRiskHp;
    if (ef.comboScale) c.turnBuffs.comboScale += ef.comboScale;
    if (ef.bonusIfVuln) c.turnBuffs.bonusIfVuln += ef.bonusIfVuln;
    if (ef.applyVulnerable) { c.enemy.vulnerable = (c.enemy.vulnerable || 0) + ef.applyVulnerable; callouts.push('识破破绽'); }

    if (ef.stripEnemyShield || ef.directDmg) {
      let broke = false;
      if (ef.stripEnemyShield && c.enemy.shield > 0) { c.enemy.shield = 0; broke = true; }
      if (ef.directDmg) {
        const d = c.enemy.vulnerable > 0 ? Math.round(ef.directDmg * 1.5) : ef.directDmg;
        c.enemy.hp = Math.max(0, c.enemy.hp - d);
        run.runStats.damageDealt += d;
        Arena.triggerDirectSpell(d, broke);
      }
    } else {
      Arena.triggerCardSpell(def.type, callouts[0] || def.name);
    }

    if (ef.slowAudio && c.mode.startsWith('listening')) playCurrentCombatAudio(0.78);
    if (ef.revealHint) applyHintReveal(c);
    if (ef.draw) drawCards(c, ef.draw);

    Engine.saveRun(run);
    UI.updateTopHud();
    syncArena();

    if (c.enemy.hp <= 0) {
      c.turnResolved = true;
      UI.stopRoundTimer();
      Sound.stopSpeech();
      UI.awardCultivation(12, true);
      c.feedback = { ok: true, title: '仙法直击斩灭心魔！', bodyHtml: '你施展「' + Engine.escapeHtml(def.name) + '」终结了本场斗法。' };
    }
    renderCombatBody();
  }

  function loadNextRoundItem(forceAi) {
    const c = state.combat;
    const run = state.run;
    if (!c) return;

    if (c.enemy.isBoss) {
      const hpRatio = c.enemy.hp / c.enemy.maxHp;
      let targetPhase = hpRatio <= 0.34 ? 2 : (hpRatio <= 0.67 ? 1 : 0);
      if (targetPhase !== c.enemy.phaseIndex) {
        c.enemy.phaseIndex = targetPhase;
        c.mode = c.enemy.phases[targetPhase];
        UI.showToast('雷劫变幻至第 ' + (targetPhase + 1) + ' 重：' + Engine.ROOM_META[c.mode].label);
      }
    }

    c.turnResolved = false; c.feedback = null; c.usedSlowThisTurn = false;
    c.usedHintThisRound = false; c.forceTtsFallback = false;
    c.speakingLineIdx = -1; c.turnSignalFlashed = false;
    c.pinnedSentenceIdx = null; c.lensHintIdx = null; c.lensHintPara = null; c.lensHintNote = '';
    c.eliminatedOptions = []; c.eliminatedPins = [];
    c.dictationHintRevealed = false; c.aiDiagnosisText = ''; c.aiDiagnosing = false;

    if (c.enemy.isElite && !forceAi) {
      const dueCur = Engine.getDueNemeses(c.mode, c.seenNemesisKeys, false);
      if (!dueCur.length) {
        const dueOther = Engine.getDueNemeses(null, c.seenNemesisKeys, false);
        if (dueOther.length) {
          c.mode = dueOther[0].nem.mode;
          c.enemy.badge = '心魔劫 · ' + Engine.ROOM_META[c.mode].short;
        }
      }
    }

    const pickOpts = { excludeNemesisKeys: c.seenNemesisKeys };
    const cfg = API.loadConfig();
    const canAi = c.mode !== 'listening_map' && (cfg.protocol === 'antigravity' ? state.serverInfo.agyInstalled : API.isReady(cfg));
    if (forceAi || (cfg.autoAiRooms && canAi)) {
      c.loadingAi = true;
      UI.stopRoundTimer();
      syncArena();
      renderCombatBody();
      const weakWords = Engine.loadMeta().nemesisPool.map(function (m) { return m.correctAnswer; }).filter(Boolean);
      API.generateEncounter(c.mode, { band: cfg.targetBand, topic: cfg.customTopic, weakWords: weakWords })
        .then(function (aiItem) {
          if (state.combat !== c) return;
          c.loadingAi = false;
          applyEncounterItem(aiItem);
          UI.showToast('灵枢 AI 已推演全新 Band ' + (aiItem.band || cfg.targetBand) + ' 试炼');
        })
        .catch(function (err) {
          if (state.combat !== c) return;
          c.loadingAi = false;
          UI.showToast('AI 推演异常，已无缝切回内置题库：' + err.message);
          applyEncounterItem(Engine.pickFromBank(run, c.mode, c.enemy.isElite, pickOpts));
        });
      return;
    }

    applyEncounterItem(Engine.pickFromBank(run, c.mode, c.enemy.isElite, pickOpts));
  }

  function applyEncounterItem(item) {
    const c = state.combat;
    const run = state.run;
    c.item = item;
    c.subIndex = (item && typeof item.initialSubIndex === 'number') ? item.initialSubIndex : 0;
    c.usedHintThisRound = false;
    if (item && item.nemesisKey && !c.seenNemesisKeys.includes(item.nemesisKey)) {
      c.seenNemesisKeys.push(item.nemesisKey);
    }

    if (c.mode === 'reading_synonym') {
      const pairs = (item.pairs || []).map(function (p, i) { return { idx: i, stem: p.stem, match: p.match, note: p.note || '' }; });
      c.synonymState = { pairs: pairs, rightOrder: Engine.shuffle(pairs.map(function (p) { return p.idx; })), matchedIds: [], selectedLeft: null, selectedRight: null, wrongFlash: null, mistakes: 0, usedHint: false };
      if (Engine.hasRelic(run, 'paraphrase_compass') && pairs.length > 1) {
        c.synonymState.matchedIds.push(0);
        run.shield += 8;
        Arena.triggerCardSpell('defense', '万象罗盘 +8盾');
      }
    } else c.synonymState = null;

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
      btn.textContent = '⏹ 停止播报';
    } else {
      const m = state.combat.mode;
      btn.textContent = m === 'listening_distractor' ? '▶ 聆听对话' : (m === 'listening_map' ? '▶ 听方位指引' : '▶ 聆听灵音');
    }
  }

  function formatClipSec(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return mm + ':' + ss;
  }

  function hasRealClipForItem(item) {
    return Boolean(item && item.audioId && typeof item.startSec === 'number' && typeof item.endSec === 'number' && Sound.hasAudioClip(item.audioId));
  }

  function renderAudioSourceBadge(item, forceTts) {
    if (hasRealClipForItem(item) && !forceTts) {
      const spanText = formatClipSec(item.startSec) + '–' + formatClipSec(item.endSec);
      const label = (item.accentLabel || '剑雅真题原声切片') + ' · ' + spanText;
      return '<span class="audio-source-pill real" title="直接流式播放本地剑雅官方原声 MP3 精确片段">🎧 ' + Engine.escapeHtml(label) + '</span>';
    }
    if (item && item.audioId && !Sound.hasAudioClip(item.audioId)) {
      return '<span class="audio-source-pill tts" title="完整本地版挂载剑雅 MP3 后将自动播放官方原声切片">🔊 离线语音兜底（完整版播原声）</span>';
    }
    return '<span class="audio-source-pill tts">🔊 ' + Engine.escapeHtml(Sound.getTtsEngineLabel()) + '</span>';
  }

  async function playCurrentCombatAudio(rate, isAuto) {
    const c = state.combat;
    if (!c || !c.item) return;
    const speed = rate || 0.96;

    const handleBlocked = function () {
      if (isAuto) UI.showToast('浏览器已拦截自动发声，请点击「▶ 聆听灵音」播放');
    };
    const handleErr = function () {
      UI.showToast('语音播报失败，请确认本地语音服务已开启，或点击显露文本查看');
    };

    const useRealClip = hasRealClipForItem(c.item) && !c.forceTtsFallback;

    if (c.mode === 'listening_dictation') {
      UI.startWaveAnim('combatWaveCanvas');
      if (useRealClip) {
        const ok = await Sound.speakClip(c.item.audioId, c.item.startSec, c.item.endSec, {
          rate: speed,
          onAutoplayBlocked: handleBlocked
        });
        if (ok) return;
      }
      Sound.speakText(c.item.spoken, { rate: speed, onAutoplayBlocked: handleBlocked, onError: handleErr });
    } else if (c.mode === 'listening_map') {
      Sound.speakText((c.item.missions[c.subIndex] || c.item.missions[0]).spoken, { rate: speed, onAutoplayBlocked: handleBlocked, onError: handleErr });
      UI.startWaveAnim('combatWaveCanvas');
    } else if (c.mode === 'listening_distractor') {
      c.speakingLineIdx = 0; c.turnSignalFlashed = false;
      UI.startWaveAnim('combatWaveCanvas');
      const onLineStart = function (idx, line) {
        if (state.combat !== c) return;
        c.speakingLineIdx = idx;
        if (line && line.isTurnSignal && Engine.hasRelic(state.run, 'but_bell')) {
          c.turnSignalFlashed = true;
          Sound.SFX.alert();
          UI.showToast('破妄铜铃鸣响：识破转折词「' + (c.item.turnSignalWord || 'However') + '」！');
        }
        highlightDialogueLine(idx, Boolean(line && line.isTurnSignal));
      };
      const onComplete = function () { if (state.combat === c) { c.speakingLineIdx = -1; highlightDialogueLine(-1, false); } };

      if (useRealClip) {
        const ok = await Sound.speakClip(c.item.audioId, c.item.startSec, c.item.endSec, {
          rate: speed,
          lines: c.item.lines,
          onAutoplayBlocked: handleBlocked,
          onLineStart: onLineStart,
          onComplete: onComplete
        });
        if (ok) return;
      }
      Sound.speakDialogue(c.item.lines, {
        rate: speed,
        onAutoplayBlocked: handleBlocked,
        onError: handleErr,
        onLineStart: onLineStart,
        onComplete: onComplete
      });
    }
  }

  function highlightDialogueLine(activeIdx, isTurn) {
    document.querySelectorAll('.dialogue-line').forEach(function (el, i) {
      el.classList.toggle('speaking', i === activeIdx);
      if (i === activeIdx && isTurn && Engine.hasRelic(state.run, 'but_bell')) el.classList.add('turn-alert');
    });
    const banner = $('turnSignalBanner');
    if (banner && isTurn && Engine.hasRelic(state.run, 'but_bell')) banner.hidden = false;
  }

  /* ==================== Combat Resolution & Damage ==================== */
  function dealDamageToEnemy(baseDamage, options) {
    const opts = options || {};
    const run = state.run;
    const c = state.combat;
    const tb = c.turnBuffs;
    const isListening = c.mode.startsWith('listening');

    run.combo += 1;
    c.consecutiveMisses = 0;
    if (run.combo > run.maxCombo) run.maxCombo = run.combo;

    let perHit = baseDamage + (isListening ? run.listeningBonus : run.readingBonus) + Math.min(12, (run.combo - 1) * 3);
    perHit += tb.bonusDmg + (isListening ? tb.listenBonus : 0);
    if (tb.comboScale) perHit += tb.comboScale * run.combo;
    if (tb.shieldSlamRatio && run.shield > 0) perHit += Math.round(run.shield * tb.shieldSlamRatio);
    if (tb.bonusIfVuln && c.enemy.vulnerable > 0) perHit += tb.bonusIfVuln;
    if (opts.bonus) perHit += opts.bonus;
    if (opts.isCrit) {
      perHit = Math.round((perHit + tb.critBonus) * 1.35);
      run.runStats.crits += 1;
      if (tb.healOnCrit) {
        const hg = Math.min(run.maxHp - run.hp, tb.healOnCrit);
        run.hp += hg;
        if (hg > 0) Arena.triggerHeal(hg);
      }
    }
    if (tb.dmgMult > 1) perHit = Math.round(perHit * tb.dmgMult);
    if (c.enemy.vulnerable > 0) perHit = Math.round(perHit * 1.5);
    if (c.playerWeak > 0) perHit = Math.max(4, Math.round(perHit * 0.8));

    let totalHpDmg = 0;
    const hits = opts.singleHitOnly ? 1 : Math.max(1, tb.hitCount);
    for (let h = 0; h < hits; h++) {
      let dmg = perHit;
      if (!tb.pierce && c.enemy.shield > 0) {
        const absorbed = Math.min(c.enemy.shield, dmg);
        c.enemy.shield -= absorbed;
        dmg -= absorbed;
      }
      c.enemy.hp = Math.max(0, c.enemy.hp - dmg);
      totalHpDmg += dmg;
      run.runStats.damageDealt += dmg;

      (function (delayMs, dVal, critFlag) {
        setTimeout(function () {
          if (critFlag) Sound.SFX.crit(); else Sound.SFX.hit(run.combo);
          Arena.triggerPlayerStrike(dVal, critFlag, isListening ? 'sonic' : 'slash');
        }, delayMs);
      })(h * 200, dmg, opts.isCrit);
    }

    let xpGain = opts.singleHitOnly ? 6 : (opts.isCrit ? 18 : 12);
    xpGain += (tb.xpBonus || 0) + (opts.extraXp || 0);
    if (tb.goldOnHit) { run.gold += tb.goldOnHit; Sound.SFX.coin(); }

    let extraNotes = ['+' + xpGain + ' 修为'];
    if (hits > 1) extraNotes.push(hits + ' 连斩');
    if (Engine.hasRelic(run, 'steady_watch') && run.combo >= 2) { run.shield += 5; extraNotes.push('青玉佩 +5盾'); }
    if (Engine.hasRelic(run, 'combo_metronome') && run.combo > 0 && run.combo % 3 === 0) {
      c.enemy.hp = Math.max(0, c.enemy.hp - 16);
      run.runStats.damageDealt += 16;
      extraNotes.push('玉磬剑芒 +16');
      setTimeout(function () { Arena.triggerDirectSpell(16, false); }, 250);
    }
    if (opts.grantShield) run.shield += opts.grantShield;

    if (opts.itemId) {
      const nem = Engine.progressNemesis(c.mode, opts.itemId);
      if (nem.wasNemesis) {
        run.runStats.nemesisDefeated += 1;
        xpGain += Engine.hasRelic(run, 'nemesis_bounty') ? 16 : 8;
        if (Engine.hasRelic(run, 'nemesis_bounty')) {
          run.hp = Math.min(run.maxHp, run.hp + 10);
          run.gold += 25;
          Arena.triggerHeal(10);
        }
        UI.showToast(nem.sealed ? '心魔间隔三斩功成，彻底涤荡！' : ('成功压制心魔！尚余 ' + nem.remaining + ' 次间隔复试'));
      }
    }

    if (c.enemy.hp > 0 && c.intent && c.intent.kind === 'shield' && !opts.singleHitOnly) {
      c.enemy.shield = (c.enemy.shield || 0) + Math.round(c.intent.shield * 0.5);
    }

    UI.awardCultivation(xpGain, true);
    Engine.saveRun(run);
    UI.updateTopHud();
    syncArena();

    return { dmg: totalHpDmg, extraNote: ' · ' + extraNotes.join(' · ') };
  }

  function applyEnemyCounter(multiplier) {
    const run = state.run;
    const c = state.combat;
    run.combo = 0;
    c.consecutiveMisses = (c.consecutiveMisses || 0) + 1;

    const intent = c.intent || { kind: 'attack', dmg: c.enemy.atk, shield: 0 };
    if (intent.shield) c.enemy.shield = (c.enemy.shield || 0) + intent.shield;
    if (intent.weaken) c.playerWeak += intent.weaken;

    const streakMult = 1 + Math.min(0.6, (c.consecutiveMisses - 1) * 0.2);
    let rawAtk = Math.max(5, Math.round((intent.dmg || c.enemy.atk) * (multiplier || 1) * streakMult)) + (c.turnBuffs.selfRiskHp || 0);
    let halfNote = c.consecutiveMisses >= 2 ? ('（连错反噬 +' + Math.round((streakMult - 1) * 100) + '%）') : '';
    if (Engine.hasRelic(run, 'steady_watch') && !c.firstHitHalvedUsed) {
      c.firstHitHalvedUsed = true;
      rawAtk = Math.ceil(rawAtk * 0.5);
      halfNote += '（青玉佩减伤 50%）';
    }

    const blocked = Math.min(run.shield, rawAtk);
    run.shield -= blocked;
    const hpLoss = rawAtk - blocked;
    run.hp = Math.max(0, run.hp - hpLoss);

    Sound.SFX.hurt();
    Arena.triggerEnemyStrike(hpLoss, blocked);
    Engine.saveRun(run);
    UI.updateTopHud();
    syncArena();
    return { rawAtk: rawAtk, blocked: blocked, hpLoss: hpLoss, halfNote: halfNote };
  }

  function handleCombatAdvance() {
    const run = state.run;
    const c = state.combat;
    if (!c) return;
    if (run.hp <= 0) { finishRun(false); return; }
    if (c.enemy.hp <= 0) { handleCombatVictory(); return; }

    if (c.enemy.vulnerable > 0) c.enemy.vulnerable -= 1;
    if (c.playerWeak > 0) c.playerWeak -= 1;
    c.turnIndex += 1;
    startNewCombatTurn(c);

    if (c.mode === 'reading_tfng' && c.item && !c.item.isNemesisRevenge && c.subIndex + 1 < c.item.claims.length) {
      c.subIndex += 1; c.turnResolved = false; c.feedback = null; c.pinnedSentenceIdx = null; c.lensHintIdx = null; c.lensHintNote = ''; c.aiDiagnosisText = ''; c.usedHintThisRound = false;
      UI.startRoundTimer(); syncArena(); renderCombatBody(); return;
    }
    if (c.mode === 'listening_map' && c.item && !c.item.isNemesisRevenge && c.subIndex + 1 < c.item.missions.length) {
      c.subIndex += 1; c.turnResolved = false; c.feedback = null; c.eliminatedPins = []; c.aiDiagnosisText = ''; c.usedHintThisRound = false;
      UI.startRoundTimer(); syncArena(); renderCombatBody();
      setTimeout(function () { playCurrentCombatAudio(0.96); }, 220);
      return;
    }
    if (c.mode === 'reading_summary' && c.item && !c.item.isNemesisRevenge && c.subIndex + 1 < (c.item.tasks || []).length) {
      c.subIndex += 1; c.turnResolved = false; c.feedback = null; c.lensHintPara = null; c.lensHintNote = ''; c.eliminatedOptions = []; c.aiDiagnosisText = ''; c.usedHintThisRound = false;
      UI.startRoundTimer(); syncArena(); renderCombatBody(); return;
    }
    loadNextRoundItem(false);
  }

  function handleCombatVictory() {
    Sound.stopSpeech();
    UI.stopWaveAnim();
    UI.stopRoundTimer();
    Arena.detach();
    Sound.SFX.victory();

    const run = state.run;
    const c = state.combat;
    run.runStats.roomsCleared += 1;

    const clearXp = c.enemy.isBoss ? 120 : (c.enemy.isElite ? 52 : 26);
    const cultRes = UI.awardCultivation(clearXp, false);

    if (c.enemy.isBoss) { finishRun(true); return; }

    const goldGain = c.enemy.isElite ? 82 : 46;
    run.gold += goldGain;

    let relicReward = null;
    if (c.enemy.isElite) {
      const unowned = Engine.getUnownedRelics(run);
      if (unowned.length) { relicReward = Engine.pickRandom(unowned); Engine.addRelic(run, relicReward); }
    }

    state.lootData = {
      enemyName: c.enemy.name, goldGain: goldGain, xpGain: clearXp,
      brokeThrough: cultRes.brokeThrough ? cultRes.realm.name : '',
      relicReward: relicReward, draftCards: Engine.draftRewardCards(3, c.enemy.isElite)
    };
    state.view = 'loot';
    Engine.saveRun(run);
    UI.updateTopHud();
    UI.renderLoot();
  }

  function finishRun(isVictory) {
    Sound.stopSpeech();
    UI.stopWaveAnim();
    UI.stopRoundTimer();
    Arena.detach();
    if (isVictory) Sound.SFX.breakthrough();
    else Sound.SFX.defeat();

    const run = state.run;
    run.status = isVictory ? 'victory' : 'defeat';
    const meta = Engine.loadMeta();
    if (isVictory) meta.victories += 1;
    Engine.saveMeta(meta);
    Engine.saveRun(null);

    state.view = 'end';
    UI.updateTopHud();
    UI.renderEndScreen(isVictory);
  }

  /* ==================== Combat Potions ==================== */
  function usePotionInCombat(slotIdx) {
    const run = state.run;
    const c = state.combat;
    if (!c || c.turnResolved || c.loadingAi) return;
    const pid = run.potions[slotIdx];
    if (!pid) return;

    if (pid === 'slow_tape') {
      if (!c.mode.startsWith('listening')) { UI.showToast('缓音灵露适用于听力秘境'); return; }
      run.potions.splice(slotIdx, 1); c.dictationHintRevealed = true;
      Sound.SFX.shield(); playCurrentCombatAudio(0.78);
      UI.showToast('服下缓音灵露：0.78× 慢放并显露线索');
    } else if (pid === 'evidence_lens') {
      run.potions.splice(slotIdx, 1); Sound.SFX.shield(); applyHintReveal(c);
    } else if (pid === 'shield_flask') {
      run.potions.splice(slotIdx, 1); run.shield += 18;
      Sound.SFX.shield(); Arena.triggerCardSpell('defense', '+18 护体灵盾');
    } else if (pid === 'heal_brew') {
      run.potions.splice(slotIdx, 1); const gain = Math.min(run.maxHp - run.hp, 20); run.hp += gain;
      Sound.SFX.heal(); Arena.triggerHeal(gain);
    }

    Engine.saveRun(run);
    UI.updateTopHud();
    syncArena();
    renderCombatBody();
  }

  /* ==================== Render Combat Body & 7 IELTS Desks ==================== */
  function renderCombatBody() {
    const body = $('combatBody');
    const c = state.combat;
    const run = state.run;
    if (!body || !c) return;

    const isFocus = Engine.getPlayMode() === 'focus';
    const paceActive = Engine.isPacePressureActive(null, c.enemy);
    const wrap = $('combatWrap');
    if (wrap) wrap.classList.toggle('focus-mode-combat', isFocus);

    const deskHtml = c.loadingAi
      ? '<section class="encounter-desk"><h2>灵枢 AI 正在推演全新真题秘境…</h2><p class="muted-note">正在凝炼符合当前目标分数段的语料、转折陷阱与同义替换解析，请稍候。</p></section>'
      : renderEncounterDesk();

    if (isFocus) {
      const pacePill = paceActive
        ? '<span class="pace-status-chip">⚡ 劫压计时生效：超时敌方凝盾</span>'
        : '<span class="muted-note">金丹期或 Boss 战自动开启超时凝盾节奏训练</span>';
      body.innerHTML =
        '<div class="focus-tactical-bar">' +
          '<div class="dock-left">' +
            '<span class="focus-mode-badge">🪷 清心试炼模式</span>' +
            pacePill +
          '</div>' +
          '<div class="dock-right">' +
            '<button type="button" class="ghost-btn" id="focusHintBtn"' + (c.turnResolved || c.loadingAi || c.usedHintThisRound ? ' disabled' : '') + '>💡 线索提示</button>' +
            (c.mode !== 'listening_map' ? '<button type="button" class="ghost-btn" id="forgeAiQuestionBtn"' + (c.loadingAi ? ' disabled' : '') + '>✨ 灵枢推演新题</button>' : '') +
            '<button type="button" class="ghost-btn" id="switchCombatPlayModeBtn">切剑意肉鸽</button>' +
          '</div>' +
        '</div>' +
        deskHtml;
      bindCombatEvents();
      return;
    }

    const tb = c.turnBuffs;
    const buffs = [];
    if (tb.bonusDmg) buffs.push('<span class="buff-item">剑气 +' + tb.bonusDmg + '</span>');
    if (tb.listenBonus) buffs.push('<span class="buff-item">听音 +' + tb.listenBonus + '</span>');
    if (tb.hitCount > 1) buffs.push('<span class="buff-item">' + tb.hitCount + ' 连剑势</span>');
    if (tb.dmgMult > 1) buffs.push('<span class="buff-item risk">问道 ×' + tb.dmgMult + '</span>');
    if (tb.pierce) buffs.push('<span class="buff-item">无视敌盾</span>');
    if (tb.shieldSlamRatio) buffs.push('<span class="buff-item">太极反震 ' + Math.round(tb.shieldSlamRatio * 100) + '%</span>');
    if (tb.critBonus) buffs.push('<span class="buff-item">暴击 +' + tb.critBonus + '</span>');
    if (tb.comboScale) buffs.push('<span class="buff-item">连霄剑潮</span>');
    if (tb.goldOnHit) buffs.push('<span class="buff-item">聚灵 +' + tb.goldOnHit + '</span>');

    const potionsHtml = run.potions.map(function (pid, idx) {
      const p = Data.POTIONS[pid];
      return '<button type="button" class="potion-btn" data-use-potion="' + idx + '"' + (c.turnResolved || c.loadingAi ? ' disabled' : '') + ' title="' + Engine.escapeHtml(p.desc) + '">' + Engine.escapeHtml(p.name) + '</button>';
    }).join('');

    const hotkeys = ['Q', 'W', 'E', 'R', 'T', 'Y'];
    const handCount = c.hand.length;
    const handHtml = handCount
      ? c.hand.map(function (inst, idx) {
          const def = Engine.getCardDef(inst);
          const mid = (handCount - 1) / 2;
          const tilt = Number(((idx - mid) * 2.3).toFixed(1));
          return UI.renderCardHtml(inst, { tilt: tilt, disabled: c.turnResolved || c.loadingAi || c.energy < def.cost, hotkey: hotkeys[idx] || '', attr: 'data-play-card="' + idx + '"' });
        }).join('')
      : '<div class="muted-note" style="align-self:center;">本回合仙法已尽数施展，作答上方雅思试炼即可斩出剑气并增进修为！</div>';

    body.innerHTML =
      '<div class="tactical-dock">' +
        '<div class="dock-left">' +
          '<div class="energy-orb" title="每回合回复灵力，用于施展下方仙法卡牌">灵力 ' + c.energy + ' / ' + c.maxEnergy + '</div>' +
          '<div class="buff-strip">' + (buffs.length ? buffs.join('') : '<span class="muted-note">先打出下方仙法叠护盾/剑气/天眼，再作答雅思试炼斩魔增修为</span>') + '</div>' +
        '</div>' +
        '<div class="dock-right">' +
          potionsHtml +
          (c.mode !== 'listening_map' ? '<button type="button" class="ghost-btn" id="forgeAiQuestionBtn"' + (c.loadingAi ? ' disabled' : '') + '>✨ 灵枢推演新题</button>' : '') +
          '<button type="button" class="ghost-btn" id="switchCombatPlayModeBtn" title="切至零卡牌清心试炼模式">🪷 清心模式</button>' +
        '</div>' +
      '</div>' +
      deskHtml +
      '<section class="hand-dock" aria-label="仙法手牌区">' +
        '<button type="button" class="pile-counter" id="drawPileBtn" title="点击检视本命牌库"><span class="pile-num">' + c.drawPile.length + '</span><span class="pile-label">牌库</span></button>' +
        '<div class="card-hand">' + handHtml + '</div>' +
        '<button type="button" class="pile-counter" id="discardPileBtn" title="点击检视本命牌库"><span class="pile-num">' + c.discardPile.length + '</span><span class="pile-label">已用</span></button>' +
      '</section>';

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
    const doubleHint = (Engine.hasRelic(state.run, 'double_lens') && Engine.hasDoubleLetter(item.displayAnswer))
      ? '<div class="relic-hint-line">双纹灵镜映照：答案含双写字母 → <code>' + Engine.escapeHtml(Engine.buildDoubleLetterMask(item.displayAnswer)) + '</code></div>'
      : '';
    const extraHint = (c.dictationHintRevealed || c.lensHintNote)
      ? '<div class="relic-hint-line">' + Engine.escapeHtml(c.lensHintNote || ('线索：' + item.hint)) + '</div>'
      : '';

    const tagBadge = item.sourceTag ? '<span class="source-tag-inline">' + Engine.escapeHtml(item.sourceTag) + '</span>' : '';
    const nemBadge = item.isNemesisRevenge ? '<span class="nemesis-revenge-badge">心魔复试</span>' : '';
    const clipToggleBtn = hasRealClipForItem(item)
      ? '<button type="button" class="ghost-btn" id="toggleAudioSourceBtn" title="在官方真题原声与离线 TTS 间切换">' + (c.forceTtsFallback ? '切回真题原声' : '切 TTS 兜底') + '</button>'
      : '';
    return '<section class="encounter-desk">' +
      '<div class="encounter-head"><h2>' + Engine.escapeHtml('闻道听音 · ' + item.part + ' · ' + item.topic) + (item.isAiGenerated ? '（AI 推演）' : '') + tagBadge + nemBadge + '</h2><div class="encounter-meta-right">' + renderAudioSourceBadge(item, c.forceTtsFallback) + UI.renderTimerPillHtml(c.mode) + '<span class="encounter-sub">字数限制：' + Engine.escapeHtml(item.wordLimit) + ' · 心魔考点：' + Engine.escapeHtml(item.trapType) + '</span></div></div>' +
      '<div class="audio-console"><button type="button" class="primary-btn" id="playAudioBtn">▶ 聆听灵音</button><button type="button" class="ghost-btn" id="slowAudioBtn">0.78× 慢放' + (c.freeSlowLeft > 0 ? '（明珠免费）' : '') + '</button>' + clipToggleBtn + '<canvas id="combatWaveCanvas" class="wave-canvas"></canvas></div>' +
      '<p class="dictation-prompt">' + Engine.escapeHtml(item.sentenceBefore) + '<span class="blank-slot">' + (c.turnResolved ? Engine.escapeHtml(item.displayAnswer) : '________') + '</span>' + Engine.escapeHtml(item.sentenceAfter) + '</p>' +
      '<form class="dictation-form" id="dictationForm"><input type="text" id="dictationInput" class="text-input" placeholder="落笔拼写听到的答案词（留心单复数与双写）" autocomplete="off" spellcheck="false"' + (c.turnResolved ? ' disabled' : '') + '><button type="submit" class="primary-btn"' + (c.turnResolved ? ' disabled' : '') + '>剑气听写斩</button></form>' +
      doubleHint + extraHint + renderFeedbackBlock() +
    '</section>';
  }

  function renderDistractorDesk() {
    const c = state.combat;
    const item = c.item;
    const showLines = !c.blindMode || c.turnResolved;
    const linesHtml = showLines
      ? '<div class="dialogue-feed">' + item.lines.map(function (ln, idx) {
          const isTurn = ln.isTurnSignal && (c.turnResolved || (c.turnSignalFlashed && Engine.hasRelic(state.run, 'but_bell')));
          return '<div class="dialogue-line' + (c.speakingLineIdx === idx ? ' speaking' : '') + (isTurn ? ' turn-alert' : '') + '"><span class="speaker-name">' + Engine.escapeHtml(ln.speaker) + '</span><span>' + Engine.escapeHtml(ln.text) + '</span></div>';
        }).join('') + '</div>'
      : '<div class="blind-mask">盲听问道模式：静候转折信号词后再落剑，精准拦截触发 1.35× 暴击与额外修为！<div id="turnSignalBanner" class="relic-hint-line"' + (c.turnSignalFlashed ? '' : ' hidden') + '>破妄铜铃鸣响：说话人正在推翻前置幻象！</div></div>';

    const optsHtml = item.options.map(function (opt, idx) {
      let cls = 'option-card';
      if (c.eliminatedOptions.includes(idx)) cls += ' eliminated';
      if (c.turnResolved) { if (idx === item.correctIndex) cls += ' correct'; else if (c.feedback && c.feedback.pickedIndex === idx) cls += ' wrong'; }
      return '<button type="button" class="' + cls + '" data-distractor-opt="' + idx + '"' + (c.turnResolved || c.eliminatedOptions.includes(idx) ? ' disabled' : '') + '><span class="opt-key">' + (idx + 1) + '</span><span>' + Engine.escapeHtml(opt) + '</span></button>';
    }).join('');

    const tagBadge = item.sourceTag ? '<span class="source-tag-inline">' + Engine.escapeHtml(item.sourceTag) + '</span>' : '';
    const nemBadge = item.isNemesisRevenge ? '<span class="nemesis-revenge-badge">心魔复试</span>' : '';
    const clipToggleBtn = hasRealClipForItem(item)
      ? '<button type="button" class="ghost-btn" id="toggleAudioSourceBtn" title="在官方真题原声与离线 TTS 间切换">' + (c.forceTtsFallback ? '切回真题原声' : '切 TTS 兜底') + '</button>'
      : '';
    return '<section class="encounter-desk">' +
      '<div class="encounter-head"><h2>' + Engine.escapeHtml('破妄辩音 · ' + item.part + ' · ' + item.topic) + (item.isAiGenerated ? '（AI 推演）' : '') + tagBadge + nemBadge + '</h2><div class="encounter-meta-right">' + renderAudioSourceBadge(item, c.forceTtsFallback) + UI.renderTimerPillHtml(c.mode) + '<span class="encounter-sub">拦截转折幻象 · 按 1-4 作答</span></div></div>' +
      '<div class="audio-console"><button type="button" class="primary-btn" id="playAudioBtn">▶ 聆听对话</button><button type="button" class="ghost-btn" id="slowAudioBtn">0.82× 慢放</button><button type="button" class="ghost-btn" id="toggleBlindBtn">' + (c.blindMode ? '显露对话玉简' : '切回盲听暴击') + '</button>' + clipToggleBtn + '<canvas id="combatWaveCanvas" class="wave-canvas"></canvas></div>' +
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
      return '<g class="' + cls + '" data-map-pin="' + pin.id + '"><circle cx="' + pin.x + '" cy="' + pin.y + '" r="17"/><text x="' + pin.x + '" y="' + pin.y + '">' + pin.id + '</text></g>';
    }).join('');
    const compassSvg = '<g transform="translate(508,42)"><circle r="22" fill="#ffffff" stroke="rgba(20,143,119,0.45)" stroke-width="1.5"/><text x="0" y="-10" fill="#148f77" font-size="11" font-weight="800" text-anchor="middle">N</text><text x="0" y="16" fill="#4d6c66" font-size="10" text-anchor="middle">S</text><text x="-13" y="4" fill="#4d6c66" font-size="10" text-anchor="middle">W</text><text x="13" y="4" fill="#4d6c66" font-size="10" text-anchor="middle">E</text></g>';

    const tagBadge = item.sourceTag ? '<span class="source-tag-inline">' + Engine.escapeHtml(item.sourceTag) + '</span>' : '';
    const nemBadge = item.isNemesisRevenge ? '<span class="nemesis-revenge-badge">心魔复试</span>' : '';
    return '<section class="encounter-desk">' +
      '<div class="encounter-head"><h2>八卦寻踪 · ' + Engine.escapeHtml(item.title) + tagBadge + nemBadge + '</h2><div class="encounter-meta-right">' + UI.renderTimerPillHtml(c.mode) + '<span class="encounter-sub">锁定地标：' + Engine.escapeHtml(mission.target) + '（' + (c.subIndex + 1) + '/' + item.missions.length + '）</span></div></div>' +
      '<div class="map-room-grid">' +
        '<svg class="tactical-map-svg" viewBox="0 0 560 320">' + roadsSvg + landmarksSvg + pinsSvg + compassSvg + '</svg>' +
        '<div><div class="audio-console"><button type="button" class="primary-btn" id="playAudioBtn">▶ 听方位指引</button><button type="button" class="ghost-btn" id="slowAudioBtn">0.80× 慢放</button><canvas id="combatWaveCanvas" class="wave-canvas"></canvas></div>' +
        '<p class="question-stem">听方位指引，在图阵上点击 <strong>' + Engine.escapeHtml(mission.target) + '</strong> 对应坐标。</p>' +
        (c.dictationHintRevealed ? '<div class="relic-hint-line">阵法路径：' + Engine.escapeHtml(mission.keywords) + '</div>' : '') +
        (c.turnResolved ? '<p class="muted-note" style="margin-top:8px;">指引原文：' + Engine.escapeHtml(mission.spoken) + '</p>' : '') +
        renderFeedbackBlock() + '</div></div></section>';
  }

  function renderTfngDesk() {
    const c = state.combat;
    const item = c.item;
    const claim = item.claims[c.subIndex] || item.claims[0];
    const sentencesHtml = item.sentences.map(function (s) {
      let cls = 'passage-sentence';
      if (c.pinnedSentenceIdx === s.idx) cls += ' pinned';
      if (c.lensHintIdx === s.idx) cls += ' lens-hint';
      if (c.turnResolved && claim.evidenceIdx === s.idx) cls += ' evidence-hit';
      return '<button type="button" class="' + cls + '" data-pin-sent="' + s.idx + '"' + (c.turnResolved ? ' disabled' : '') + '><span class="sent-num">[' + s.idx + ']</span>' + Engine.escapeHtml(s.text) + '</button>';
    }).join('');

    const pinHint = c.pinnedSentenceIdx
      ? '已点定第 [' + c.pinnedSentenceIdx + '] 句为证（命中真据触发 1.35× 天雷暴击 + 6 护盾与额外修为）'
      : '举证暴击：判 TRUE / FALSE 前先点定左侧证据句，可触发天雷暴击！';

    const tagBadge = item.sourceTag ? '<span class="source-tag-inline">' + Engine.escapeHtml(item.sourceTag) + '</span>' : '';
    const nemBadge = item.isNemesisRevenge ? '<span class="nemesis-revenge-badge">心魔复试</span>' : '';
    return '<section class="encounter-desk">' +
      '<div class="encounter-head"><h2>' + Engine.escapeHtml('明镜判真 · ' + item.topic) + (item.isAiGenerated ? '（AI 推演）' : '') + tagBadge + nemBadge + '</h2><div class="encounter-meta-right">' + UI.renderTimerPillHtml(c.mode) + '<span class="encounter-sub">第 ' + (c.subIndex + 1) + '/' + item.claims.length + ' 条陈述 · 快捷键 1/2/3</span></div></div>' +
      '<div class="verdict-grid">' +
        '<article class="passage-box"><h3 class="passage-title">' + Engine.escapeHtml(item.title) + '</h3>' + sentencesHtml + '</article>' +
        '<div class="claim-box"><div class="claim-card"><p class="claim-text">' + Engine.escapeHtml(claim.statement) + '</p></div><div class="pin-status">' + Engine.escapeHtml(c.lensHintNote || pinHint) + '</div>' +
          '<div class="stamp-row"><button type="button" class="stamp-btn stamp-true" data-verdict="TRUE"' + (c.turnResolved ? ' disabled' : '') + '>TRUE (1)</button><button type="button" class="stamp-btn stamp-false" data-verdict="FALSE"' + (c.turnResolved ? ' disabled' : '') + '>FALSE (2)</button><button type="button" class="stamp-btn stamp-ng" data-verdict="NOT GIVEN"' + (c.turnResolved ? ' disabled' : '') + '>NOT GIVEN (3)</button></div>' +
          renderFeedbackBlock() + '</div></div></section>';
  }

  function renderHeadingDesk() {
    const c = state.combat;
    const item = c.item;
    const optsHtml = item.options.map(function (opt, idx) {
      let cls = 'option-card';
      if (c.eliminatedOptions.includes(idx)) cls += ' eliminated';
      if (c.turnResolved) { if (idx === item.correctIndex) cls += ' correct'; else if (c.feedback && c.feedback.pickedIndex === idx) cls += ' wrong'; }
      return '<button type="button" class="' + cls + '" data-heading-opt="' + idx + '"' + (c.turnResolved || c.eliminatedOptions.includes(idx) ? ' disabled' : '') + '><span class="opt-key">' + (idx + 1) + '</span><span>' + Engine.escapeHtml(opt) + '</span></button>';
    }).join('');
    const tagBadge = item.sourceTag ? '<span class="source-tag-inline">' + Engine.escapeHtml(item.sourceTag) + '</span>' : '';
    const nemBadge = item.isNemesisRevenge ? '<span class="nemesis-revenge-badge">心魔复试</span>' : '';
    return '<section class="encounter-desk"><div class="encounter-head"><h2>' + Engine.escapeHtml('提纲挈领 · ' + item.topic) + (item.isAiGenerated ? '（AI 推演）' : '') + tagBadge + nemBadge + '</h2><div class="encounter-meta-right">' + UI.renderTimerPillHtml(c.mode) + '<span class="encounter-sub">List of Headings 主旨速配 · 按 1-4 作答</span></div></div>' +
      '<div class="heading-passage">' + Engine.escapeHtml(item.paragraph) + '</div><p class="question-stem">选出最凝练概括本段主旨的标题：</p><div class="option-grid">' + optsHtml + '</div>' + renderFeedbackBlock() + '</section>';
  }

  function renderSummaryDesk() {
    const c = state.combat;
    const item = c.item;
    const task = (item.tasks || [])[c.subIndex] || (item.tasks || [])[0];
    if (!task) return '';

    const isParaMatch = item.subtype === 'para_match';
    const isWordBank = !isParaMatch && item.inputMode === 'wordbank';
    const parasHtml = (item.paragraphs || []).map(function (p) {
      let cls = 'para-block';
      if (c.lensHintPara === p.label && !c.turnResolved) cls += ' lens-hint';
      if (c.turnResolved && task.evidencePara === p.label) cls += ' evidence-hit';
      return '<div class="' + cls + '"><span class="para-tag">[' + Engine.escapeHtml(p.label) + ']</span><span>' + Engine.escapeHtml(p.text) + '</span></div>';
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
        '<div class="claim-card"><div class="summary-task-label">' + Engine.escapeHtml(task.prompt || 'Which paragraph contains the following information?') + '</div><p class="claim-text">' + Engine.escapeHtml(task.statement) + '</p></div>' +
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
          '<div class="summary-task-label">' + Engine.escapeHtml(task.prompt || 'Summary Completion · 词库选词') + '</div>' +
          '<p class="summary-body">' + Engine.escapeHtml(task.summaryBefore) + '<span class="blank-slot">' + (c.turnResolved ? Engine.escapeHtml(task.displayAnswer) : '________') + '</span>' + Engine.escapeHtml(task.summaryAfter) + '</p>' +
        '</div>' +
        (c.lensHintNote ? '<div class="relic-hint-line">' + Engine.escapeHtml(c.lensHintNote) + '</div>' : '') +
        '<div class="wordbank-grid">' + chipsHtml + '</div>';
    } else {
      rightTaskHtml =
        '<div class="summary-card">' +
          '<div class="summary-task-label">' + Engine.escapeHtml(task.prompt || 'Summary Completion · 原文原词') + '（' + Engine.escapeHtml(task.wordLimit || 'ONE WORD ONLY') + '）</div>' +
          '<p class="summary-body">' + Engine.escapeHtml(task.summaryBefore) + '<span class="blank-slot">' + (c.turnResolved ? Engine.escapeHtml(task.displayAnswer) : '________') + '</span>' + Engine.escapeHtml(task.summaryAfter) + '</p>' +
        '</div>' +
        (c.lensHintNote ? '<div class="relic-hint-line">' + Engine.escapeHtml(c.lensHintNote) + '</div>' : '') +
        '<form class="dictation-form" id="summaryTextForm">' +
          '<input type="text" id="summaryTextInput" class="text-input" placeholder="输入原文原词（' + Engine.escapeHtml(task.wordLimit || 'ONE WORD ONLY') + '）" autocomplete="off" spellcheck="false"' + (c.turnResolved ? ' disabled' : '') + '>' +
          '<button type="submit" class="primary-btn"' + (c.turnResolved ? ' disabled' : '') + '>落笔精填</button>' +
        '</form>';
    }

    const tagBadge = item.sourceTag ? '<span class="source-tag-inline">' + Engine.escapeHtml(item.sourceTag) + '</span>' : '';
    const nemBadge = item.isNemesisRevenge ? '<span class="nemesis-revenge-badge">心魔复试</span>' : '';
    const modeSub = isParaMatch ? 'Which paragraph contains... · 1-4 作答' : (isWordBank ? 'Summary 词库选词 · 1-6 作答' : 'Summary 原文原词填空');
    return '<section class="encounter-desk">' +
      '<div class="encounter-head"><h2>' + Engine.escapeHtml('摘要精填 · ' + item.topic) + (item.isAiGenerated ? '（AI 推演）' : '') + tagBadge + nemBadge + '</h2><div class="encounter-meta-right">' + UI.renderTimerPillHtml(c.mode) + '<span class="encounter-sub">第 ' + (c.subIndex + 1) + '/' + item.tasks.length + ' 题 · ' + modeSub + '</span></div></div>' +
      '<div class="verdict-grid">' +
        '<article class="passage-box"><h3 class="passage-title">' + Engine.escapeHtml(item.title) + '</h3>' + parasHtml + '</article>' +
        '<div class="claim-box">' + rightTaskHtml + renderFeedbackBlock() + '</div>' +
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
    const nemBadge = c.item.isNemesisRevenge ? '<span class="nemesis-revenge-badge">心魔复试</span>' : '';
    return '<section class="encounter-desk"><div class="encounter-head"><h2>' + Engine.escapeHtml('万象同义 · ' + c.item.topic) + (c.item.isAiGenerated ? '（AI 推演）' : '') + tagBadge + nemBadge + '</h2><div class="encounter-meta-right">' + UI.renderTimerPillHtml(c.mode) + '<span class="encounter-sub">剩余阵眼 ' + (s.pairs.length - s.matchedIds.length) + '/' + s.pairs.length + ' · 零失误全破方计斩魔</span></div></div>' +
      '<div class="shield-status-bar">' + pipsHtml + '</div><div class="synonym-columns"><div class="syn-col"><div class="syn-col-title">题干关键词</div>' + leftHtml + '</div><div class="syn-col"><div class="syn-col-title">原文 / 音频同义替换</div>' + rightHtml + '</div></div>' + renderFeedbackBlock() + '</section>';
  }

  function renderFeedbackBlock() {
    const c = state.combat;
    if (!c.turnResolved || !c.feedback) return '';
    const fb = c.feedback;
    const nextLabel = state.run.hp <= 0 ? '查看修行复盘 (Enter)' : (c.enemy.hp <= 0 ? (c.enemy.isBoss ? '渡劫飞升！(Enter)' : '参悟仙法战利品 (Enter)') : '运转灵力 · 下一回合 (Enter)');

    let analysisHtml = '';
    if (fb.analysis) {
      analysisHtml = '<details class="analysis-card" open>' +
        '<summary>真题精讲深度解析' + (fb.sourceTag ? (' · ' + Engine.escapeHtml(fb.sourceTag)) : '') + '</summary>' +
        '<div class="analysis-rows">' +
          (fb.analysis.locate ? '<div class="analysis-row"><strong>【精准定位】</strong>' + Engine.escapeHtml(fb.analysis.locate) + '</div>' : '') +
          (fb.analysis.paraphrase ? '<div class="analysis-row"><strong>【同义替换】</strong>' + Engine.escapeHtml(fb.analysis.paraphrase) + '</div>' : '') +
          (fb.analysis.trap ? '<div class="analysis-row"><strong>【排雷点拨】</strong>' + Engine.escapeHtml(fb.analysis.trap) + '</div>' : '') +
        '</div>' +
      '</details>';
    }

    let errorTagHtml = '';
    if (!fb.ok && fb.attemptId) {
      const tags = Engine.getErrorTagsForMode(fb.mode || c.mode);
      const chips = tags.map(function (t) {
        const picked = fb.selectedErrorTag === t.id;
        return '<button type="button" class="error-tag-chip' + (picked ? ' active' : '') + '" data-error-tag="' + Engine.escapeHtml(t.id) + '">' + (picked ? '✓ ' : '') + Engine.escapeHtml(t.label) + '</button>';
      }).join('');
      const statusText = fb.selectedErrorTag ? '✓ 已记入错因档案（可点击改选）' : '点击 1 秒自检，满 30 题自动生成个人弱点诊断报告';
      errorTagHtml =
        '<div class="error-tag-box">' +
          '<div class="error-tag-head"><strong>🧭 1 秒元认知错因自检</strong><span class="error-tag-status" id="errorTagStatus">' + statusText + '</span></div>' +
          '<div class="error-tag-chips">' + chips + '</div>' +
        '</div>';
    }

    const pdfBtnHtml = fb.bookNum
      ? '<button type="button" class="ghost-btn" id="openSourceBookBtn" data-book-num="' + fb.bookNum + '">查阅《剑' + fb.bookNum + '》' + (fb.bookNum <= 19 ? '无水印精讲' : '原书与答案') + '</button>'
      : '';

    return '<div class="feedback-panel ' + (fb.ok ? 'ok' : 'bad') + '">' +
      '<div class="feedback-title">' + Engine.escapeHtml(fb.title) + '</div><div class="feedback-body">' + fb.bodyHtml + '</div>' +
      (fb.eloHtml || '') +
      errorTagHtml +
      (fb.paraphraseText ? '<div class="paraphrase-strip">收入同义真经：' + Engine.escapeHtml(fb.paraphraseText) + '</div>' : '') +
      analysisHtml +
      '<div class="feedback-actions"><button type="button" class="primary-btn" id="nextTurnBtn">' + nextLabel + '</button>' +
      pdfBtnHtml +
      (!fb.ok ? '<button type="button" class="ghost-btn" id="aiDiagnoseBtn"' + (c.aiDiagnosing ? ' disabled' : '') + '>' + (c.aiDiagnosing ? '灵枢剖析中…' : '灵枢 AI 拆解心魔') + '</button>' : '') + '</div>' +
      (c.aiDiagnosisText ? '<div class="ai-box">' + Engine.escapeHtml(c.aiDiagnosisText) + '</div>' : '') + '</div>';
  }

  function bindCombatEvents() {
    const c = state.combat;
    if (!c) return;
    document.querySelectorAll('[data-play-card]').forEach(function (btn) { btn.addEventListener('click', function () { playCard(Number(btn.getAttribute('data-play-card'))); }); });
    if ($('drawPileBtn')) $('drawPileBtn').addEventListener('click', UI.openDeckDialog);
    if ($('discardPileBtn')) $('discardPileBtn').addEventListener('click', UI.openDeckDialog);
    if ($('switchCombatPlayModeBtn')) $('switchCombatPlayModeBtn').addEventListener('click', function () { Sound.SFX.click(); UI.togglePlayMode(); });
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
        if (!c.feedback || !c.feedback.attemptId) return;
        const tid = btn.getAttribute('data-error-tag');
        const tag = Engine.tagAttemptError(c.feedback.attemptId, tid);
        if (tag) {
          Sound.SFX.click();
          c.feedback.selectedErrorTag = tag.id;
          document.querySelectorAll('[data-error-tag]').forEach(function (b) {
            const act = b.getAttribute('data-error-tag') === tag.id;
            b.classList.toggle('active', act);
            const tDef = Engine.getErrorTagById(b.getAttribute('data-error-tag'));
            b.textContent = (act ? '✓ ' : '') + (tDef ? tDef.label : b.textContent);
          });
          if ($('errorTagStatus')) $('errorTagStatus').textContent = '✓ 已记入错因档案：「' + tag.label + '」';
          UI.showToast('已标注错因：「' + tag.label + '」（记入个人弱点诊断档案）');
        }
      });
    });
    document.querySelectorAll('[data-use-potion]').forEach(function (btn) { btn.addEventListener('click', function () { usePotionInCombat(Number(btn.getAttribute('data-use-potion'))); }); });

    if ($('forgeAiQuestionBtn')) {
      $('forgeAiQuestionBtn').addEventListener('click', function () {
        const cfg = API.loadConfig();
        if (!(cfg.protocol === 'antigravity' ? state.serverInfo.agyInstalled : API.isReady(cfg))) { UI.showToast('请先配置灵枢 API'); UI.openApiDialog(); return; }
        Sound.stopSpeech(); loadNextRoundItem(true);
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
        if (c.freeSlowLeft > 0) { c.freeSlowLeft -= 1; state.run.shield += 4; Arena.triggerCardSpell('defense', '留音明珠 +4盾'); syncArena(); UI.showToast('留音明珠生效：免费慢放 +4 护盾'); }
        playCurrentCombatAudio(0.78);
      });
    }
    if ($('toggleBlindBtn')) $('toggleBlindBtn').addEventListener('click', function () { c.blindMode = !c.blindMode; renderCombatBody(); });
    if ($('toggleAudioSourceBtn')) {
      $('toggleAudioSourceBtn').addEventListener('click', function () {
        Sound.stopSpeech();
        c.forceTtsFallback = !c.forceTtsFallback;
        UI.showToast(c.forceTtsFallback ? '已临时切换为离线语音（TTS）播报' : '已切回剑雅真题官方原声切片');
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
    document.querySelectorAll('[data-map-pin]').forEach(function (pin) { pin.addEventListener('click', function () { if (!c.turnResolved) submitMapPin(pin.getAttribute('data-map-pin')); }); });
    document.querySelectorAll('[data-pin-sent]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (c.turnResolved) return;
        Sound.SFX.click();
        const idx = Number(btn.getAttribute('data-pin-sent'));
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
  }

  /* ==================== Answer Evaluators ==================== */
  function submitDictation(userVal) {
    const c = state.combat; const item = c.item; Sound.stopSpeech();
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
    c.turnResolved = true;
    if (ok) {
      const doubleBonus = (Engine.hasRelic(state.run, 'double_lens') && Engine.hasDoubleLetter(item.displayAnswer)) ? 7 : 0;
      const cleanCrit = !c.usedSlowThisTurn && !eloRes.overtime;
      const res = dealDamageToEnemy(18, { isCrit: cleanCrit, bonus: doubleBonus, itemId: item.id });
      c.feedback = { ok: true, attemptId: eloRes.attemptId, mode: c.mode, eloHtml: UI.buildEloMetricHtml(eloRes), sourceTag: item.sourceTag, bookNum: item.bookNum, analysis: item.analysis || null, title: (cleanCrit ? '闻道一剑暴击！' : '落笔命中！') + ' 造成 ' + res.dmg + ' 伤害' + res.extraNote, bodyHtml: Engine.escapeHtml(item.explanation) + '<br><span class="muted-note">原音：' + Engine.escapeHtml(item.spoken) + '</span>', paraphraseText: paraText };
    } else {
      const hit = applyEnemyCounter(1);
      Engine.recordMistake({ mode: 'listening_dictation', itemId: item.id, parentId: item.id, itemSnapshot: item.isAiGenerated ? item : null, label: item.topic, trap: item.trapType, correctAnswer: item.displayAnswer, userAnswer: userVal.trim() || '(空)', paraphrase: item.paraphrase });
      c.feedback = { ok: false, attemptId: eloRes.attemptId, mode: c.mode, selectedErrorTag: '', eloHtml: UI.buildEloMetricHtml(eloRes), sourceTag: item.sourceTag, bookNum: item.bookNum, analysis: item.analysis || null, title: '拼写遭心魔反噬！损气血 ' + hit.hpLoss + (hit.blocked ? '（灵盾挡 ' + hit.blocked + '）' : '') + hit.halfNote, bodyHtml: '字形对比：' + Engine.buildSpellingDiff(userVal, item.displayAnswer) + '<br>' + Engine.escapeHtml(item.explanation), paraphraseText: paraText, autopsyContext: { modeLabel: '雅思听力听写（' + item.part + ' · ' + item.trapType + '）', prompt: item.sentenceBefore + '____' + item.sentenceAfter + ' | 音频：' + item.spoken, userAnswer: userVal.trim() || '(空)', correctAnswer: item.displayAnswer, note: item.explanation } };
    }
    renderCombatBody();
  }

  function submitDistractor(pickedIdx) {
    const c = state.combat; const item = c.item; Sound.stopSpeech();
    const timeMs = UI.getRoundElapsedMs(); UI.stopRoundTimer();
    const ok = pickedIdx === item.correctIndex;
    const eloRes = Engine.recordAttempt(state.run, {
      mode: 'listening_distractor', skill: 'listening', itemKey: item.id, band: item.band,
      sourceTag: item.sourceTag || item.part, correct: ok, timeMs: timeMs,
      overtimeShield: c.overtimeShieldTotal || 0,
      usedHint: c.usedHintThisRound || !c.blindMode,
      userAnswer: item.options[pickedIdx], correctAnswer: item.options[item.correctIndex]
    });
    let paraText = '';
    if (item.paraphrase && item.paraphrase.stem && item.paraphrase.match) { Engine.recordParaphrase(item.paraphrase.stem, item.paraphrase.match, item.topic); paraText = item.paraphrase.stem + ' ↔ ' + item.paraphrase.match; }
    c.turnResolved = true;
    if (ok) {
      const hasBell = Engine.hasRelic(state.run, 'but_bell');
      const bonus = (c.blindMode ? 6 : 0) + (hasBell ? 6 : 0);
      const res = dealDamageToEnemy(18, { isCrit: c.blindMode, bonus: bonus, extraXp: hasBell ? 5 : 0, itemId: item.id });
      c.feedback = { ok: true, attemptId: eloRes.attemptId, mode: c.mode, eloHtml: UI.buildEloMetricHtml(eloRes), pickedIndex: pickedIdx, sourceTag: item.sourceTag, bookNum: item.bookNum, analysis: item.analysis || null, title: '破妄拦截成功！造成 ' + res.dmg + ' 伤害' + (c.blindMode ? '（盲听暴击）' : '') + res.extraNote, bodyHtml: '转折信号：<strong>' + Engine.escapeHtml(item.turnSignalWord) + '</strong> · ' + Engine.escapeHtml(item.trapExplanation), paraphraseText: paraText };
    } else {
      const hit = applyEnemyCounter(1);
      Engine.recordMistake({ mode: 'listening_distractor', itemId: item.id, parentId: item.id, itemSnapshot: item.isAiGenerated ? item : null, label: item.topic, trap: '转折幻象 · ' + item.turnSignalWord, correctAnswer: item.options[item.correctIndex], userAnswer: item.options[pickedIdx], paraphrase: item.paraphrase });
      c.feedback = { ok: false, attemptId: eloRes.attemptId, mode: c.mode, selectedErrorTag: '', eloHtml: UI.buildEloMetricHtml(eloRes), pickedIndex: pickedIdx, sourceTag: item.sourceTag, bookNum: item.bookNum, analysis: item.analysis || null, title: '误入幻音陷阱！损气血 ' + hit.hpLoss + (hit.blocked ? '（灵盾挡 ' + hit.blocked + '）' : '') + hit.halfNote, bodyHtml: '真解：<strong>' + Engine.escapeHtml(item.options[item.correctIndex]) + '</strong><br>' + Engine.escapeHtml(item.trapExplanation), paraphraseText: paraText, autopsyContext: { modeLabel: '雅思听力干扰选择', prompt: item.question + ' | 对话：' + item.lines.map(function (l) { return l.speaker + ': ' + l.text; }).join(' '), userAnswer: item.options[pickedIdx], correctAnswer: item.options[item.correctIndex], note: item.trapExplanation } };
    }
    renderCombatBody();
  }

  function submitHeading(pickedIdx) {
    const c = state.combat; const item = c.item;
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
    c.turnResolved = true;
    if (ok) {
      const res = dealDamageToEnemy(19, { isCrit: !eloRes.overtime, itemId: item.id });
      c.feedback = { ok: true, attemptId: eloRes.attemptId, mode: c.mode, eloHtml: UI.buildEloMetricHtml(eloRes), pickedIndex: pickedIdx, sourceTag: item.sourceTag, bookNum: item.bookNum, analysis: item.analysis || null, title: '提纲挈领命中！造成 ' + res.dmg + ' 伤害' + res.extraNote, bodyHtml: Engine.escapeHtml(item.explanation), paraphraseText: paraText };
    } else {
      const hit = applyEnemyCounter(1);
      Engine.recordMistake({ mode: 'reading_heading', itemId: item.id, parentId: item.id, itemSnapshot: item.isAiGenerated ? item : null, label: item.topic, trap: '主旨偏离', correctAnswer: item.options[item.correctIndex], userAnswer: item.options[pickedIdx], paraphrase: item.paraphrase });
      c.feedback = { ok: false, attemptId: eloRes.attemptId, mode: c.mode, selectedErrorTag: '', eloHtml: UI.buildEloMetricHtml(eloRes), pickedIndex: pickedIdx, sourceTag: item.sourceTag, bookNum: item.bookNum, analysis: item.analysis || null, title: '落入细节迷雾！损气血 ' + hit.hpLoss + hit.halfNote, bodyHtml: '正确主旨：<strong>' + Engine.escapeHtml(item.options[item.correctIndex]) + '</strong><br>' + Engine.escapeHtml(item.explanation), paraphraseText: paraText, autopsyContext: { modeLabel: '雅思阅读段落主旨匹配', prompt: item.paragraph, userAnswer: item.options[pickedIdx], correctAnswer: item.options[item.correctIndex], note: item.explanation } };
    }
    renderCombatBody();
  }

  function submitMapPin(pinId) {
    const c = state.combat; const mission = c.item.missions[c.subIndex] || c.item.missions[0]; Sound.stopSpeech();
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
    c.turnResolved = true;
    if (ok) {
      const res = dealDamageToEnemy(20, { isCrit: !c.usedSlowThisTurn && !eloRes.overtime, itemId: exactItemKey });
      c.feedback = { ok: true, attemptId: eloRes.attemptId, mode: c.mode, eloHtml: UI.buildEloMetricHtml(eloRes), sourceTag: c.item.sourceTag, bookNum: c.item.bookNum, analysis: mission.analysis || null, pickedPin: pinId, title: '阵位精准锁定！造成 ' + res.dmg + ' 伤害' + res.extraNote, bodyHtml: Engine.escapeHtml(mission.explanation) + '<br><span class="muted-note">路径：' + Engine.escapeHtml(mission.keywords) + '</span>' };
    } else {
      const hit = applyEnemyCounter(1);
      Engine.recordMistake({ mode: 'listening_map', itemId: exactItemKey, parentId: c.item.id, subIndex: c.subIndex, label: c.item.title + ' · ' + mission.target, trap: '方位寻踪', correctAnswer: '坐标 ' + mission.correctPin, userAnswer: '坐标 ' + pinId });
      c.feedback = { ok: false, attemptId: eloRes.attemptId, mode: c.mode, selectedErrorTag: '', eloHtml: UI.buildEloMetricHtml(eloRes), sourceTag: c.item.sourceTag, bookNum: c.item.bookNum, analysis: mission.analysis || null, pickedPin: pinId, title: '走偏阵位！损气血 ' + hit.hpLoss + hit.halfNote, bodyHtml: '正确坐标 <strong>' + mission.correctPin + '</strong>。' + Engine.escapeHtml(mission.explanation), autopsyContext: { modeLabel: '雅思听力 Part 2 地图题', prompt: mission.target + ' | ' + mission.spoken, userAnswer: pinId, correctAnswer: mission.correctPin, note: mission.explanation } };
    }
    renderCombatBody();
  }

  function submitSummary(userChoice) {
    const c = state.combat;
    const item = c.item;
    const task = (item.tasks || [])[c.subIndex] || (item.tasks || [])[0];
    if (!task) return;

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

    c.turnResolved = true;
    if (ok) {
      const res = dealDamageToEnemy(19, { isCrit: !eloRes.overtime && !c.usedHintThisRound, itemId: exactItemKey });
      c.feedback = {
        ok: true, attemptId: eloRes.attemptId, mode: c.mode, eloHtml: UI.buildEloMetricHtml(eloRes),
        pickedIndex: pickedIndex, pickedWord: pickedWord,
        sourceTag: item.sourceTag, bookNum: item.bookNum, analysis: task.analysis || null,
        title: (isParaMatch ? '段落信息精准定位！' : '摘要精填一击破卷！') + ' 造成 ' + res.dmg + ' 伤害' + res.extraNote,
        bodyHtml: '证据锁定 <strong>[' + Engine.escapeHtml(task.evidencePara || 'A') + '] 段</strong> · 答案 <strong>' + Engine.escapeHtml(correctLabel) + '</strong>。<br>' + Engine.escapeHtml(task.explanation),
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
        ? ('字形对比：' + Engine.buildSpellingDiff(String(userChoice || ''), correctLabel) + '<br>')
        : ('正确答案：<strong>' + Engine.escapeHtml(correctLabel) + '</strong>（证见 [' + Engine.escapeHtml(task.evidencePara || 'A') + '] 段）<br>');
      c.feedback = {
        ok: false, attemptId: eloRes.attemptId, mode: c.mode, selectedErrorTag: '', eloHtml: UI.buildEloMetricHtml(eloRes),
        pickedIndex: pickedIndex, pickedWord: pickedWord,
        sourceTag: item.sourceTag, bookNum: item.bookNum, analysis: task.analysis || null,
        title: '残卷误判遭反噬！损气血 ' + hit.hpLoss + (hit.blocked ? '（灵盾挡 ' + hit.blocked + '）' : '') + hit.halfNote,
        bodyHtml: diffLine + Engine.escapeHtml(task.explanation),
        paraphraseText: paraText,
        autopsyContext: {
          modeLabel: isParaMatch ? '雅思阅读段落信息匹配' : '雅思阅读摘要填空',
          prompt: (task.statement || (task.summaryBefore + '____' + task.summaryAfter)),
          userAnswer: userLabel, correctAnswer: correctLabel, note: task.explanation
        }
      };
    }
    renderCombatBody();
  }

  function submitTfng(verdict) {
    const c = state.combat; const claim = c.item.claims[c.subIndex] || c.item.claims[0]; Sound.SFX.stamp();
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
    c.turnResolved = true;
    if (ok) {
      const evidenceHit = Boolean(claim.evidenceIdx && c.pinnedSentenceIdx === claim.evidenceIdx);
      const hasFolio = Engine.hasRelic(state.run, 'cambridge_folio');
      const res = dealDamageToEnemy(17, { isCrit: evidenceHit, bonus: (evidenceHit && hasFolio) ? 10 : 0, extraXp: (evidenceHit && hasFolio) ? 5 : 0, grantShield: evidenceHit ? 6 : (claim.verdict === 'NOT GIVEN' ? 4 : 0), itemId: exactItemKey });
      c.feedback = { ok: true, attemptId: eloRes.attemptId, mode: c.mode, eloHtml: UI.buildEloMetricHtml(eloRes), sourceTag: c.item.sourceTag, bookNum: c.item.bookNum, analysis: claim.analysis || null, title: (evidenceHit ? '明镜举证暴击！' : '判真准确！') + ' 造成 ' + res.dmg + ' 伤害' + res.extraNote, bodyHtml: '定论 <strong>' + claim.verdict + '</strong>。' + Engine.escapeHtml(claim.explanation), paraphraseText: paraText };
    } else {
      const hit = applyEnemyCounter(1);
      Engine.recordMistake({ mode: 'reading_tfng', itemId: exactItemKey, parentId: c.item.id, subIndex: c.subIndex, itemSnapshot: c.item.isAiGenerated ? c.item : null, label: c.item.title + ' (#' + (c.subIndex + 1) + ')', trap: 'T/F/NG 判真失误', correctAnswer: claim.verdict, userAnswer: verdict, paraphrase: claim.verdict !== 'NOT GIVEN' ? { stem: claim.stemTerm, match: claim.passageTerm } : null });
      c.feedback = { ok: false, attemptId: eloRes.attemptId, mode: c.mode, selectedErrorTag: '', eloHtml: UI.buildEloMetricHtml(eloRes), sourceTag: c.item.sourceTag, bookNum: c.item.bookNum, analysis: claim.analysis || null, title: '明镜蒙尘！损气血 ' + hit.hpLoss + (hit.blocked ? '（灵盾挡 ' + hit.blocked + '）' : '') + hit.halfNote, bodyHtml: '真解为 <strong>' + claim.verdict + '</strong>' + (claim.evidenceIdx ? '（证见第 [' + claim.evidenceIdx + '] 句）' : '') + '。' + Engine.escapeHtml(claim.explanation), paraphraseText: paraText, autopsyContext: { modeLabel: '雅思阅读 T/F/NG 判断', prompt: '陈述：' + claim.statement + ' | 原句：' + (claim.evidenceIdx ? c.item.sentences[claim.evidenceIdx - 1].text : '全文未提及'), userAnswer: verdict, correctAnswer: claim.verdict, note: claim.explanation } };
    }
    renderCombatBody();
  }

  function selectSynonymSide(side, idx) {
    const c = state.combat; const s = c.synonymState;
    if (!s || c.turnResolved) return;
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
        Arena.triggerShieldBreak();
        dealDamageToEnemy(7, { singleHitOnly: true });
        if (s.matchedIds.length >= s.pairs.length || c.enemy.hp <= 0) { completeSynonymSweep(); return; }
      } else {
        s.mistakes = (s.mistakes || 0) + 1;
        s.wrongFlash = { left: l, right: r };
        const pair = s.pairs[l];
        const hit = applyEnemyCounter(0.55);
        Engine.recordMistake({ mode: 'reading_synonym', itemId: c.item.id, parentId: c.item.id, itemSnapshot: c.item.isAiGenerated ? c.item : null, label: c.item.topic, trap: '同义替换错配', correctAnswer: pair.stem + ' ↔ ' + pair.match, userAnswer: pair.stem + ' ≠ ' + s.pairs[r].match, paraphrase: { stem: pair.stem, match: pair.match } });
        UI.showToast('阵眼错配！损气血 ' + hit.hpLoss + '（本轮有失误将不计斩魔进度）');
        if (state.run.hp <= 0) { finishRun(false); return; }
      }
    }
    renderCombatBody();
  }

  function completeSynonymSweep() {
    const c = state.combat; const s = c.synonymState;
    const timeMs = UI.getRoundElapsedMs(); UI.stopRoundTimer();
    c.turnResolved = true;
    const allMatched = Boolean(s && s.matchedIds.length >= s.pairs.length);
    const cleanSweep = Boolean(s && s.mistakes === 0 && allMatched);
    let eloRes = null;
    if (allMatched || (s && s.mistakes > 0)) {
      eloRes = Engine.recordAttempt(state.run, {
        mode: 'reading_synonym', skill: 'reading', itemKey: c.item.id, band: c.item.band,
        sourceTag: c.item.sourceTag || c.item.topic, correct: cleanSweep, timeMs: timeMs,
        overtimeShield: c.overtimeShieldTotal || 0,
        usedHint: Boolean(c.usedHintThisRound || (s && s.usedHint)),
        userAnswer: cleanSweep ? '全对无误' : (allMatched ? ('失误 ' + s.mistakes + ' 次') : '提前击杀未完成全组'),
        correctAnswer: c.item.topic
      });
    }
    const nemId = cleanSweep ? c.item.id : null;
    const res = c.enemy.hp > 0
      ? dealDamageToEnemy(18, { isCrit: cleanSweep && !(eloRes && eloRes.overtime), grantShield: 6, itemId: nemId })
      : (nemId ? (function () {
          const nem = Engine.progressNemesis(c.mode, nemId);
          if (nem.wasNemesis) UI.showToast(nem.sealed ? '心魔间隔三斩功成，彻底涤荡！' : ('成功压制心魔！尚余 ' + nem.remaining + ' 次间隔复试'));
          return { dmg: 0, extraNote: '' };
        })() : { dmg: 0, extraNote: '' });
    const titleText = !allMatched
      ? '敌方提前力竭伏诛（未完成全部 ' + s.pairs.length + ' 组配对，不计入 Elo 与斩魔）'
      : (cleanSweep ? '万象阵眼零失误全破！剑阵终结追加 ' + res.dmg + ' 伤害并获 +6 灵盾' : '阵眼破除（本轮错配 ' + s.mistakes + ' 次，未计心魔斩杀）') + res.extraNote;
    const bodyText = !allMatched
      ? '已配对的同义替换词组已收入「同义真经」。'
      : (cleanSweep ? '全部同义替换对已收入「同义真经」。' : '同义替换心魔需<strong>整组零失误</strong>通过方计一次斩魔，全部词对已收入「同义真经」。');
    c.feedback = {
      ok: cleanSweep || !allMatched,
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
    renderCombatBody();
  }

  async function runMistakeAutopsy() {
    const c = state.combat;
    if (!c || !c.feedback || !c.feedback.autopsyContext || c.aiDiagnosing) return;
    const cfg = API.loadConfig();
    if (!(cfg.protocol === 'antigravity' ? state.serverInfo.agyInstalled : API.isReady(cfg))) { UI.showToast('请先配置灵枢 API'); UI.openApiDialog(); return; }
    c.aiDiagnosing = true; renderCombatBody();
    try {
      const reply = await API.diagnoseMistake(c.feedback.autopsyContext);
      if (state.combat === c) { c.aiDiagnosisText = reply; c.aiDiagnosing = false; renderCombatBody(); }
    } catch (err) {
      if (state.combat === c) { c.aiDiagnosisText = '灵枢剖析失败：' + err.message; c.aiDiagnosing = false; renderCombatBody(); }
    }
  }

  function handleCombatKeydown(e) {
    if (state.view !== 'combat' || !state.combat) return;
    if (document.querySelector('dialog[open]')) return;
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    const c = state.combat;
    if (e.key === 'Enter' && c.turnResolved) { e.preventDefault(); handleCombatAdvance(); return; }
    if (!c.turnResolved && !c.loadingAi) {
      if (Engine.getPlayMode() !== 'focus') {
        const cardKeys = { q: 0, w: 1, e: 2, r: 3, t: 4, y: 5 };
        const k = e.key.toLowerCase();
        if (k in cardKeys && cardKeys[k] < c.hand.length) { e.preventDefault(); playCard(cardKeys[k]); return; }
      }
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

  UI.startCombat = startCombat;
  UI.syncArena = syncArena;
  UI.renderCombatBody = renderCombatBody;
  UI.syncAudioButtons = syncAudioButtons;
  UI.handleCombatKeydown = handleCombatKeydown;
})(window);
