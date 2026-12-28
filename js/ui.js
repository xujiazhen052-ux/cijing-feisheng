(function (global) {
  'use strict';

  const Data = global.SpireData;
  const API = global.SpireAPI;
  const Sound = global.SpireSound;
  const Engine = global.SpireEngine;
  const Arena = global.SpireArena;

  const $ = function (id) { return document.getElementById(id); };

  const state = {
    view: 'title',
    selectedArchetype: 'recon',
    run: null,
    combat: null,
    lootData: null,
    shopData: null,
    restMode: 'choose',
    shopPurgeOpen: false,
    serverInfo: { server: false, agyInstalled: false, audioCount: 0, bookCount: 0, mistakeBookOk: false },
    libraryBooks: [],
    libTab: 'audio',
    libSelectedBook: 21,
    libSelectedTestPdfId: '',
    cambridgeTracks: [],
    codexTab: 'nemesis',
    waveAnimId: null,
    timerIntervalId: null
  };

  /* ==================== Custom Vector Card Art & Xianxia Map Sigils ==================== */
  function getCardArtSvg(art) {
    const map = {
      sword: '<path d="M16 44L42 18M35 16L44 16L44 25M20 34L26 40M13 47L19 41" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
      shield: '<path d="M30 10L48 17V31C48 41 40 48 30 52C20 48 12 41 12 31V17L30 10Z" stroke="currentColor" stroke-width="2.5" fill="currentColor" fill-opacity="0.10"/><path d="M30 18V44M20 28H40" stroke="currentColor" stroke-width="1.8" stroke-opacity="0.65"/>',
      eye: '<path d="M8 30C14 19 22 15 30 15C38 15 46 19 52 30C46 41 38 45 30 45C22 45 14 41 8 30Z" stroke="currentColor" stroke-width="2.4"/><circle cx="30" cy="30" r="7" stroke="currentColor" stroke-width="2.4"/><circle cx="30" cy="30" r="2.6" fill="currentColor"/>',
      wave: '<path d="M8 30H16L22 16L29 44L36 14L42 38L47 26L52 30" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
      twin: '<path d="M14 44L38 14M26 46L48 18M12 36L20 42M24 38L32 44" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
      prism: '<polygon points="30,10 50,46 10,46" stroke="currentColor" stroke-width="2.4" fill="currentColor" fill-opacity="0.09"/><path d="M8 26L30 30L52 20M30 30L52 36" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
      flame: '<path d="M31 10C37 19 44 24 44 34C44 43 38 49 30 49C22 49 16 43 16 34C16 27 21 22 25 18C24 24 27 27 30 27C30 20 30 15 31 10Z" stroke="currentColor" stroke-width="2.4" fill="currentColor" fill-opacity="0.14"/>',
      scale: '<path d="M30 12V48M15 21H45M15 21L9 35H21L15 21ZM45 21L39 35H51L45 21Z" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M21 48H39" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>',
      aegis: '<polygon points="30,10 47,20 47,40 30,50 13,40 13,20" stroke="currentColor" stroke-width="2.4" fill="currentColor" fill-opacity="0.10"/><path d="M23 30L28 35L38 24" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
      bolt: '<polygon points="34,10 16,33 29,33 25,50 44,27 31,27" stroke="currentColor" stroke-width="2.3" fill="currentColor" fill-opacity="0.14" stroke-linejoin="round"/>',
      quill: '<path d="M46 12C34 14 23 23 16 38L13 48L23 44C36 39 45 27 46 12Z" stroke="currentColor" stroke-width="2.3" stroke-linejoin="round"/><path d="M16 44L38 22" stroke="currentColor" stroke-width="2"/>',
      coin: '<circle cx="30" cy="30" r="18" stroke="currentColor" stroke-width="2.4" fill="currentColor" fill-opacity="0.10"/><rect x="24" y="24" width="12" height="12" stroke="currentColor" stroke-width="2"/>',
      tea: '<path d="M15 24H41V34C41 41 36 46 28 46C20 46 15 41 15 34V24Z" stroke="currentColor" stroke-width="2.4"/><path d="M41 26H45C48 26 49 28 49 31C49 34 48 36 45 36H41" stroke="currentColor" stroke-width="2.2"/><path d="M23 18C23 15 25 15 25 12M31 18C31 15 33 15 33 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
      crown: '<path d="M12 42L16 19L24 30L30 15L36 30L44 19L48 42H12Z" stroke="currentColor" stroke-width="2.4" fill="currentColor" fill-opacity="0.14" stroke-linejoin="round"/>',
      sonic: '<circle cx="22" cy="30" r="6" fill="currentColor"/><path d="M32 21C37 25 37 35 32 39M38 15C46 22 46 38 38 45M44 10C54 20 54 40 44 50" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
      storm: '<circle cx="30" cy="30" r="18" stroke="currentColor" stroke-width="2.2" stroke-dasharray="10 6"/><circle cx="30" cy="30" r="10" stroke="currentColor" stroke-width="2.2"/><polygon points="32,16 24,31 31,31 28,44 37,29 30,29" fill="currentColor"/>'
    };
    return '<svg class="card-art-svg" viewBox="0 0 60 60" fill="none">' + (map[art] || map.sword) + '</svg>';
  }

  function getRoomSvgGlyph(type, x, y) {
    const g = {
      listening_dictation: '<path d="M-9 0H-5L-2 -8L2 8L5 -5L7 2H10" stroke="#2383b8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
      listening_distractor: '<path d="M-8 -5L0 3L8 -5M-8 3L0 10L8 3" stroke="#2383b8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
      listening_map: '<polygon points="0,-10 4,0 0,10 -4,0" fill="rgba(35,131,184,0.22)" stroke="#2383b8" stroke-width="1.9"/>',
      reading_tfng: '<path d="M0 -9V9M-9 -4H9M-9 -4L-12 4H-6Z M9 -4L6 4H12Z" stroke="#148f77" stroke-width="1.8" fill="none" stroke-linejoin="round"/>',
      reading_synonym: '<path d="M-9 -4H7M4 -8L8 -4L4 0M9 4H-7M-4 0L-8 4L-4 8" stroke="#148f77" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
      reading_heading: '<path d="M-8 -7H8M-8 -1H8M-8 5H2" stroke="#148f77" stroke-width="2.2" stroke-linecap="round"/>',
      reading_summary: '<rect x="-8" y="-9" width="16" height="18" rx="2.5" stroke="#148f77" stroke-width="1.9" fill="rgba(20,143,119,0.12)"/><path d="M-4 -4H4M-4 0H4M-4 4H1" stroke="#148f77" stroke-width="1.7" stroke-linecap="round"/>',
      elite: '<path d="M-8 -4C-8 -10 8 -10 8 -4V3L5 8H-5L-8 3Z" stroke="#d44732" stroke-width="2" fill="rgba(212,71,50,0.14)"/><circle cx="-3" cy="-2" r="1.5" fill="#d44732"/><circle cx="3" cy="-2" r="1.5" fill="#d44732"/>',
      event: '<text x="0" y="6" text-anchor="middle" fill="#7850c4" font-size="18" font-weight="800">缘</text>',
      shop: '<circle cx="0" cy="0" r="8.5" stroke="#c27d18" stroke-width="2" fill="rgba(194,125,24,0.14)"/><rect x="-3.2" y="-3.2" width="6.4" height="6.4" stroke="#c27d18" stroke-width="1.5" fill="none"/>',
      rest: '<path d="M0 -10C4 -4 8 -1 8 4C8 8 4 10 0 10C-4 10 -8 8 -8 4C-8 0 -4 -4 0 -10Z" stroke="#148f77" stroke-width="2" fill="rgba(20,143,119,0.18)"/>',
      boss: '<path d="M-11 7L-8 -7L-2 0L0 -9L2 0L8 -7L11 7Z" stroke="#d44732" stroke-width="2" fill="rgba(212,71,50,0.22)" stroke-linejoin="round"/>'
    };
    return '<g transform="translate(' + x + ',' + y + ')">' + (g[type] || g.event) + '</g>';
  }

  function renderCardHtml(inst, opts) {
    const o = opts || {};
    const def = Engine.getCardDef(inst);
    if (!def) return '';
    const rarityLabel = def.rarity === 'legendary' ? '天阶' : (def.rarity === 'rare' ? '玄阶' : (def.rarity === 'starter' ? '入门' : '黄阶'));
    const tiltStyle = typeof o.tilt === 'number' ? ' style="--tilt:' + o.tilt + 'deg"' : '';
    const attrs = o.attr || '';
    const dis = o.disabled ? ' disabled' : '';
    const footRight = o.price ? (o.price + ' 灵石') : (o.hotkey ? ('[' + o.hotkey + ']') : rarityLabel);

    return '<button type="button" class="game-card type-' + def.type + ' rarity-' + def.rarity + '" ' + attrs + dis + tiltStyle + '>' +
      '<span class="card-cost-gem">' + def.cost + '</span>' +
      '<div>' +
        '<div class="card-art-frame">' + getCardArtSvg(def.art) + '</div>' +
        '<div class="card-title-row">' +
          '<span class="card-name' + (def.upgraded ? ' upgraded' : '') + '">' + Engine.escapeHtml(def.name) + '</span>' +
          '<span class="card-tag">' + Engine.escapeHtml(def.skillTag) + '</span>' +
        '</div>' +
        '<div class="card-desc">' + Engine.escapeHtml(def.desc) + '</div>' +
      '</div>' +
      '<div class="card-foot"><span>' + Engine.escapeHtml(def.en) + '</span><strong>' + Engine.escapeHtml(footRight) + '</strong></div>' +
    '</button>';
  }

  /* ==================== Toast, HUD, Timer & Wave Helpers ==================== */
  function showToast(message) {
    const host = $('toastHost');
    if (!host) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    host.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 3100);
  }

  function updateApiStatusDot() {
    const dot = $('apiStatusDot');
    if (!dot) return;
    const cfg = API.loadConfig();
    const ready = cfg.protocol === 'antigravity' ? state.serverInfo.agyInstalled : API.isReady(cfg);
    dot.classList.toggle('ready', Boolean(ready));
  }

  function updateRealmHud() {
    const meta = Engine.loadMeta();
    const info = Engine.getRealmInfo(meta.cultivationXp);
    if ($('hudRealmName')) $('hudRealmName').textContent = info.realm.name;
    if ($('hudRealmBar')) $('hudRealmBar').style.width = info.pct + '%';
    if ($('hudRealmXp')) {
      $('hudRealmXp').textContent = info.isMax
        ? (info.xp + ' 修为 · 圆满')
        : (info.inStage + ' / ' + info.needInStage + ' 修为');
    }
  }

  function awardCultivation(amount, showArenaFloat) {
    const res = Engine.gainCultivation(state.run, amount);
    updateRealmHud();
    if (showArenaFloat && res.gain > 0) Arena.triggerXpGain(res.gain);
    if (res.brokeThrough) {
      Sound.SFX.breakthrough();
      if (state.view === 'combat') Arena.triggerBreakthrough(res.realm.name);
      showToast('境界突破！晋升【' + res.realm.name + '】（' + res.realm.bandHint + '），气血上限与听读神识永久提升！');
    }
    return res;
  }

  function updatePlayModeUi() {
    const pm = Engine.getPlayMode();
    const isFocus = pm === 'focus';
    document.body.classList.toggle('playmode-focus', isFocus);
    const btn = $('navPlayModeBtn');
    if (btn) {
      btn.textContent = isFocus ? '🪷 清心试炼' : '⚔ 剑意肉鸽';
      btn.classList.toggle('focus-active', isFocus);
      btn.setAttribute('aria-pressed', String(isFocus));
    }
  }

  function togglePlayMode(targetMode) {
    const cur = Engine.getPlayMode();
    const next = (targetMode === 'focus' || targetMode === 'roguelike') ? targetMode : (cur === 'focus' ? 'roguelike' : 'focus');
    Engine.setPlayMode(next, state.run);
    updatePlayModeUi();
    updateTopHud();
    if (state.view === 'title') renderTitle();
    else if (state.view === 'combat' && UI.renderCombatBody) UI.renderCombatBody();
    showToast(next === 'focus'
      ? '已切换至【清心试炼模式】：零卡牌干扰极简刷题（已同步记入 A/B 对照日志）'
      : '已切换至【剑意肉鸽模式】：完整仙法卡牌构筑与护盾连击策略');
    return next;
  }

  function updateTopHud() {
    updateRealmHud();
    updatePlayModeUi();
    const hud = $('runHud');
    const mapBtn = $('navMapBtn');
    const deckBtn = $('navDeckBtn');
    const vocabBtn = $('navVocabBtn');
    const isFocus = Engine.getPlayMode() === 'focus';
    if (vocabBtn) vocabBtn.classList.toggle('active', state.view === 'vocab');
    const r = state.run;
    if (!r || state.view === 'title' || state.view === 'vocab') {
      hud.hidden = true;
      mapBtn.hidden = !(r && state.view === 'vocab' && r.status === 'map');
      deckBtn.hidden = true;
      return;
    }
    hud.hidden = false;
    mapBtn.hidden = (state.view === 'map' || state.view === 'end');
    deckBtn.hidden = (state.view === 'end' || isFocus);
    $('hudFloor').textContent = r.floor + '/10';
    $('hudHp').textContent = r.hp + '/' + r.maxHp;
    $('hudGold').textContent = String(r.gold);
    $('hudDeckCount').textContent = String((r.deck || []).length);
    const meta = Engine.loadMeta();
    const lBand = Engine.estimateBand(meta.listeningCorrect, meta.listeningTotal, meta.elo.listening);
    const rBand = Engine.estimateBand(meta.readingCorrect, meta.readingTotal, meta.elo.reading);
    $('hudBand').textContent = 'L ' + lBand + ' · R ' + rBand;
  }

  function stopRoundTimer() {
    if (state.timerIntervalId) {
      clearInterval(state.timerIntervalId);
      state.timerIntervalId = null;
    }
  }

  function startRoundTimer() {
    stopRoundTimer();
    const c = state.combat;
    if (!c) return;
    c.roundStartedAt = Date.now();
    c.lastElapsedMs = 0;
    c.overtimeShieldTicks = 0;
    c.overtimeShieldTotal = 0;
    const updateTick = function () {
      const badge = $('questionTimerBadge');
      if (!state.combat || state.combat.turnResolved) return;
      const curC = state.combat;
      const sec = Math.floor((Date.now() - curC.roundStartedAt) / 1000);
      const target = Engine.getTargetSec(curC.mode);
      const paceActive = Engine.isPacePressureActive(null, curC.enemy);

      // Speed-training combat coupling: JinDan+ realm or Boss fight condenses enemy shield on overtime
      if (paceActive && sec > target && curC.enemy && curC.enemy.hp > 0) {
        const wantedTicks = Math.min(3, 1 + Math.floor((sec - target - 1) / 15));
        while ((curC.overtimeShieldTicks || 0) < wantedTicks) {
          curC.overtimeShieldTicks = (curC.overtimeShieldTicks || 0) + 1;
          const gain = Engine.calcOvertimeShieldGain(curC.overtimeShieldTicks, curC.enemy.isBoss);
          if (gain > 0) {
            curC.enemy.shield = (curC.enemy.shield || 0) + gain;
            curC.overtimeShieldTotal = (curC.overtimeShieldTotal || 0) + gain;
            Sound.SFX.shield();
            if (UI.syncArena) UI.syncArena();
            showToast('⏱ 超时劫压！' + curC.enemy.name + ' 凝聚 +' + gain + ' 灵盾（先扫定位词，勿逐词精译！）');
          }
        }
      }

      if (badge) {
        let suffix = '';
        if (curC.overtimeShieldTotal > 0) suffix = ' · 敌盾+' + curC.overtimeShieldTotal;
        else if (paceActive) suffix = ' · 劫压';
        badge.textContent = '⏱ ' + sec + 's / ' + target + 's' + suffix;
        badge.classList.toggle('overtime', sec > target);
      }
    };
    state.timerIntervalId = setInterval(updateTick, 500);
    setTimeout(updateTick, 20);
  }

  function getRoundElapsedMs() {
    const c = state.combat;
    if (!c || !c.roundStartedAt) return 0;
    const ms = Math.max(200, Date.now() - c.roundStartedAt);
    c.lastElapsedMs = ms;
    return ms;
  }

  function renderTimerPillHtml(mode) {
    const c = state.combat;
    const target = Engine.getTargetSec(mode);
    const sec = (c && c.turnResolved && c.lastElapsedMs)
      ? (c.lastElapsedMs / 1000).toFixed(1)
      : (c && c.roundStartedAt ? Math.floor((Date.now() - c.roundStartedAt) / 1000) : 0);
    const over = Number(sec) > target;
    const paceActive = Boolean(c && Engine.isPacePressureActive(null, c.enemy));
    const shieldNote = (c && c.overtimeShieldTotal > 0) ? (' · 敌盾+' + c.overtimeShieldTotal) : (paceActive ? ' · 劫压' : '');
    const titleTip = paceActive
      ? '高阶考场配速压力已激活（金丹期以上或渡劫 Boss 战）：超时将令心魔自动凝聚灵盾，训练先扫定位词的实战节奏'
      : '建议作答时长（金丹期起或 Boss 战开启超时凝盾劫压）';
    return '<span id="questionTimerBadge" class="timer-pill' + (over ? ' overtime' : '') + (paceActive ? ' pace-active' : '') + '" title="' + titleTip + '">⏱ ' + sec + 's / ' + target + 's' + shieldNote + '</span>';
  }

  function buildEloMetricHtml(eloRes) {
    if (!eloRes) return '';
    const sec = (eloRes.timeMs / 1000).toFixed(1);
    const sign = eloRes.delta >= 0 ? '+' : '';
    const skillName = eloRes.skill === 'listening' ? '听力 Elo' : '阅读 Elo';
    const eloCls = eloRes.delta > 0 ? 'up' : (eloRes.delta < 0 ? 'down' : '');
    const timeCls = eloRes.overtime ? 'warn' : 'up';
    const paceLabel = eloRes.overtime ? ('超时（建议 ≤ ' + eloRes.targetSec + 's）') : ('达标（≤ ' + eloRes.targetSec + 's）');
    return '<div class="elo-metric-strip">' +
      '<span class="elo-chip ' + timeCls + '">⏱ 本题用时 ' + sec + 's · ' + paceLabel + '</span>' +
      '<span class="elo-chip ' + eloCls + '">' + skillName + ' ' + eloRes.playerBefore + ' → ' + eloRes.playerAfter + ' (' + sign + eloRes.delta + ')</span>' +
      '<span class="elo-chip">题难分 ' + eloRes.itemBefore + ' → ' + eloRes.itemAfter + '</span>' +
    '</div>';
  }

  function stopWaveAnim() {
    if (state.waveAnimId) {
      cancelAnimationFrame(state.waveAnimId);
      state.waveAnimId = null;
    }
  }

  function startWaveAnim(canvasId) {
    stopWaveAnim();
    const canvas = $(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let phase = 0;

    function draw() {
      const w = canvas.width = canvas.clientWidth || 240;
      const h = canvas.height = 42;
      ctx.clearRect(0, 0, w, h);
      const speaking = Sound.isSpeaking();
      const bars = 32;
      const step = w / bars;
      for (let i = 0; i < bars; i++) {
        const amp = speaking ? (0.28 + 0.66 * Math.abs(Math.sin(phase * 0.12 + i * 0.48) * Math.cos(phase * 0.05 + i * 0.21))) : 0.15;
        const barH = Math.max(4, amp * (h - 8));
        ctx.fillStyle = speaking ? '#148f77' : 'rgba(77,108,102,0.28)';
        ctx.fillRect(i * step + 2, (h - barH) / 2, Math.max(2, step - 4), barH);
      }
      phase++;
      state.waveAnimId = requestAnimationFrame(draw);
    }
    draw();
  }

  /* ==================== Sunlit Xianxia Title Screen & Vocab Launcher ==================== */
  function openVocabTrainer() {
    Sound.stopSpeech();
    stopWaveAnim();
    stopRoundTimer();
    Arena.detach();
    state.view = 'vocab';
    state.combat = null;
    updateTopHud();
    if (global.SpireVocabTrainer) {
      global.SpireVocabTrainer.mount($('stage'), {
        awardCultivation: function (xp) { awardCultivation(xp, false); },
        showToast: showToast,
        onExit: renderTitle
      });
    }
  }

  function renderTitle() {
    if (global.SpireVocabTrainer) global.SpireVocabTrainer.unmount();
    Sound.stopSpeech();
    stopWaveAnim();
    stopRoundTimer();
    Arena.detach();
    state.view = 'title';
    updateTopHud();

    const meta = Engine.loadMeta();
    const savedRun = Engine.loadRun();
    const rInfo = Engine.getRealmInfo(meta.cultivationXp);
    const tribScale = Engine.getTribulationScale(meta);
    const lBand = Engine.estimateBand(meta.listeningCorrect, meta.listeningTotal, meta.elo.listening);
    const rBand = Engine.estimateBand(meta.readingCorrect, meta.readingTotal, meta.elo.reading);

    const archHtml = Data.ARCHETYPES.map(function (a) {
      const checked = state.selectedArchetype === a.id;
      const relic = Data.RELICS[a.startRelic];
      const totalHp = a.hp + rInfo.realm.hpBonus;
      return '<label class="arch-option' + (checked ? ' selected' : '') + '">' +
        '<input type="radio" name="archetype" value="' + a.id + '"' + (checked ? ' checked' : '') + '>' +
        '<div><div class="arch-name">' + Engine.escapeHtml(a.name) + ' · ' + Engine.escapeHtml(a.subtitle) + '</div>' +
        '<div class="arch-focus">' + Engine.escapeHtml(a.focus) + '（法宝：' + Engine.escapeHtml(relic.name) + '）</div></div>' +
        '<div class="arch-perk">气血 ' + totalHp + '</div>' +
      '</label>';
    }).join('');

    const resumeHtml = (savedRun && savedRun.status === 'map')
      ? '<button type="button" class="resume-link" id="resumeRunBtn">续行上次仙途（第 ' + savedRun.floor + ' 境 · ' + Engine.escapeHtml(savedRun.archetypeName) + '）</button>'
      : '';

    const careerText = meta.totalRuns > 0
      ? '修行录：飞升 ' + meta.victories + ' / ' + meta.totalRuns + ' 次 · 听/读 Elo ' + meta.elo.listening + ' / ' + meta.elo.reading + '（估分 L ' + lBand + ' / R ' + rBand + '） · 劫强 ×' + tribScale.toFixed(2) + ' · 心魔录 ' + meta.nemesisPool.length + ' 项'
      : '十重云山肉鸽仙途 · 7 类听读真题试炼 · 16 门仙法构筑 · 七维子能力诊断与逐题计时';

    const vocabStats = global.SpireVocabTrainer ? global.SpireVocabTrainer.getStats() : { totalWords: 1616, masteredCount: 0, wrongCount: 0 };
    const vocabCtaLabel = vocabStats.masteredCount > 0
      ? ('听词筑基（已斩 ' + vocabStats.masteredCount + '/' + vocabStats.totalWords + '）')
      : ('听词筑基（' + vocabStats.totalWords + ' 高频词）');

    const activePlayMode = Engine.getPlayMode();
    const modeSwitchHtml =
      '<div class="playmode-switch-card" role="group" aria-label="认知负荷模式选择">' +
        '<div class="playmode-switch-head">' +
          '<strong>认知负荷 / A·B 对照模式</strong>' +
          '<span class="muted-note">作答日志自动记录 playMode，可在心魔录查看双模式对照数据</span>' +
        '</div>' +
        '<div class="playmode-pills">' +
          '<button type="button" class="playmode-pill' + (activePlayMode === 'roguelike' ? ' active' : '') + '" data-pick-playmode="roguelike">' +
            '<span class="pm-title">⚔ 剑意肉鸽模式</span>' +
            '<span class="pm-sub">完整仙法卡牌构筑 + 护盾连击策略</span>' +
          '</button>' +
          '<button type="button" class="playmode-pill' + (activePlayMode === 'focus' ? ' active' : '') + '" data-pick-playmode="focus">' +
            '<span class="pm-title">🪷 清心试炼模式</span>' +
            '<span class="pm-sub">极简专注刷题 + 修为计时（零卡牌干扰）</span>' +
          '</button>' +
        '</div>' +
      '</div>';

    $('stage').innerHTML =
      '<section class="title-stage">' +
        '<div class="title-inner">' +
          '<div class="title-content">' +
            '<h1 class="title-h1">词境飞升</h1>' +
            '<p class="title-sub">清雅青绿国风 × 雅思听读修仙系统：支持「剑意肉鸽」与「清心试炼」双模式一键切换与 A/B 对照，内置七维子能力诊断、超时劫压训练与元认知错因自检。</p>' +
            '<div class="realm-banner">' +
              '<div class="realm-banner-left">' +
                '<div class="realm-banner-title"><span>当前修为：' + Engine.escapeHtml(rInfo.realm.name) + '</span><span class="muted-note">对应 ' + Engine.escapeHtml(rInfo.realm.bandHint) + '</span></div>' +
                '<div class="realm-banner-quote">' + Engine.escapeHtml(rInfo.realm.quote) + (rInfo.nextRealm ? (' · 距【' + rInfo.nextRealm.name + '】还差 ' + (rInfo.needInStage - rInfo.inStage) + ' 修为') : ' · 已臻化境') + '</div>' +
                '<div class="realm-banner-bar"><div class="realm-banner-fill" style="width:' + rInfo.pct + '%"></div></div>' +
              '</div>' +
              '<div class="realm-banner-bonus">道基与天劫<br>血+' + rInfo.realm.hpBonus + ' · 攻+' + rInfo.realm.atkBonus + ' · 劫×' + tribScale.toFixed(2) + '</div>' +
            '</div>' +
            modeSwitchHtml +
            '<div class="archetype-list">' + archHtml + '</div>' +
            '<div class="title-actions">' +
              '<button type="button" class="primary-btn title-cta" id="startRunBtn">' + (activePlayMode === 'focus' ? '进入清心试炼' : '踏入仙途') + '</button>' +
              '<button type="button" class="ghost-btn title-vocab-cta" id="openVocabFromTitleBtn">' + Engine.escapeHtml(vocabCtaLabel) + '</button>' +
              resumeHtml +
            '</div>' +
            '<div class="career-footnote">' + Engine.escapeHtml(careerText) + '</div>' +
          '</div>' +
        '</div>' +
      '</section>';

    document.querySelectorAll('[data-pick-playmode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        Sound.SFX.click();
        togglePlayMode(btn.getAttribute('data-pick-playmode'));
      });
    });

    document.querySelectorAll('input[name="archetype"]').forEach(function (radio) {
      radio.addEventListener('change', function () {
        Sound.SFX.click();
        state.selectedArchetype = radio.value;
        document.querySelectorAll('.arch-option').forEach(function (card) {
          card.classList.toggle('selected', card.querySelector('input').checked);
        });
      });
    });

    $('startRunBtn').addEventListener('click', function () {
      Sound.SFX.cardPlay('power');
      state.run = Engine.createNewRun(state.selectedArchetype);
      UI.renderMap();
    });

    if ($('openVocabFromTitleBtn')) {
      $('openVocabFromTitleBtn').addEventListener('click', function () {
        Sound.SFX.click();
        openVocabTrainer();
      });
    }

    if ($('resumeRunBtn')) {
      $('resumeRunBtn').addEventListener('click', function () {
        Sound.SFX.click();
        state.run = savedRun;
        UI.renderMap();
      });
    }
  }

  /* ==================== Shared Deck & API Config Modals ==================== */
  function openDeckDialog() {
    if (!state.run) return;
    const deck = state.run.deck || [];
    $('deckDialogMeta').textContent = '本命牌库共 ' + deck.length + ' 门仙法（已淬炼 + 境 ' + deck.filter(function (c) { return c.upgraded; }).length + ' 门）。在灵泉洞府可淬炼升级，在灵宝坊市可请牌或散功化牌。';
    $('deckGrid').innerHTML = deck.map(function (inst) { return renderCardHtml(inst, {}); }).join('');
    $('deckDialog').showModal();
  }

  function openApiDialog() {
    const dlg = $('apiDialog'); const cfg = API.loadConfig();
    const isWeb = API.isStaticWebMode && API.isStaticWebMode();
    $('geminiModelPresets').innerHTML = API.GEMINI_MODELS.map(function (m) { return '<option value="' + m.value + '">' + Engine.escapeHtml(m.label) + '</option>'; }).join('');
    $('agyModelSelect').innerHTML = API.AGY_MODELS.map(function (m) { return '<option value="' + m.value + '">' + Engine.escapeHtml(m.label) + '</option>'; }).join('');
    document.querySelectorAll('input[name="protocol"]').forEach(function (r) {
      const optWrap = r.closest('.seg-opt');
      if (r.value === 'antigravity' && optWrap) optWrap.hidden = isWeb;
      r.checked = (r.value === (isWeb && cfg.protocol === 'antigravity' ? 'gemini' : cfg.protocol));
    });
    $('apiKeyInput').value = cfg.apiKey; $('apiBaseUrlInput').value = cfg.baseUrl; $('apiModelInput').value = cfg.model;
    $('agyModelSelect').value = cfg.agyModel || ''; $('targetBandSelect').value = cfg.targetBand || '6.5';
    $('customTopicInput').value = cfg.customTopic || ''; $('autoAiRoomsCheck').checked = Boolean(cfg.autoAiRooms);
    $('apiTestMsg').hidden = true;
    syncProtocolFields(isWeb && cfg.protocol === 'antigravity' ? 'gemini' : cfg.protocol);
    dlg.showModal();
  }

  function syncProtocolFields(proto) {
    const isAgy = proto === 'antigravity';
    $('apiKeyFields').hidden = isAgy; $('agyBridgeFields').hidden = !isAgy;
    if (isAgy) {
      $('agyBridgeStatus').textContent = state.serverInfo.agyInstalled ? ('本地 Antigravity CLI 桥接已就绪（' + (state.serverInfo.version || '已安装') + '），免外部 Key 即用。') : '未检测到本地 agy 命令，请切换 Gemini API 或 OpenAI 兼容接口。';
    } else if (proto === 'gemini') {
      if (!$('apiBaseUrlInput').value || /openai|deepseek/i.test($('apiBaseUrlInput').value)) $('apiBaseUrlInput').value = 'https://generativelanguage.googleapis.com';
      if (!$('apiModelInput').value || /gpt|deepseek/i.test($('apiModelInput').value)) $('apiModelInput').value = 'gemini-helium';
    } else if (proto === 'openai') {
      if (!$('apiBaseUrlInput').value || /googleapis/i.test($('apiBaseUrlInput').value)) $('apiBaseUrlInput').value = 'https://api.deepseek.com';
      if (!$('apiModelInput').value || /^gemini/i.test($('apiModelInput').value)) $('apiModelInput').value = 'deepseek-chat';
    }
  }

  function readApiForm() {
    const checked = document.querySelector('input[name="protocol"]:checked');
    return { protocol: checked ? checked.value : 'gemini', apiKey: $('apiKeyInput').value.trim(), baseUrl: $('apiBaseUrlInput').value.trim(), model: $('apiModelInput').value.trim(), agyModel: $('agyModelSelect').value, targetBand: $('targetBandSelect').value, customTopic: $('customTopicInput').value.trim() || '学术随机', autoAiRooms: $('autoAiRoomsCheck').checked };
  }

  /* ==================== Global Shell Wiring & Bootstrap ==================== */
  function bindGlobalEvents() {
    $('brandHomeBtn').addEventListener('click', function () { Sound.SFX.click(); renderTitle(); });
    if ($('navPlayModeBtn')) $('navPlayModeBtn').addEventListener('click', function () { Sound.SFX.click(); togglePlayMode(); });
    $('navDeckBtn').addEventListener('click', function () { Sound.SFX.click(); openDeckDialog(); });
    $('navMapBtn').addEventListener('click', function () { if (state.run) { Sound.SFX.click(); UI.renderMap(); } });
    if ($('navVocabBtn')) $('navVocabBtn').addEventListener('click', function () { Sound.SFX.click(); openVocabTrainer(); });
    $('navCodexBtn').addEventListener('click', function () { Sound.SFX.click(); UI.openCodexDialog(); });
    $('navAudioBtn').addEventListener('click', function () { Sound.SFX.click(); UI.openLibraryDialog(); });
    $('navApiBtn').addEventListener('click', function () { Sound.SFX.click(); openApiDialog(); });
    $('navMuteBtn').addEventListener('click', function () { const m = Sound.setMuted(!Sound.isMuted()); $('navMuteBtn').textContent = m ? '🔇' : '🔊'; showToast(m ? '音效已静音' : '古琴音效已开启'); });

    document.querySelectorAll('[data-close-dialog]').forEach(function (btn) { btn.addEventListener('click', function () { const dlg = $(btn.getAttribute('data-close-dialog')); if (dlg) dlg.close(); }); });
    document.querySelectorAll('dialog.spire-dialog').forEach(function (dlg) { dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); }); });

    document.querySelectorAll('input[name="protocol"]').forEach(function (r) { r.addEventListener('change', function () { syncProtocolFields(r.value); }); });
    $('toggleKeyVisBtn').addEventListener('click', function () { const inp = $('apiKeyInput'); const h = inp.type === 'password'; inp.type = h ? 'text' : 'password'; $('toggleKeyVisBtn').textContent = h ? '隐藏' : '显示'; });
    $('testApiBtn').addEventListener('click', async function () {
      const msg = $('apiTestMsg'); msg.hidden = false; msg.className = 'api-test-msg'; msg.textContent = '正在测试灵枢连通…';
      try { await API.testConnection(readApiForm()); msg.className = 'api-test-msg ok'; msg.textContent = '灵枢已接通！可随时推演全新 AI 真题秘境。'; }
      catch (err) { msg.className = 'api-test-msg bad'; msg.textContent = '连接失败：' + err.message; }
    });
    $('apiForm').addEventListener('submit', function (e) {
      e.preventDefault();
      API.saveConfig(readApiForm());
      updateApiStatusDot();
      $('apiDialog').close();
      showToast('灵枢 API 配置已保存');
      if (state.view === 'map') UI.renderMap();
    });

    if (UI.bindCodexEvents) UI.bindCodexEvents();
    if (UI.bindLibraryEvents) UI.bindLibraryEvents();

    document.addEventListener('keydown', function (e) {
      if (UI.handleCombatKeydown) UI.handleCombatKeydown(e);
    });
  }

  async function init() {
    if (global.SpireTelemetry) global.SpireTelemetry.init();
    if (API.isStaticWebMode && API.isStaticWebMode() && $('syncNotebookBtn')) {
      $('syncNotebookBtn').hidden = true;
    }
    Sound.onSpeakingChange(function (playing) {
      if (UI.syncAudioButtons) UI.syncAudioButtons(playing);
    });
    bindGlobalEvents();
    renderTitle();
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
      API.saveConfig({ protocol: 'antigravity' });
      updateApiStatusDot();
    }
  }

  const UI = {
    $: $,
    state: state,
    getCardArtSvg: getCardArtSvg,
    getRoomSvgGlyph: getRoomSvgGlyph,
    renderCardHtml: renderCardHtml,
    showToast: showToast,
    updateApiStatusDot: updateApiStatusDot,
    updatePlayModeUi: updatePlayModeUi,
    togglePlayMode: togglePlayMode,
    updateRealmHud: updateRealmHud,
    awardCultivation: awardCultivation,
    updateTopHud: updateTopHud,
    stopRoundTimer: stopRoundTimer,
    startRoundTimer: startRoundTimer,
    getRoundElapsedMs: getRoundElapsedMs,
    renderTimerPillHtml: renderTimerPillHtml,
    buildEloMetricHtml: buildEloMetricHtml,
    stopWaveAnim: stopWaveAnim,
    startWaveAnim: startWaveAnim,
    openVocabTrainer: openVocabTrainer,
    renderTitle: renderTitle,
    openDeckDialog: openDeckDialog,
    openApiDialog: openApiDialog
  };

  global.SpireUI = UI;
  document.addEventListener('DOMContentLoaded', init);
})(window);
