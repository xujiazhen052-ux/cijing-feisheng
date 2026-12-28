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
    lootData: null,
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

  /* ==================== Map Node Sigils ==================== */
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
      rest: '<path d="M0 -10C4 -4 8 -1 8 4C8 8 4 10 0 10C-4 10 -8 8 -8 4C-8 0 -4 -4 0 -10Z" stroke="#148f77" stroke-width="2" fill="rgba(20,143,119,0.18)"/>',
      boss: '<path d="M-11 7L-8 -7L-2 0L0 -9L2 0L8 -7L11 7Z" stroke="#d44732" stroke-width="2" fill="rgba(212,71,50,0.22)" stroke-linejoin="round"/>'
    };
    return '<g transform="translate(' + x + ',' + y + ')">' + (g[type] || g.rest) + '</g>';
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

  function isAiReady() {
    const cfg = API.loadConfig();
    return Boolean(cfg.protocol === 'antigravity' ? state.serverInfo.agyInstalled : API.isReady(cfg));
  }

  function updateApiStatusDot() {
    const dot = $('apiStatusDot');
    if (!dot) return;
    dot.classList.toggle('ready', isAiReady());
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
    if (showArenaFloat && res.gain > 0 && state.run && !state.run.isQuickPractice) {
      Arena.triggerXpGain(res.gain);
    }
    if (res.brokeThrough) {
      Sound.SFX.breakthrough();
      if (state.view === 'combat' && state.run && !state.run.isQuickPractice) {
        Arena.triggerBreakthrough(res.realm.name);
      }
      showToast('境界突破！晋升【' + res.realm.name + '】（' + res.realm.bandHint + '）');
    }
    return res;
  }

  function updateTopHud() {
    updateRealmHud();
    const hud = $('runHud');
    const practiceBtn = $('navPracticeBtn');
    const mapBtn = $('navMapBtn');
    const vocabBtn = $('navVocabBtn');

    const isQuick = Boolean(state.view === 'combat' && state.run && state.run.isQuickPractice);
    const isClimb = Boolean((state.view === 'map' || state.view === 'rest' || state.view === 'loot' || (state.view === 'combat' && state.run && !state.run.isQuickPractice)));

    if (practiceBtn) practiceBtn.classList.toggle('active', isQuick);
    if (mapBtn) mapBtn.classList.toggle('active', isClimb);
    if (vocabBtn) vocabBtn.classList.toggle('active', state.view === 'vocab');

    if (!hud) return;
    const r = state.run;
    if (!r || r.isQuickPractice || state.view === 'title' || state.view === 'vocab' || state.view === 'end') {
      hud.hidden = true;
      return;
    }
    hud.hidden = false;
    const totalFloors = r.totalFloors || (r.map ? r.map.length : 5) || 5;
    if ($('hudFloor')) $('hudFloor').textContent = (r.floor || 0) + '/' + totalFloors;
    if ($('hudHp')) $('hudHp').textContent = r.hp + '/' + r.maxHp;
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
      const paceActive = !curC.isQuickPractice && Engine.isPacePressureActive(null, curC.enemy);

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
            showToast('超时提醒：' + curC.enemy.name + ' 凝聚 +' + gain + ' 护盾，先扫关键词再精读');
          }
        }
      }

      if (badge) {
        let suffix = '';
        if (curC.overtimeShieldTotal > 0) suffix = ' · 敌盾+' + curC.overtimeShieldTotal;
        badge.textContent = '用时 ' + sec + 's / 建议 ' + target + 's' + suffix;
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
    let suffix = '';
    if (c && c.overtimeShieldTotal > 0) suffix = ' · 敌盾+' + c.overtimeShieldTotal;
    return '<span class="timer-pill' + (over ? ' overtime' : '') + '" id="questionTimerBadge">用时 ' + sec + 's / 建议 ' + target + 's' + suffix + '</span>';
  }

  function buildEloMetricHtml(eloRes) {
    if (!eloRes) return '';
    const sign = eloRes.playerDelta >= 0 ? '+' : '';
    const secStr = (eloRes.timeMs / 1000).toFixed(1) + 's';
    return '<div class="elo-metric-strip">' +
      '<span class="elo-chip">耗时 ' + secStr + (eloRes.overtime ? '（超时）' : '') + '</span>' +
      '<span class="elo-chip">估分 ' + Engine.escapeHtml(eloRes.bandAfter) + '</span>' +
      '<span class="elo-chip ' + (eloRes.playerDelta >= 0 ? 'up' : 'down') + '">能力分 ' + eloRes.playerBefore + ' → ' + eloRes.playerAfter + ' (' + sign + eloRes.playerDelta + ')</span>' +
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

  /* ==================== Launchers & Clean Home Screen ==================== */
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

  function startClimbOrResume(forceNew) {
    const saved = Engine.loadRun();
    if (!forceNew && saved && saved.status === 'map' && Array.isArray(saved.map) && saved.map.length === 5) {
      state.run = saved;
    } else {
      state.run = Engine.createNewRun('balanced');
    }
    UI.renderMap();
  }

  function startQuickPractice(mode) {
    const cleanMode = Engine.ROOM_META[mode] ? mode : 'listening_dictation';
    state.run = Engine.createQuickPracticeRun(cleanMode);
    if (UI.startQuickPracticeView) {
      UI.startQuickPracticeView(cleanMode);
    }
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
    const hasSaved5 = Boolean(savedRun && savedRun.status === 'map' && Array.isArray(savedRun.map) && savedRun.map.length === 5);
    const rInfo = Engine.getRealmInfo(meta.cultivationXp);
    const totalAnswered = (meta.listeningTotal || 0) + (meta.readingTotal || 0);
    const vocabStats = global.SpireVocabTrainer ? global.SpireVocabTrainer.getStats() : { totalWords: 1616, masteredCount: 0 };

    const renderModeBtn = function (m, skillCls) {
      return '<button type="button" class="quick-mode-tile ' + skillCls + '" data-quick-mode="' + m.id + '">' +
        '<span class="qm-name">' + Engine.escapeHtml(m.name) + '</span>' +
        '<span class="qm-desc">' + Engine.escapeHtml(m.desc) + '</span>' +
      '</button>';
    };

    const climbBtnText = hasSaved5
      ? ('继续 5 关闯关（第 ' + (savedRun.floor || 1) + '/5 关）')
      : '开始 5 关闯关';

    $('stage').innerHTML =
      '<section class="title-stage">' +
        '<div class="home-shell">' +
          '<header class="home-hero">' +
            '<h1 class="title-h1">词境飞升</h1>' +
            '<p class="title-sub">国风雅思听读训练：答对真题即可出剑退敌、积累修为，答错自动记入错题本并定位弱项。</p>' +
          '</header>' +

          '<section class="home-block" aria-labelledby="quickPracticeHeading">' +
            '<div class="home-block-head">' +
              '<h2 id="quickPracticeHeading">自由选题直练</h2>' +
              '<span class="muted-note">点选任意雅思题型，1 秒直接做题（零血量压力，照常涨修为与记错题）</span>' +
            '</div>' +
            '<div class="quick-group-label">雅思听力（3 类）</div>' +
            '<div class="quick-mode-grid cols-3">' +
              QUICK_MODES_LISTENING.map(function (m) { return renderModeBtn(m, 'skill-l'); }).join('') +
            '</div>' +
            '<div class="quick-group-label" style="margin-top:14px;">雅思阅读（4 类）</div>' +
            '<div class="quick-mode-grid cols-4">' +
              QUICK_MODES_READING.map(function (m) { return renderModeBtn(m, 'skill-r'); }).join('') +
            '</div>' +
          '</section>' +

          '<div class="home-feature-row">' +
            '<section class="home-block home-feature-card">' +
              '<h2>5 关快节奏闯关</h2>' +
              '<p class="home-feature-desc">每局共 5 关（听读试炼 → 错题复仇 → 灵泉回血 → 首领战），约 5 分钟打完一局。答对出剑伤敌，答错扣气血。</p>' +
              '<div class="home-card-actions">' +
                '<button type="button" class="primary-btn" id="startRunBtn">' + Engine.escapeHtml(climbBtnText) + '</button>' +
                (hasSaved5 ? '<button type="button" class="ghost-btn" id="restartRunBtn">重新开局</button>' : '') +
              '</div>' +
            '</section>' +

            '<section class="home-block home-feature-card">' +
              '<h2>1616 核心词语音听写</h2>' +
              '<p class="home-feature-desc">播报英文发音并拼写单词；拼错闪现提示一次，直至拼对才进入下一词，夯实听力拼写基础（已掌握 ' + vocabStats.masteredCount + ' / ' + vocabStats.totalWords + ' 词）。</p>' +
              '<div class="home-card-actions">' +
                '<button type="button" class="primary-btn" id="openVocabFromTitleBtn">开始听写背词</button>' +
              '</div>' +
            '</section>' +
          '</div>' +

          '<footer class="home-status-bar">' +
            '<span>当前修为：<strong>' + Engine.escapeHtml(rInfo.realm.name) + '</strong>（' + rInfo.xp + ' 修为） · 累计已答 ' + totalAnswered + ' 题 · 待复习错题 ' + meta.nemesisPool.length + ' 题</span>' +
            '<button type="button" class="text-link-btn" id="homeOpenCodexBtn">查看错题本与七维能力诊断 →</button>' +
          '</footer>' +
        '</div>' +
      '</section>';

    document.querySelectorAll('[data-quick-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        Sound.SFX.click();
        startQuickPractice(btn.getAttribute('data-quick-mode'));
      });
    });

    $('startRunBtn').addEventListener('click', function () {
      Sound.SFX.click();
      startClimbOrResume(false);
    });

    if ($('restartRunBtn')) {
      $('restartRunBtn').addEventListener('click', function () {
        Sound.SFX.click();
        startClimbOrResume(true);
      });
    }

    $('openVocabFromTitleBtn').addEventListener('click', function () {
      Sound.SFX.click();
      openVocabTrainer();
    });

    $('homeOpenCodexBtn').addEventListener('click', function () {
      Sound.SFX.click();
      UI.openCodexDialog('analytics');
    });
  }

  /* ==================== Optional API Settings Dialog ==================== */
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
    if ($('navPracticeBtn')) {
      $('navPracticeBtn').addEventListener('click', function () {
        Sound.SFX.click();
        const curMode = (state.combat && state.combat.mode) || 'listening_dictation';
        startQuickPractice(curMode);
      });
    }
    if ($('navMapBtn')) {
      $('navMapBtn').addEventListener('click', function () {
        Sound.SFX.click();
        startClimbOrResume(false);
      });
    }
    if ($('navVocabBtn')) $('navVocabBtn').addEventListener('click', function () { Sound.SFX.click(); openVocabTrainer(); });
    $('navCodexBtn').addEventListener('click', function () { Sound.SFX.click(); UI.openCodexDialog(); });
    if ($('navAudioBtn')) $('navAudioBtn').addEventListener('click', function () { Sound.SFX.click(); UI.openLibraryDialog(); });
    $('navApiBtn').addEventListener('click', function () { Sound.SFX.click(); openApiDialog(); });
    $('navMuteBtn').addEventListener('click', function () { const m = Sound.setMuted(!Sound.isMuted()); $('navMuteBtn').textContent = m ? '🔇' : '🔊'; showToast(m ? '音效已静音' : '音效已开启'); });

    document.querySelectorAll('[data-close-dialog]').forEach(function (btn) { btn.addEventListener('click', function () { const dlg = $(btn.getAttribute('data-close-dialog')); if (dlg) dlg.close(); }); });
    document.querySelectorAll('dialog.spire-dialog').forEach(function (dlg) { dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); }); });

    document.querySelectorAll('input[name="protocol"]').forEach(function (r) { r.addEventListener('change', function () { syncProtocolFields(r.value); }); });
    $('toggleKeyVisBtn').addEventListener('click', function () { const inp = $('apiKeyInput'); const h = inp.type === 'password'; inp.type = h ? 'text' : 'password'; $('toggleKeyVisBtn').textContent = h ? '隐藏' : '显示'; });
    $('testApiBtn').addEventListener('click', async function () {
      const msg = $('apiTestMsg'); msg.hidden = false; msg.className = 'api-test-msg'; msg.textContent = '正在测试连通性…';
      try { await API.testConnection(readApiForm()); msg.className = 'api-test-msg ok'; msg.textContent = '接口已接通！刷题时可随时调用 AI 生成新题。'; }
      catch (err) { msg.className = 'api-test-msg bad'; msg.textContent = '连接失败：' + err.message; }
    });
    $('apiForm').addEventListener('submit', function (e) {
      e.preventDefault();
      API.saveConfig(readApiForm());
      updateApiStatusDot();
      $('apiDialog').close();
      showToast('AI 扩展配置已保存');
      if (state.view === 'combat' && UI.renderCombatBody) UI.renderCombatBody();
    });

    if (UI.bindCodexEvents) UI.bindCodexEvents();
    if (UI.bindLibraryEvents) UI.bindLibraryEvents();

    document.addEventListener('keydown', function (e) {
      if (UI.handleCombatKeydown) UI.handleCombatKeydown(e);
    });
  }

  async function init() {
    if (global.SpireTelemetry) global.SpireTelemetry.init();
    const isWeb = Boolean(API.isStaticWebMode && API.isStaticWebMode());
    if (isWeb) {
      if ($('syncNotebookBtn')) $('syncNotebookBtn').hidden = true;
      // Hide local-only Cambridge PDF/MP3 archive button on public web to keep header clean
      if ($('navAudioBtn')) $('navAudioBtn').hidden = true;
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
    getRoomSvgGlyph: getRoomSvgGlyph,
    showToast: showToast,
    isAiReady: isAiReady,
    updateApiStatusDot: updateApiStatusDot,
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
    startClimbOrResume: startClimbOrResume,
    startQuickPractice: startQuickPractice,
    renderTitle: renderTitle,
    openApiDialog: openApiDialog
  };

  global.SpireUI = UI;
  document.addEventListener('DOMContentLoaded', init);
})(window);
