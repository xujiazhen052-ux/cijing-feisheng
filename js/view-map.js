(function (global) {
  'use strict';

  const UI = global.SpireUI;
  const Sound = global.SpireSound;
  const Engine = global.SpireEngine;
  const Arena = global.SpireArena;
  if (!UI) return;

  const $ = UI.$;
  const state = UI.state;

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

  /* ==================== 5-Stage Fast Climb Map (5 关快节奏闯关) ==================== */
  function renderMap(replaceHistory) {
    if (UI.cancelPendingAi) UI.cancelPendingAi();
    if (global.SpireVocabTrainer) global.SpireVocabTrainer.unmount();
    Sound.stopSpeech();
    UI.stopWaveAnim();
    UI.stopRoundTimer();
    Arena.detach();
    state.view = 'map';
    state.combat = null;

    if (state.run && !state.run.isQuickPractice && (state.run.hp <= 0 || state.run.pendingDefeat)) {
      if (UI.finishRun) { UI.finishRun(false); return; }
    }
    if (!state.run || state.run.isQuickPractice || !Array.isArray(state.run.map) || !state.run.map.length) {
      state.run = Engine.createNewRun('balanced');
    }
    const run = state.run;
    Engine.saveRun(run);
    UI.updateTopHud();
    if (UI.syncRoute) UI.syncRoute({ key: 'map', view: 'map', hash: '#climb' }, Boolean(replaceHistory));

    const selectable = Engine.getSelectableNodeIds(run);
    const meta = Engine.loadMeta();
    const rInfo = Engine.getRealmInfo(meta.cultivationXp);

    const svgW = 620;
    const rowGap = 76;
    const padTop = 44;
    const svgH = padTop + (run.map.length - 1) * rowGap + 68;
    const coords = {};

    run.map.forEach(function (row, rIdx) {
      const y = svgH - 52 - rIdx * rowGap;
      row.forEach(function (node, cIdx) {
        const span = 380;
        const leftPad = 140;
        const x = row.length === 1 ? leftPad + span / 2 : leftPad + (cIdx / (row.length - 1)) * span;
        coords[node.id] = { x: x, y: y, node: node };
      });
    });

    let edgesSvg = '';
    run.map.forEach(function (row) {
      row.forEach(function (node) {
        const p1 = coords[node.id];
        node.nextIds.forEach(function (nextId) {
          const p2 = coords[nextId];
          if (!p2) return;
          const isReachable = (run.currentNodeId === node.id && selectable.includes(nextId));
          const isVisitedEdge = run.visitedIds.includes(node.id) && run.visitedIds.includes(nextId);
          const cls = isReachable ? 'map-edge reachable' : (isVisitedEdge ? 'map-edge visited' : 'map-edge');
          const midY = (p1.y + p2.y) / 2;
          edgesSvg += '<path class="' + cls + '" d="M ' + p1.x + ' ' + p1.y + ' C ' + p1.x + ' ' + midY + ', ' + p2.x + ' ' + midY + ', ' + p2.x + ' ' + p2.y + '"/>';
        });
      });
    });

    let floorLabelsSvg = '';
    let nodesSvg = '';
    const floorNames = ['第 1 关', '第 2 关', '第 3 关', '第 4 关', '终极关'];
    run.map.forEach(function (row, rIdx) {
      const y = svgH - 52 - rIdx * rowGap;
      floorLabelsSvg += '<text class="map-floor-num" x="20" y="' + (y + 5) + '">' + (floorNames[rIdx] || ('第 ' + (rIdx + 1) + ' 关')) + '</text>';
      row.forEach(function (node) {
        const pt = coords[node.id];
        const info = Engine.ROOM_META[node.type] || { label: node.type, desc: '' };
        const isSel = selectable.includes(node.id);
        const isVis = run.visitedIds.includes(node.id);
        const isCur = run.currentNodeId === node.id;
        const r = node.type === 'boss' ? 27 : 22;
        const cls = 'map-node' + (isSel ? ' selectable' : '') + (isVis ? ' visited' : '') + (isCur ? ' current' : '');
        const a11yAttrs = isSel
          ? (' tabindex="0" role="button" aria-label="' + Engine.escapeHtml('进入第 ' + node.floor + ' 关：' + info.label + '（' + info.desc + '）') + '"')
          : ' aria-hidden="true"';

        nodesSvg += '<g class="' + cls + '" data-node-id="' + node.id + '"' + a11yAttrs + '>' +
          (isSel ? '<circle class="map-node-ring" cx="' + pt.x + '" cy="' + pt.y + '" r="' + (r + 5) + '"/>' : '') +
          '<circle class="map-node-circle" cx="' + pt.x + '" cy="' + pt.y + '" r="' + r + '"/>' +
          UI.getRoomSvgGlyph(node.type, pt.x, pt.y) +
          '<text class="map-node-label" x="' + pt.x + '" y="' + (pt.y + r + 18) + '">' + Engine.escapeHtml(info.label) + '</text>' +
        '</g>';
      });
    });

    const nextStageNum = Math.min(run.map.length, (run.floor || 0) + 1);
    const guideText = run.lockedNodeId
      ? ('当前正在攻打【第 ' + nextStageNum + ' 关】（已锁定且保留敌方残血进度），请点击下方闪烁节点继续战斗。')
      : (run.floor === 0
        ? '玩法说明：点击下方闪烁绿色圆环的任意第 1 关节点开始挑战（共 5 关，答对出剑、答错扣血，约 5 分钟通关）。'
        : ('请点击下方闪烁的【第 ' + nextStageNum + ' 关】节点继续闯关（当前气血 ' + run.hp + '/' + run.maxHp + '）。'));

    $('stage').innerHTML =
      '<div class="map-single-shell">' +
        '<section class="map-panel">' +
          '<div class="panel-head">' +
            '<div>' +
              '<h2>5 关快节奏闯关</h2>' +
              '<p class="muted-note" id="mapNodeHintLine" style="margin:4px 0 0;">' + Engine.escapeHtml(guideText) + '</p>' +
            '</div>' +
            '<span class="panel-meta">修为：' + Engine.escapeHtml(rInfo.realm.name) + ' · 待复习错题 ' + meta.nemesisPool.length + ' 题</span>' +
          '</div>' +
          '<div class="spire-map-wrap">' +
            '<svg class="spire-svg" viewBox="0 0 ' + svgW + ' ' + svgH + '" role="group" aria-label="5 关闯关路线图，可使用键盘 Tab 选择闪烁关卡并按 Enter 进入">' +
              edgesSvg + floorLabelsSvg + nodesSvg +
            '</svg>' +
          '</div>' +
          '<div class="map-foot-bar">' +
            '<label class="switch-row" style="margin:0;">' +
              '<input type="checkbox" id="mapPreferLatestToggle"' + (run.preferLatest !== false ? ' checked' : '') + '>' +
              '<span>优先刷剑19–21最新真题</span>' +
            '</label>' +
            '<button type="button" class="ghost-btn" id="mapRestartBtn">重新生成路线</button>' +
          '</div>' +
        '</section>' +
      '</div>';

    let nodeEntered = false;
    document.querySelectorAll('.map-node').forEach(function (g) {
      const nid = g.getAttribute('data-node-id');
      const nodeObj = Engine.getNodeById(run, nid);
      const showHint = function () {
        if (!nodeObj || !$('mapNodeHintLine')) return;
        const info = Engine.ROOM_META[nodeObj.type] || { label: nodeObj.type, desc: '' };
        $('mapNodeHintLine').textContent = '第 ' + nodeObj.floor + ' 关 · ' + info.label + '：' + info.desc;
      };
      g.addEventListener('mouseenter', showHint);
      if (g.classList.contains('selectable')) {
        g.addEventListener('focus', showHint);
        const activate = function () {
          if (nodeEntered) return;
          nodeEntered = true;
          Sound.SFX.click();
          enterNode(nid);
        };
        g.addEventListener('click', activate);
        g.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            activate();
          }
        });
      }
    });

    $('mapPreferLatestToggle').addEventListener('change', function (e) {
      run.preferLatest = e.target.checked;
      Engine.saveRun(run);
      UI.showToast(run.preferLatest ? '已开启：优先刷剑19–21最新真题' : '已切换：全题库随机混刷');
    });
    $('mapRestartBtn').addEventListener('click', function () {
      Sound.SFX.click();
      state.run = Engine.createNewRun('balanced');
      renderMap();
    });
  }

  function enterNode(nodeId) {
    const run = state.run;
    const node = Engine.getNodeById(run, nodeId);
    const selectable = run ? Engine.getSelectableNodeIds(run) : [];
    if (!node || !selectable.includes(node.id)) return;
    // Track in-progress node without advancing currentNodeId until the node is actually cleared
    // (prevents mid-combat skip-stage exploit and mid-Boss return softlock)
    run.activeNodeId = node.id;
    state.restNode = (node.type === 'rest') ? node : null;

    if (node.type === 'rest') renderRestCamp(node);
    else UI.startCombat(node);
  }

  /* ==================== Stage Clear / Rest / End ==================== */
  function renderLoot() {
    const l = state.lootData;
    const run = state.run;
    if (UI.syncRoute) UI.syncRoute({ key: 'stage:loot:' + (run ? run.floor : 1), view: 'stage', hash: '#climb-clear' }, true);
    const breakthroughBanner = l.brokeThrough
      ? '<p class="relic-hint-line" style="margin-bottom:14px;">境界突破！已晋升至 <strong>【' + Engine.escapeHtml(l.brokeThrough) + '】</strong>。</p>'
      : '';

    $('stage').innerHTML =
      '<div class="room-center"><section class="room-sheet">' +
        '<h2>第 ' + (run ? run.floor : 1) + ' 关通关！</h2>' +
        '<p class="room-lead">成功击败 <strong>' + Engine.escapeHtml(l.enemyName) + '</strong>：获得 <strong>+' + l.xpGain + ' 修为</strong>' + (l.healGain ? ('，自动回复 <strong>+' + l.healGain + ' 气血</strong>') : '') + '。</p>' +
        breakthroughBanner +
        '<div class="title-actions" style="margin-top:18px;">' +
          '<button type="button" class="primary-btn" id="continueNextStageBtn">继续下一关 →</button>' +
          '<button type="button" class="ghost-btn" id="lootOpenCodexBtn">查看错题与数据</button>' +
        '</div>' +
      '</section></div>';

    let proceeding = false;
    $('continueNextStageBtn').addEventListener('click', function () {
      if (proceeding) return;
      proceeding = true;
      $('continueNextStageBtn').disabled = true;
      Sound.SFX.click();
      renderMap();
    });
    $('lootOpenCodexBtn').addEventListener('click', function () {
      Sound.SFX.click();
      UI.openCodexDialog();
    });
  }

  function renderRestCamp(nodeArg) {
    state.view = 'rest';
    const run = state.run;
    const restNode = nodeArg || state.restNode || (run && run.activeNodeId ? Engine.getNodeById(run, run.activeNodeId) : null) || (run && run.currentNodeId ? Engine.getNodeById(run, run.currentNodeId) : null);
    state.restNode = restNode;
    UI.updateTopHud();
    if (UI.syncRoute) UI.syncRoute({ key: 'stage:rest', view: 'stage', hash: '#climb-rest' }, false);
    const alreadyDone = Boolean(restNode && restNode.resolved);
    const healAmt = Math.round(run.maxHp * 0.5);

    $('stage').innerHTML =
      '<div class="room-center"><section class="room-sheet">' +
        '<h2>第 4 关 · 灵泉休整</h2>' +
        (alreadyDone
          ? '<p class="room-lead">本关灵泉休整已完成（当前气血 ' + run.hp + '/' + run.maxHp + '），请直接前往终极关！</p>'
          : '<p class="room-lead">终极关近在咫尺！在此休整可立即恢复 <strong>' + healAmt + ' 点气血</strong>（当前 ' + run.hp + '/' + run.maxHp + '），并获得 <strong>+25 修为</strong>。</p>') +
        '<div class="title-actions" style="margin-top:18px;">' +
          '<button type="button" class="primary-btn" id="restHealBtn">' + (alreadyDone ? '返回路线图，前往终极关 →' : '休整回血，前往终极关 →') + '</button>' +
        '</div>' +
      '</section></div>';

    let claimed = alreadyDone;
    $('restHealBtn').addEventListener('click', function () {
      const btn = $('restHealBtn');
      if (btn) btn.disabled = true;
      if (claimed || (restNode && restNode.resolved)) {
        renderMap();
        return;
      }
      claimed = true;
      if (restNode) restNode.resolved = true;
      run.hp = Math.min(run.maxHp, run.hp + healAmt);
      const saveRes = restNode ? Engine.completeNode(run, restNode) : Engine.saveRun(run);
      if (saveRes && saveRes.ok) {
        UI.awardCultivation(25, false);
        Sound.SFX.heal();
        UI.showToast('休整完成：气血 +' + healAmt + '，修为 +25');
      } else {
        Sound.SFX.heal();
        UI.showToast('本地存储写入失败：本次气血已恢复，但未重复发放修为（旧存档已清理防回档）');
      }
      state.restNode = null;
      renderMap();
    });
  }

  function renderEndScreen(isVictory) {
    const r = state.run;
    if (UI.syncRoute) UI.syncRoute({ key: 'end', view: 'end', hash: '#climb-summary' }, true);
    const meta = Engine.loadMeta();
    const rInfo = Engine.getRealmInfo(meta.cultivationXp);
    const lBand = Engine.estimateBand(meta.listeningCorrect, meta.listeningTotal, meta.elo.listening);
    const rBand = Engine.estimateBand(meta.readingCorrect, meta.readingTotal, meta.elo.reading);
    const totalQ = (r.runStats.listeningTotal || 0) + (r.runStats.readingTotal || 0);
    const rightQ = (r.runStats.listeningCorrect || 0) + (r.runStats.readingCorrect || 0);

    $('stage').innerHTML =
      '<div class="room-center"><section class="room-sheet">' +
        '<h2>' + (isVictory ? '5 关通关 · 词境飞升！' : '本局止步第 ' + r.floor + ' 关') + '</h2>' +
        '<p class="room-lead">' + (isVictory ? '恭喜通关全部 5 关试炼，本局修为、做题记录与能力诊断已永久保存。' : '本局修为与答错题目已自动存入错题本，下次可继续针对性巩固。') + '</p>' +
        '<div class="realm-banner" style="margin-bottom:0;">' +
          '<div class="realm-banner-left"><div class="realm-banner-title"><span>当前修为：' + Engine.escapeHtml(rInfo.realm.name) + '</span><span class="muted-note">本局增长 +' + (r.runStats.xpGained || 0) + ' 修为</span></div>' +
          '<div class="realm-banner-bar"><div class="realm-banner-fill" style="width:' + rInfo.pct + '%"></div></div></div>' +
          '<div class="realm-banner-bonus">听/读能力分<br>' + meta.elo.listening + ' / ' + meta.elo.reading + '</div>' +
        '</div>' +
        '<div class="summary-stats">' +
          '<div><div class="sum-stat-label">本局正确 / 总题</div><div class="sum-stat-val">' + rightQ + ' / ' + totalQ + '</div></div>' +
          '<div><div class="sum-stat-label">最高连对</div><div class="sum-stat-val">' + (r.maxCombo || 0) + ' 题</div></div>' +
          '<div><div class="sum-stat-label">听力估分（≥5题）</div><div class="sum-stat-val">' + Engine.escapeHtml(lBand) + '</div></div>' +
          '<div><div class="sum-stat-label">阅读估分（≥5题）</div><div class="sum-stat-val">' + Engine.escapeHtml(rBand) + '</div></div>' +
        '</div>' +
        '<div class="title-actions">' +
          '<button type="button" class="primary-btn" id="playAgainBtn">再来一局 5 关闯关</button>' +
          '<button type="button" class="ghost-btn" id="endToHomeBtn">返回首页自由选题</button>' +
          '<button type="button" class="ghost-btn" id="openEndCodexBtn">查看错题与诊断报告</button>' +
        '</div>' +
      '</section></div>';

    $('playAgainBtn').addEventListener('click', function () { Sound.SFX.click(); state.run = Engine.createNewRun('balanced'); renderMap(); });
    $('endToHomeBtn').addEventListener('click', function () { Sound.SFX.click(); UI.renderTitle(); });
    $('openEndCodexBtn').addEventListener('click', function () { UI.openCodexDialog('analytics'); });
  }

  UI.getRoomSvgGlyph = getRoomSvgGlyph;
  UI.renderMap = renderMap;
  UI.enterNode = enterNode;
  UI.renderLoot = renderLoot;
  UI.renderRestCamp = renderRestCamp;
  UI.renderEndScreen = renderEndScreen;
})(window);
