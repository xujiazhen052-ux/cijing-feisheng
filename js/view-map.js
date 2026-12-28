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

  /* ==================== Ascension Path Map (十重仙途秘境) ==================== */
  function renderMap() {
    if (global.SpireVocabTrainer) global.SpireVocabTrainer.unmount();
    Sound.stopSpeech();
    UI.stopWaveAnim();
    UI.stopRoundTimer();
    Arena.detach();
    state.view = 'map';
    state.combat = null;
    const run = state.run;
    Engine.saveRun(run);
    UI.updateTopHud();

    const selectable = Engine.getSelectableNodeIds(run);
    const meta = Engine.loadMeta();
    const rInfo = Engine.getRealmInfo(meta.cultivationXp);
    const tribScale = Engine.getTribulationScale(meta);
    const cfg = API.loadConfig();

    const svgW = 640;
    const rowGap = 72;
    const padTop = 44;
    const svgH = padTop + (run.map.length - 1) * rowGap + 64;
    const coords = {};

    run.map.forEach(function (row, rIdx) {
      const y = svgH - 48 - rIdx * rowGap;
      row.forEach(function (node, cIdx) {
        const span = 440;
        const leftPad = 115;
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
    const floorNames = ['一重', '二重', '三重', '四重', '五重', '六重', '七重', '八重', '九重', '天台'];
    run.map.forEach(function (row, rIdx) {
      const y = svgH - 48 - rIdx * rowGap;
      floorLabelsSvg += '<text class="map-floor-num" x="18" y="' + (y + 5) + '">' + floorNames[rIdx] + '</text>';
      row.forEach(function (node) {
        const pt = coords[node.id];
        const info = Engine.ROOM_META[node.type];
        const isSel = selectable.includes(node.id);
        const isVis = run.visitedIds.includes(node.id);
        const isCur = run.currentNodeId === node.id;
        const r = node.type === 'boss' ? 27 : 21;
        const cls = 'map-node' + (isSel ? ' selectable' : '') + (isVis ? ' visited' : '') + (isCur ? ' current' : '');

        nodesSvg += '<g class="' + cls + '" data-node-id="' + node.id + '">' +
          (isSel ? '<circle class="map-node-ring" cx="' + pt.x + '" cy="' + pt.y + '" r="' + (r + 4) + '"/>' : '') +
          '<circle class="map-node-circle" cx="' + pt.x + '" cy="' + pt.y + '" r="' + r + '"/>' +
          UI.getRoomSvgGlyph(node.type, pt.x, pt.y) +
          '<text class="map-node-label" x="' + pt.x + '" y="' + (pt.y + r + 16) + '">' + Engine.escapeHtml(info.label) + '</text>' +
        '</g>';
      });
    });

    const relicsHtml = run.relics.map(function (rid) {
      const rel = Data.RELICS[rid];
      return rel ? '<div class="relic-item"><div class="relic-name">' + Engine.escapeHtml(rel.name) + '</div><div class="relic-desc">' + Engine.escapeHtml(rel.desc) + '</div></div>' : '';
    }).join('');

    const apiReady = cfg.protocol === 'antigravity' ? state.serverInfo.agyInstalled : API.isReady(cfg);
    const apiSummary = apiReady
      ? ('已接通 ' + (cfg.protocol === 'antigravity' ? 'Antigravity 本地桥接' : (cfg.protocol.toUpperCase() + ' · ' + cfg.model)) + '（Band ' + cfg.targetBand + '）')
      : '当前使用内置精编题库。接入灵枢 API 可无限推演真题秘境。';

    $('stage').innerHTML =
      '<div class="map-layout">' +
        '<section class="map-panel">' +
          '<div class="panel-head">' +
            '<h2>十重仙途秘境</h2>' +
            '<span class="panel-meta">点击泛光翠环秘境试炼 · 心魔录 ' + meta.nemesisPool.length + ' 项</span>' +
          '</div>' +
          '<div class="spire-map-wrap">' +
            '<svg class="spire-svg" viewBox="0 0 ' + svgW + ' ' + svgH + '" role="img" aria-label="十重仙途路线图">' +
              edgesSvg + floorLabelsSvg + nodesSvg +
            '</svg>' +
          '</div>' +
        '</section>' +
        '<aside class="map-sidebar">' +
          '<section class="side-section">' +
            '<h3>当前道行：' + Engine.escapeHtml(rInfo.realm.name) + '</h3>' +
            '<div class="muted-note">' + Engine.escapeHtml(rInfo.realm.quote) + '（累计 ' + rInfo.xp + ' 修为）</div>' +
            '<div class="realm-banner-bar"><div class="realm-banner-fill" style="width:' + rInfo.pct + '%"></div></div>' +
            '<div class="muted-note" style="margin-top:8px;">听力 Elo ' + meta.elo.listening + ' · 阅读 Elo ' + meta.elo.reading + ' · 天劫强度 ×' + tribScale.toFixed(2) + '</div>' +
          '</section>' +
          '<section class="side-section">' +
            '<h3>秘境神识侦察</h3>' +
            '<div class="room-preview-box" id="roomPreviewBox">' +
              '<div class="room-preview-title">悬停任意秘境节点查看机缘</div>' +
              '<div class="muted-note">胜出斗法可三选一参悟仙法卡牌并获大量修为，斩灭心魔劫必得灵宝。</div>' +
            '</div>' +
          '</section>' +
          '<section class="side-section ai-forge-box">' +
            '<h3>题库与灵枢 AI 推演</h3>' +
            '<label class="switch-row">' +
              '<input type="checkbox" id="mapPreferLatestToggle"' + (run.preferLatest !== false ? ' checked' : '') + '>' +
              '<span>优先刷剑19–21最新真题（含融合精讲解析）</span>' +
            '</label>' +
            '<div class="muted-note">' + Engine.escapeHtml(apiSummary) + '</div>' +
            '<label class="switch-row">' +
              '<input type="checkbox" id="mapAutoAiToggle"' + (cfg.autoAiRooms ? ' checked' : '') + '>' +
              '<span>步入斗法秘境自动调用 AI 实时生成新题</span>' +
            '</label>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
              '<button type="button" class="ghost-btn" id="mapOpenApiBtn">灵枢设置</button>' +
              '<button type="button" class="ghost-btn" id="mapOpenDeckBtn">本命牌库 (' + run.deck.length + ')</button>' +
            '</div>' +
          '</section>' +
          '<section class="side-section">' +
            '<h3>随身法宝（' + run.relics.length + '）</h3>' +
            '<div class="relic-list">' + relicsHtml + '</div>' +
          '</section>' +
        '</aside>' +
      '</div>';

    document.querySelectorAll('.map-node').forEach(function (g) {
      const nid = g.getAttribute('data-node-id');
      const nodeObj = Engine.getNodeById(run, nid);
      g.addEventListener('mouseenter', function () {
        if (!nodeObj) return;
        const info = Engine.ROOM_META[nodeObj.type];
        $('roomPreviewBox').innerHTML =
          '<div class="room-preview-title">第 ' + nodeObj.floor + ' 境 · ' + Engine.escapeHtml(info.label) + '</div>' +
          '<div class="muted-note">' + Engine.escapeHtml(info.desc) + '</div>';
      });
      if (g.classList.contains('selectable')) {
        g.addEventListener('click', function () { Sound.SFX.click(); enterNode(nid); });
      }
    });

    $('mapPreferLatestToggle').addEventListener('change', function (e) {
      run.preferLatest = e.target.checked;
      Engine.saveRun(run);
      UI.showToast(run.preferLatest ? '已开启：优先刷剑19–21最新真题与融合精讲' : '已切换：全题库随机混刷');
    });
    $('mapAutoAiToggle').addEventListener('change', function (e) {
      const next = API.saveConfig({ autoAiRooms: e.target.checked });
      if (next.autoAiRooms && !(next.protocol === 'antigravity' ? state.serverInfo.agyInstalled : API.isReady(next))) {
        UI.showToast('请先在灵枢 API 设置中完成配置');
        UI.openApiDialog();
      } else {
        UI.showToast(next.autoAiRooms ? '已开启 AI 实时秘境出题' : '已切回内置精编题库');
      }
    });
    $('mapOpenApiBtn').addEventListener('click', UI.openApiDialog);
    $('mapOpenDeckBtn').addEventListener('click', UI.openDeckDialog);
  }

  function enterNode(nodeId) {
    const run = state.run;
    const node = Engine.getNodeById(run, nodeId);
    if (!node) return;
    run.currentNodeId = node.id;
    run.floor = node.floor;
    if (!run.visitedIds.includes(node.id)) run.visitedIds.push(node.id);
    const meta = Engine.loadMeta();
    if (run.floor > meta.bestFloor) { meta.bestFloor = run.floor; Engine.saveMeta(meta); }
    Engine.saveRun(run);

    if (node.type === 'rest') { state.restMode = 'choose'; renderRestCamp(); }
    else if (node.type === 'shop') { state.shopPurgeOpen = false; renderShop(); }
    else if (node.type === 'event') renderMysteryEvent();
    else UI.startCombat(node);
  }

  /* ==================== Loot / Cave Rest / Spirit Market / Events / End ==================== */
  function renderLoot() {
    const l = state.lootData;
    const breakthroughBanner = l.brokeThrough
      ? '<p class="relic-hint-line" style="margin-bottom:14px;">恭喜道友破境！已晋升至 <strong>【' + Engine.escapeHtml(l.brokeThrough) + '】</strong>，气血上限与神识永久增强！</p>'
      : '';
    const relicNote = l.relicReward
      ? '<p class="relic-hint-line" style="margin-bottom:16px;">斩魔赐宝：获得法宝 <strong>' + Engine.escapeHtml(Data.RELICS[l.relicReward].name) + '</strong> · ' + Engine.escapeHtml(Data.RELICS[l.relicReward].desc) + '</p>'
      : '';
    const cardsHtml = l.draftCards.map(function (inst, idx) { return UI.renderCardHtml(inst, { attr: 'data-draft-card="' + idx + '"' }); }).join('');

    $('stage').innerHTML =
      '<div class="room-center"><section class="room-sheet">' +
        '<h2>斩灭 ' + Engine.escapeHtml(l.enemyName) + '</h2>' +
        '<p class="room-lead">斗法告捷：修为增长 <strong>+' + l.xpGain + '</strong>，收获 <strong>+' + l.goldGain + ' 灵石</strong>。从下方三门仙法中参悟 1 张收入牌库！</p>' +
        breakthroughBanner + relicNote +
        '<div class="draft-card-row">' + cardsHtml + '</div>' +
        '<div style="text-align:center;"><button type="button" class="ghost-btn" id="skipDraftBtn">舍弃参悟（改为炼化 +25 灵石与 +12 修为）</button></div>' +
      '</section></div>';

    document.querySelectorAll('[data-draft-card]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const inst = l.draftCards[Number(btn.getAttribute('data-draft-card'))];
        const def = Engine.getCardDef(inst);
        state.run.deck.push(inst);
        Sound.SFX.cardPlay(def.type);
        UI.showToast('参悟「' + def.name + '」入库！');
        Engine.saveRun(state.run);
        renderMap();
      });
    });
    $('skipDraftBtn').addEventListener('click', function () {
      state.run.gold += 25;
      UI.awardCultivation(12, false);
      Sound.SFX.coin();
      UI.showToast('炼化 +25 灵石与 +12 修为');
      Engine.saveRun(state.run);
      renderMap();
    });
  }

  function renderRestCamp() {
    state.view = 'rest';
    UI.updateTopHud();
    const run = state.run;
    const healAmt = Math.round(run.maxHp * 0.42);
    const upgradable = run.deck.filter(function (c) { return !c.upgraded; });

    if (state.restMode === 'upgrade') {
      const cardsHtml = upgradable.map(function (inst) { return UI.renderCardHtml(inst, { attr: 'data-upgrade-uid="' + inst.uid + '"' }); }).join('');
      $('stage').innerHTML =
        '<div class="room-center"><section class="room-sheet">' +
          '<h2>丹火淬炼：择 1 门仙法升阶（+）</h2>' +
          '<p class="room-lead">点选任意未强化仙法，以丹火淬炼至圆满「+」境，永久提升剑气、护盾或减耗效果。</p>' +
          '<div class="deck-grid" style="margin-bottom:20px;">' + cardsHtml + '</div>' +
          '<button type="button" class="ghost-btn" id="backRestBtn">返回灵泉洞府</button>' +
        '</section></div>';
      document.querySelectorAll('[data-upgrade-uid]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const target = run.deck.find(function (c) { return c.uid === btn.getAttribute('data-upgrade-uid'); });
          if (target) {
            target.upgraded = true;
            Sound.SFX.crit();
            UI.showToast('淬炼成功！「' + Engine.getCardDef(target).name + '」道韵大盛！');
            Engine.saveRun(run);
            renderMap();
          }
        });
      });
      $('backRestBtn').addEventListener('click', function () { state.restMode = 'choose'; renderRestCamp(); });
      return;
    }

    $('stage').innerHTML =
      '<div class="room-center"><section class="room-sheet">' +
        '<h2>灵泉洞府</h2>' +
        '<p class="room-lead">山间灵雾缭绕，渡劫天台近在咫尺。选择打坐吐纳恢复气血并增进修为，或以丹火淬炼仙法。</p>' +
        '<div class="choice-grid-2">' +
          '<button type="button" class="choice-tile" id="restHealBtn"><div><div class="choice-tile-title">打坐吐纳调息</div><div class="choice-tile-desc">恢复 ' + healAmt + ' 点气血，并静悟增进 +25 修为。</div></div><div class="choice-tile-cost">回血 +25 修为 →</div></button>' +
          '<button type="button" class="choice-tile" id="restUpgradeBtn"' + (upgradable.length ? '' : ' disabled') + '><div><div class="choice-tile-title">丹火淬炼仙法（+）</div><div class="choice-tile-desc">自选 1 门未强化仙法永久晋升为「+」高阶版（可淬炼 ' + upgradable.length + ' 门）。</div></div><div class="choice-tile-cost">强化牌库 →</div></button>' +
        '</div></section></div>';

    $('restHealBtn').addEventListener('click', function () {
      run.hp = Math.min(run.maxHp, run.hp + healAmt);
      UI.awardCultivation(25, false);
      Sound.SFX.heal();
      UI.showToast('吐纳调息：气血 +' + healAmt + '，修为 +25');
      renderMap();
    });
    if (upgradable.length) $('restUpgradeBtn').addEventListener('click', function () { Sound.SFX.click(); state.restMode = 'upgrade'; renderRestCamp(); });
  }

  function renderShop() {
    state.view = 'shop';
    UI.updateTopHud();
    const run = state.run;
    if (!state.shopData || state.shopData.nodeId !== run.currentNodeId) {
      const cards = Engine.draftRewardCards(3, true).map(function (inst) {
        const def = Engine.getCardDef(inst);
        return { inst: inst, price: def.rarity === 'legendary' ? 125 : (def.rarity === 'rare' ? 85 : 55), bought: false };
      });
      const relics = Engine.shuffle(Engine.getUnownedRelics(run)).slice(0, 2).map(function (id) { return { id: id, bought: false }; });
      const potions = Engine.shuffle(Object.keys(Data.POTIONS)).slice(0, 2).map(function (id) { return { id: id, bought: false }; });
      state.shopData = { nodeId: run.currentNodeId, cards: cards, relics: relics, potions: potions, purged: false };
    }
    const s = state.shopData;

    if (state.shopPurgeOpen) {
      const purgeCards = run.deck.map(function (inst) { return UI.renderCardHtml(inst, { attr: 'data-purge-uid="' + inst.uid + '"' }); }).join('');
      $('stage').innerHTML =
        '<div class="room-center"><section class="room-sheet">' +
          '<h2>散功精简：消耗 50 灵石化去 1 张冗牌</h2>' +
          '<p class="room-lead">化去低效入门牌，让高阶仙法剑诀更快上手成阵。</p>' +
          '<div class="deck-grid" style="margin-bottom:20px;">' + purgeCards + '</div>' +
          '<button type="button" class="ghost-btn" id="cancelPurgeBtn">返回灵宝坊市</button>' +
        '</section></div>';
      document.querySelectorAll('[data-purge-uid]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const idx = run.deck.findIndex(function (c) { return c.uid === btn.getAttribute('data-purge-uid'); });
          if (idx >= 0 && run.gold >= 50) {
            const removed = Engine.getCardDef(run.deck[idx]);
            run.deck.splice(idx, 1); run.gold -= 50; s.purged = true; state.shopPurgeOpen = false;
            Sound.SFX.shatter(1); UI.showToast('已化去「' + removed.name + '」，道心更纯粹！');
            Engine.saveRun(run); renderShop();
          }
        });
      });
      $('cancelPurgeBtn').addEventListener('click', function () { state.shopPurgeOpen = false; renderShop(); });
      return;
    }

    const cardRow = s.cards.map(function (entry, idx) { return UI.renderCardHtml(entry.inst, { disabled: entry.bought || run.gold < entry.price, price: entry.bought ? '已请回' : entry.price, attr: 'data-buy-card="' + idx + '"' }); }).join('');
    const relicRow = s.relics.map(function (entry, idx) {
      const r = Data.RELICS[entry.id];
      return '<button type="button" class="choice-tile" data-buy-relic="' + idx + '"' + (entry.bought || run.gold < r.cost ? ' disabled' : '') + '><div><div class="choice-tile-title">' + Engine.escapeHtml(r.name) + '</div><div class="choice-tile-desc">' + Engine.escapeHtml(r.desc) + '</div></div><div class="choice-tile-cost">' + (entry.bought ? '已请回' : (r.cost + ' 灵石')) + '</div></button>';
    }).join('');
    const potionRow = s.potions.map(function (entry, idx) {
      const p = Data.POTIONS[entry.id];
      return '<button type="button" class="choice-tile" data-buy-potion="' + idx + '"' + (entry.bought || run.gold < p.cost || run.potions.length >= 4 ? ' disabled' : '') + '><div><div class="choice-tile-title">' + Engine.escapeHtml(p.name) + '</div><div class="choice-tile-desc">' + Engine.escapeHtml(p.desc) + '</div></div><div class="choice-tile-cost">' + (entry.bought ? '已请回' : (p.cost + ' 灵石')) + '</div></button>';
    }).join('');

    $('stage').innerHTML =
      '<div class="room-center"><section class="room-sheet">' +
        '<h2>灵宝坊市</h2>' +
        '<p class="room-lead">随身灵石 <strong>' + run.gold + '</strong>。请回高阶仙法、本命法宝或仙丹灵药。</p>' +
        '<h3 style="margin:0 0 14px;">珍稀仙法玉牌</h3><div class="draft-card-row">' + cardRow + '</div>' +
        '<h3 style="margin:0 0 12px;">法宝与仙丹</h3><div class="choice-grid-2" style="margin-bottom:22px;">' + relicRow + potionRow + '</div>' +
        '<div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px;">' +
          '<button type="button" class="ghost-btn" id="openPurgeBtn"' + (s.purged || run.gold < 50 || run.deck.length <= 5 ? ' disabled' : '') + '>' + (s.purged ? '本境已化牌' : '散功化牌服务（50 灵石）') + '</button>' +
          '<button type="button" class="primary-btn" id="leaveShopBtn">离开坊市，继续仙途</button>' +
        '</div></section></div>';

    document.querySelectorAll('[data-buy-card]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const entry = s.cards[Number(btn.getAttribute('data-buy-card'))];
        if (entry.bought || run.gold < entry.price) return;
        run.gold -= entry.price; run.deck.push(entry.inst); entry.bought = true;
        Sound.SFX.coin(); UI.showToast('请回仙法：' + Engine.getCardDef(entry.inst).name); Engine.saveRun(run); renderShop();
      });
    });
    document.querySelectorAll('[data-buy-relic]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const entry = s.relics[Number(btn.getAttribute('data-buy-relic'))]; const r = Data.RELICS[entry.id];
        if (entry.bought || run.gold < r.cost) return;
        run.gold -= r.cost; Engine.addRelic(run, entry.id); entry.bought = true;
        Sound.SFX.shield(); UI.showToast('请回法宝：' + r.name); Engine.saveRun(run); renderShop();
      });
    });
    document.querySelectorAll('[data-buy-potion]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const entry = s.potions[Number(btn.getAttribute('data-buy-potion'))]; const p = Data.POTIONS[entry.id];
        if (entry.bought || run.gold < p.cost || run.potions.length >= 4) return;
        run.gold -= p.cost; Engine.addPotion(run, entry.id); entry.bought = true;
        Sound.SFX.click(); UI.showToast('购入仙丹：' + p.name); Engine.saveRun(run); renderShop();
      });
    });
    $('openPurgeBtn').addEventListener('click', function () { state.shopPurgeOpen = true; renderShop(); });
    $('leaveShopBtn').addEventListener('click', function () { Sound.SFX.click(); renderMap(); });
  }

  function renderMysteryEvent() {
    state.view = 'event';
    UI.updateTopHud();
    const ev = Engine.pickRandom(Data.MYSTERY_EVENTS);
    const btns = ev.choices.map(function (ch, idx) { return '<button type="button" class="choice-tile" data-event-choice="' + idx + '"><div class="choice-tile-title">' + Engine.escapeHtml(ch.label) + '</div><div class="choice-tile-desc">' + Engine.escapeHtml(ch.hint) + '</div></button>'; }).join('');
    $('stage').innerHTML = '<div class="room-center"><section class="room-sheet"><h2>' + Engine.escapeHtml(ev.title) + '</h2><p class="room-lead">' + Engine.escapeHtml(ev.body) + '</p><div class="event-choices">' + btns + '</div></section></div>';
    document.querySelectorAll('[data-event-choice]').forEach(function (btn) { btn.addEventListener('click', function () { applyEventEffect(ev.choices[Number(btn.getAttribute('data-event-choice'))].effect); }); });
  }

  function applyEventEffect(effect) {
    const run = state.run;
    if (effect === 'relic_for_hp') {
      run.hp = Math.max(1, run.hp - 8);
      const unowned = Engine.getUnownedRelics(run);
      if (unowned.length) { const rid = Engine.pickRandom(unowned); Engine.addRelic(run, rid); Sound.SFX.crit(); UI.showToast('获得法宝：' + Data.RELICS[rid].name + '，修为 +20'); }
      else { run.gold += 85; UI.showToast('法宝已满，化作 +85 灵石'); }
      UI.awardCultivation(20, false);
    } else if (effect === 'legendary_card') {
      run.hp = Math.max(1, run.hp - 6);
      const leg = Engine.pickRandom(['band_ascension', 'synonym_storm']);
      run.deck.push(Engine.makeCardInstance(leg, false));
      UI.awardCultivation(15, false); Sound.SFX.cardPlay('power'); UI.showToast('参悟天阶仙法：' + Data.CARDS[leg].name + '！');
    } else if (effect === 'heal_small') {
      run.hp = Math.min(run.maxHp, run.hp + 18); UI.awardCultivation(15, false); Sound.SFX.heal(); UI.showToast('恢复 18 气血，修为 +15');
    } else if (effect === 'buff_listening') {
      run.listeningBonus += 3; run.deck.push(Engine.makeCardInstance('echo_rewind', true)); UI.awardCultivation(20, false); Sound.SFX.crit(); UI.showToast('听力神识 +3，习得「回音慢诀+」，修为 +20');
    } else if (effect === 'gold_big') {
      run.gold += 75; Sound.SFX.coin(); UI.showToast('采得 +75 灵石');
    } else if (effect === 'heal_tiny') {
      run.hp = Math.min(run.maxHp, run.hp + 14); UI.awardCultivation(10, false); Sound.SFX.heal(); UI.showToast('恢复 14 气血，修为 +10');
    } else if (effect === 'buff_reading_cost') {
      if (run.gold >= 45) { run.gold -= 45; run.readingBonus += 3; run.deck.push(Engine.makeCardInstance('paraphrase_pierce', true)); UI.awardCultivation(25, false); Sound.SFX.crit(); UI.showToast('阅读神识 +3，习得「同义穿云+」，修为 +25'); }
      else { run.hp = Math.min(run.maxHp, run.hp + 10); UI.showToast('灵石不足，改为回复 +10 气血'); }
    } else if (effect === 'upgrade_two') {
      const ups = Engine.shuffle(run.deck.filter(function (c) { return !c.upgraded; })).slice(0, 2);
      ups.forEach(function (c) { c.upgraded = true; }); Sound.SFX.crit(); UI.showToast('青莲灵火已淬炼 ' + ups.length + ' 门仙法为 + 版！');
    }
    Engine.saveRun(run);
    renderMap();
  }

  function renderEndScreen(isVictory) {
    const r = state.run;
    const meta = Engine.loadMeta();
    const rInfo = Engine.getRealmInfo(meta.cultivationXp);
    const lBand = Engine.estimateBand(meta.listeningCorrect, meta.listeningTotal, meta.elo.listening);
    const rBand = Engine.estimateBand(meta.readingCorrect, meta.readingTotal, meta.elo.reading);
    $('stage').innerHTML =
      '<div class="room-center"><section class="room-sheet">' +
        '<h2>' + (isVictory ? '渡劫功成 · 词境飞升！' : '本次历练止步第 ' + r.floor + ' 境') + '</h2>' +
        '<p class="room-lead">' + (isVictory ? '你已成功渡过九霄听读雷劫，本局所获修为与 Elo 成长已永久记录！' : '历练虽止，但本局修为、逐题作答日志与心魔录均已留存，下次按间隔节奏再斩旧患！') + '</p>' +
        '<div class="realm-banner" style="margin-bottom:0;">' +
          '<div class="realm-banner-left"><div class="realm-banner-title"><span>当前境界：' + Engine.escapeHtml(rInfo.realm.name) + '</span><span class="muted-note">本局增长 +' + (r.runStats.xpGained || 0) + ' 修为</span></div>' +
          '<div class="realm-banner-bar"><div class="realm-banner-fill" style="width:' + rInfo.pct + '%"></div></div></div>' +
          '<div class="realm-banner-bonus">听/读 Elo<br>' + meta.elo.listening + ' / ' + meta.elo.reading + '</div>' +
        '</div>' +
        '<div class="summary-stats">' +
          '<div><div class="sum-stat-label">听力估分（≥5题生效）</div><div class="sum-stat-val">' + Engine.escapeHtml(lBand) + '</div></div>' +
          '<div><div class="sum-stat-label">阅读估分（≥5题生效）</div><div class="sum-stat-val">' + Engine.escapeHtml(rBand) + '</div></div>' +
          '<div><div class="sum-stat-label">本局正确 / 总题</div><div class="sum-stat-val">' + (r.runStats.listeningCorrect + r.runStats.readingCorrect) + ' / ' + (r.runStats.listeningTotal + r.runStats.readingTotal) + '</div></div>' +
          '<div><div class="sum-stat-label">总剑气 / 连击</div><div class="sum-stat-val">' + r.runStats.damageDealt + ' / ' + r.maxCombo + '</div></div>' +
        '</div>' +
        '<div class="title-actions"><button type="button" class="primary-btn" id="playAgainBtn">携当前修为再入仙途</button><button type="button" class="ghost-btn" id="openEndCodexBtn">检阅心魔录与 Elo 数据</button></div>' +
      '</section></div>';
    $('playAgainBtn').addEventListener('click', function () { Sound.SFX.click(); UI.renderTitle(); });
    $('openEndCodexBtn').addEventListener('click', function () { UI.openCodexDialog(); });
  }

  UI.renderMap = renderMap;
  UI.enterNode = enterNode;
  UI.renderLoot = renderLoot;
  UI.renderRestCamp = renderRestCamp;
  UI.renderShop = renderShop;
  UI.renderMysteryEvent = renderMysteryEvent;
  UI.renderEndScreen = renderEndScreen;
})(window);
