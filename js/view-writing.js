(function (global) {
  'use strict';

  const UI = global.SpireUI;
  const Sound = global.SpireSound;
  const Engine = global.SpireEngine;
  const Writing = global.SpireWriting;
  const Discipline = global.SpireDiscipline;
  if (!UI || !Writing) return;

  const $ = UI.$;
  const state = UI.state;

  let studioTab = 'studio'; // 'studio' | 'history'
  let writingTimerId = null;
  let draftSaveDebounce = null;
  let gradingInFlight = false;
  let gradingAbort = null;
  let liveElapsedSec = 0;
  let liveTimerLastMs = 0;
  let liveTimerDraftSig = '';
  let liveTimerFlushCounter = 0;
  let writingLifecycleBound = false;
  let activeMount = { container: null, fromDaily: false, dailyPlan: null, dailySeg: null };

  function formatMmSs(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  function getDraftSig(d) {
    if (!d) return '';
    return [d.date, d.promptId, d.phase, d.fromDaily ? '1' : '0'].join(':');
  }

  function cancelDraftSaveDebounce() {
    if (draftSaveDebounce) { clearTimeout(draftSaveDebounce); draftSaveDebounce = null; }
  }

  function flushLiveWritingTimer() {
    const d = Writing.getActiveDraft(activeMount.fromDaily);
    if (!d || getDraftSig(d) !== liveTimerDraftSig) return;
    if (liveElapsedSec > (d.elapsedSec || 0)) {
      const patch = { elapsedSec: liveElapsedSec };
      if (d.phase === 'rewrite') patch.rewriteElapsedSec = Math.max(liveElapsedSec, d.rewriteElapsedSec || 0);
      Writing.updateActiveDraft(patch, activeMount.fromDaily);
    }
    liveTimerFlushCounter = 0;
  }

  function bindWritingLifecycleOnce() {
    if (writingLifecycleBound) return;
    writingLifecycleBound = true;
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', function () {
        if (document.hidden && (state.view === 'writing' || state.view === 'daily')) {
          flushLiveWritingTimer();
        }
      });
    }
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('beforeunload', function () {
        if (state.view === 'writing' || state.view === 'daily') {
          flushLiveWritingTimer();
        }
      });
    }
  }

  function stopWritingTimers() {
    flushLiveWritingTimer();
    if (writingTimerId) { clearInterval(writingTimerId); writingTimerId = null; }
    cancelDraftSaveDebounce();
    if (gradingAbort) { try { gradingAbort.abort(); } catch (e) {} gradingAbort = null; }
    gradingInFlight = false;
    liveTimerDraftSig = '';
    liveTimerLastMs = 0;
    liveTimerFlushCounter = 0;
  }

  function renderWritingMidnightBanner(oldDate) {
    if ($('writingMidnightBanner')) return;
    const host = activeMount.container || $('stage');
    if (!host) return;
    const banner = document.createElement('div');
    banner.id = 'writingMidnightBanner';
    banner.className = 'midnight-banner';
    banner.innerHTML =
      '<span>🌙 已跨过午夜 00:00！当前草稿属于 ' + Engine.escapeHtml(oldDate) + '，为防跨日串稿已暂停计时。点右侧即可安全转存旧稿并开启今日新草稿。</span>' +
      '<button type="button" class="primary-btn vocab-mini-btn" id="writingRolloverDayBtn">保存旧稿并开启今日草稿</button>';
    host.insertBefore(banner, host.firstChild);
    if ($('writingRolloverDayBtn')) {
      $('writingRolloverDayBtn').addEventListener('click', function () {
        cancelDraftSaveDebounce();
        const ta1 = $('writingV1Textarea');
        const ta2 = $('writingV2Textarea');
        if (ta1 && ta1.value.trim()) Writing.updateActiveDraft({ v1Text: ta1.value }, activeMount.fromDaily);
        if (ta2 && ta2.value.trim()) Writing.updateActiveDraft({ v2Text: ta2.value }, activeMount.fromDaily);
        Writing.getOrCreateDraft({ fromDaily: activeMount.fromDaily });
        renderStudio();
        startWritingClock();
      });
    }
  }

  function tickWritingClockOnce(nowMsOverride) {
    if (state.view !== 'writing' && state.view !== 'daily') { stopWritingTimers(); return { ticked: false }; }
    const d = Writing.getActiveDraft(activeMount.fromDaily);
    if (!d || (d.phase !== 'draft' && d.phase !== 'rewrite') || d.timeLocked) {
      return { ticked: false, locked: Boolean(d && d.timeLocked) };
    }
    const now = Number(nowMsOverride) > 0 ? Number(nowMsOverride) : Date.now();
    // Cross-midnight isolation while page stays open: stop ticking & prompt instead of silently writing yesterday's draft as today's!
    const liveDate = Writing.formatDateKey(new Date(now));
    if (d.date && liveDate !== d.date) {
      stopWritingTimers();
      renderWritingMidnightBanner(d.date);
      return { ticked: false, midnightCrossed: true };
    }
    if (!nowMsOverride && (document.hidden || document.querySelector('dialog[open]'))) {
      liveTimerLastMs = now;
      return { ticked: false };
    }

    const sig = getDraftSig(d);
    if (sig !== liveTimerDraftSig) {
      liveTimerDraftSig = sig;
      liveElapsedSec = d.elapsedSec || 0;
      liveTimerLastMs = now - 1000;
      liveTimerFlushCounter = 0;
    }

    const deltaSec = Math.max(1, Math.min(3600, Math.round((now - (liveTimerLastMs || (now - 1000))) / 1000)));
    liveTimerLastMs = now;
    const limit = d.timeLimitSec || 2400;
    liveElapsedSec = Math.min(limit, Math.max(liveElapsedSec, d.elapsedSec || 0) + deltaSec);
    liveTimerFlushCounter += deltaSec;

    const rem = Math.max(0, limit - liveElapsedSec);
    const clkEl = $('writingClockVal');
    if (clkEl) {
      clkEl.textContent = formatMmSs(rem);
      const badge = typeof clkEl.closest === 'function' ? clkEl.closest('.exam-clock-badge') : null;
      if (badge && badge.classList) badge.classList.toggle('urgent', rem <= 180);
    }
    if (rem <= 0) {
      // Hard time-up lock: immediately flush timeLocked, freeze editing, preserve text & prompt for submission!
      cancelDraftSaveDebounce();
      const ta1 = $('writingV1Textarea');
      const ta2 = $('writingV2Textarea');
      const patch = { elapsedSec: limit, timeLocked: true };
      if (d.phase === 'draft' && ta1) { patch.v1Text = ta1.value; ta1.readOnly = true; }
      if (d.phase === 'rewrite') {
        patch.rewriteElapsedSec = limit;
        patch.rewriteTimeLocked = true;
        if (ta2) { patch.v2Text = ta2.value; ta2.readOnly = true; }
      }
      Writing.updateActiveDraft(patch, activeMount.fromDaily);
      liveTimerFlushCounter = 0;
      Sound.SFX.alert();
      UI.showToast('限时已到，答卷已锁定！可继续审阅题干与正文并点击提交批改。');
      renderStudio();
      return { ticked: true, locked: true, elapsedSec: limit, remainingSec: 0 };
    }
    if (liveTimerFlushCounter >= 5) {
      const flushPatch = { elapsedSec: liveElapsedSec };
      if (d.phase === 'rewrite') flushPatch.rewriteElapsedSec = Math.max(liveElapsedSec, d.rewriteElapsedSec || 0);
      Writing.updateActiveDraft(flushPatch, activeMount.fromDaily);
      liveTimerFlushCounter = 0;
    }
    return { ticked: true, locked: false, elapsedSec: liveElapsedSec, remainingSec: rem };
  }

  function startWritingClock() {
    bindWritingLifecycleOnce();
    if (writingTimerId) { clearInterval(writingTimerId); writingTimerId = null; }
    const d = Writing.getActiveDraft(activeMount.fromDaily);
    liveTimerDraftSig = getDraftSig(d);
    liveElapsedSec = d ? (d.elapsedSec || 0) : 0;
    liveTimerLastMs = Date.now();
    liveTimerFlushCounter = 0;
    writingTimerId = setInterval(function () { tickWritingClockOnce(); }, 1000);
  }

  /* ==================== Native High-DPI Canvas Writing Band Curve ==================== */
  function drawWritingCurve(canvas, points) {
    if (!canvas) return;
    const W = 680;
    const H = 220;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = '100%';
    canvas.style.height = 'auto';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const pad = { top: 22, right: 24, bottom: 34, left: 46 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;
    const yOf = function (band) {
      const clamped = Math.max(4.0, Math.min(8.5, Number(band) || 5.0));
      return pad.top + (1 - (clamped - 4.0) / 4.5) * plotH;
    };

    // Grid lines (4.5, 5.5, 6.5 Target, 7.5, 8.5)
    [4.5, 5.5, 6.5, 7.5, 8.5].forEach(function (b) {
      const y = yOf(b);
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + plotW, y);
      ctx.strokeStyle = b === 6.5 ? 'rgba(20, 143, 119, 0.55)' : 'rgba(20, 82, 74, 0.12)';
      ctx.lineWidth = b === 6.5 ? 1.4 : 1;
      ctx.setLineDash(b === 6.5 ? [5, 4] : []);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '600 10.5px "Segoe UI", sans-serif';
      ctx.fillStyle = b === 6.5 ? '#0f7662' : '#536f69';
      ctx.textAlign = 'right';
      ctx.fillText(b === 6.5 ? '6.5 目标' : b.toFixed(1), pad.left - 7, y + 4);
    });

    if (!points || !points.length) {
      ctx.textAlign = 'center';
      ctx.font = '600 12.5px "Microsoft YaHei UI", sans-serif';
      ctx.fillStyle = '#6c8781';
      ctx.fillText('完成首篇「初稿 + 强制重写」后，此处自动绘出你的写作 Band 飞升曲线', pad.left + plotW / 2, pad.top + plotH / 2);
      return;
    }

    const xOf = function (idx) {
      if (points.length === 1) return pad.left + plotW / 2;
      return pad.left + (idx / (points.length - 1)) * plotW;
    };

    // Area fill under curve
    ctx.beginPath();
    points.forEach(function (pt, i) {
      const x = xOf(i), y = yOf(pt.band);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.lineTo(xOf(points.length - 1), pad.top + plotH);
    ctx.lineTo(xOf(0), pad.top + plotH);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + plotH);
    grad.addColorStop(0, 'rgba(20, 143, 119, 0.22)');
    grad.addColorStop(1, 'rgba(20, 143, 119, 0.01)');
    ctx.fillStyle = grad;
    ctx.fill();

    // Line stroke
    ctx.beginPath();
    points.forEach(function (pt, i) {
      const x = xOf(i), y = yOf(pt.band);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = '#148f77';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Vertices: v1 in sky blue, v2 rewrite in deep jade
    points.forEach(function (pt, i) {
      const x = xOf(i), y = yOf(pt.band);
      ctx.beginPath();
      ctx.arc(x, y, pt.version >= 2 ? 5.2 : 4.2, 0, Math.PI * 2);
      ctx.fillStyle = pt.version >= 2 ? '#148f77' : '#2383b8';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = '700 10px "Segoe UI", sans-serif';
      ctx.fillStyle = '#17302c';
      ctx.fillText(pt.band.toFixed(1), x, y - 9);

      if (points.length <= 12 || i === 0 || i === points.length - 1 || i % 2 === 0) {
        ctx.font = '600 9.5px "Segoe UI", sans-serif';
        ctx.fillStyle = '#536f69';
        ctx.fillText((pt.date ? pt.date.slice(5) : '') + ' v' + pt.version, x, pad.top + plotH + 17);
      }
    });
  }

  /* ==================== Public Entry Points ==================== */
  function openWritingStudio(replaceHistory, opts) {
    const o = opts || {};
    if (UI.isErrorTagGateBlocked && UI.isErrorTagGateBlocked('writing')) {
      if (state.view !== 'title' && !(UI.hasActiveUntaggedFeedback && UI.hasActiveUntaggedFeedback())) UI.renderTitle(true);
      return;
    }
    if (UI.leaveFocusChrome) UI.leaveFocusChrome();
    if (UI.cancelPendingAi) UI.cancelPendingAi();
    if (global.SpireVocabTrainer) global.SpireVocabTrainer.unmount();
    if (global.SpireExamView && global.SpireExamView.stopExamTimer) global.SpireExamView.stopExamTimer();
    Sound.stopSpeech(); UI.stopWaveAnim(); UI.stopRoundTimer();
    if (global.SpireArena) global.SpireArena.detach();
    stopWritingTimers();

    state.view = 'writing';
    state.combat = null;
    studioTab = o.tab === 'history' ? 'history' : 'studio';
    UI.updateTopHud();
    if (UI.syncRoute) UI.syncRoute({ key: 'writing', view: 'writing', hash: '#writing' }, Boolean(replaceHistory));

    Writing.getOrCreateDraft({ taskType: o.taskType, promptId: o.promptId, fromDaily: false, forceNew: Boolean(o.forceNew) });
    activeMount = { container: $('stage'), fromDaily: false, dailyPlan: null, dailySeg: null };
    renderStudio();
    startWritingClock();
  }

  // Embedded directly inside Daily Focus Mode Segment 4 (zero extra navigation!)
  function mountDailyWriting(containerEl, plan, seg) {
    stopWritingTimers();
    studioTab = 'studio';
    const wantType = (seg && seg.promptId && seg.promptId.indexOf('t1_') === 0) ? 'task1' : 'task2';
    Writing.getOrCreateDraft({
      date: plan ? plan.date : undefined,
      taskType: wantType,
      promptId: seg && seg.promptId ? seg.promptId : undefined,
      fromDaily: true
    });
    activeMount = { container: containerEl, fromDaily: true, dailyPlan: plan, dailySeg: seg };
    renderStudio();
    startWritingClock();
  }

  /* ==================== Render Templates ==================== */
  function buildDataTableHtml(table) {
    if (!table || !Array.isArray(table.headers) || !Array.isArray(table.rows)) return '';
    return '<div class="writing-table-wrap"><table class="codex-table writing-data-table"><thead><tr>' +
      table.headers.map(function (h) { return '<th>' + Engine.escapeHtml(h) + '</th>'; }).join('') +
      '</tr></thead><tbody>' +
      table.rows.map(function (row) {
        return '<tr>' + row.map(function (cell, idx) {
          return idx === 0 ? ('<td><strong>' + Engine.escapeHtml(cell) + '</strong></td>') : ('<td>' + Engine.escapeHtml(cell) + '</td>');
        }).join('') + '</tr>';
      }).join('') +
      '</tbody></table></div>';
  }

  function buildScorecardHtml(fb, taskType, labelPrefix) {
    if (!fb) return '';
    const trName = taskType === 'task1' ? '任务完成 (TA)' : '任务回应 (TR)';
    const isAi = fb.source === 'ai';
    const srcNote = isAi ? 'AI 考官官方四项精批' : '离线估算（封顶 6.0，不计入正式写作水平；配置右上角 AI 获取官方精批）';
    const bandLabel = isAi ? ('预估总分 Band <strong>' + fb.overallBand.toFixed(1) + '</strong>') : ('离线估算 Band <strong>' + fb.overallBand.toFixed(1) + '</strong>（封顶 6.0）');
    const editsHtml = (fb.sentenceEdits && fb.sentenceEdits.length)
      ? '<div class="writing-edits-list">' + fb.sentenceEdits.map(function (ed, idx) {
          return '<div class="writing-edit-item">' +
            '<div class="writing-edit-head"><strong>第 ' + (idx + 1) + ' 处修订</strong><span class="writing-cat-tag">' + Engine.escapeHtml(ed.category) + '</span></div>' +
            '<div class="writing-edit-orig"><span>原句：</span>' + Engine.escapeHtml(ed.original) + '</div>' +
            '<div class="writing-edit-rev"><span>建议：</span>' + Engine.escapeHtml(ed.revised) + '</div>' +
            '<div class="writing-edit-reason">修改理由：' + Engine.escapeHtml(ed.reason) + '</div>' +
          '</div>';
        }).join('') + '</div>'
      : '';

    return '<div class="writing-feedback-block">' +
      '<div class="writing-fb-top">' +
        '<div><strong>' + Engine.escapeHtml(labelPrefix || '官方四项评估结果') + '</strong><span class="muted-note" style="margin-left:8px;">' + Engine.escapeHtml(srcNote) + '</span></div>' +
        '<div class="writing-overall-pill">' + bandLabel + '</div>' +
      '</div>' +
      '<div class="writing-4grid">' +
        '<div class="writing-crit-box"><span>' + trName + '</span><strong>' + fb.scores.TR.toFixed(1) + '</strong></div>' +
        '<div class="writing-crit-box"><span>连贯衔接 (CC)</span><strong>' + fb.scores.CC.toFixed(1) + '</strong></div>' +
        '<div class="writing-crit-box"><span>词汇资源 (LR)</span><strong>' + fb.scores.LR.toFixed(1) + '</strong></div>' +
        '<div class="writing-crit-box"><span>语法多样性与准确性 (GRA)</span><strong>' + fb.scores.GRA.toFixed(1) + '</strong></div>' +
      '</div>' +
      '<div class="daily-encourage-note" style="margin-top:10px;">' + Engine.escapeHtml(fb.summary) + '</div>' +
      (fb.problemParagraphTip ? '<div class="writing-tip-banner"><strong>重修核心指引：</strong>' + Engine.escapeHtml(fb.problemParagraphTip) + '</div>' : '') +
      (editsHtml ? ('<h3 style="margin:14px 0 8px;">逐句改错与修改理由</h3>' + editsHtml) : '') +
    '</div>';
  }

  function buildStudioBodyHtml(draft, promptObj) {
    const remSec = Math.max(0, (draft.timeLimitSec || promptObj.timeLimitSec) - (draft.elapsedSec || 0));
    const isLocked = Boolean(draft.timeLocked || remSec <= 0);
    const isTask1 = draft.taskType === 'task1';
    const minDraftWords = isTask1 ? Writing.MIN_DRAFT_WORDS.task1 : Writing.MIN_DRAFT_WORDS.task2;
    const targetWords = promptObj.minWords || (isTask1 ? 150 : 250);
    const v1Words = Writing.countWords(draft.v1Text);
    const v2Words = Writing.countWords(draft.v2Text);

    const phaseSteps = [
      { id: 'draft', label: '1. 限时初稿' },
      { id: 'feedback', label: '2. 四项批改与逐句改错' },
      { id: 'rewrite', label: '3. 强制重写升级' },
      { id: 'done', label: '4. 炼丹成卷' }
    ];
    const pIdx = phaseSteps.findIndex(function (s) { return s.id === draft.phase; });
    const stepperHtml = '<div class="writing-stepper">' + phaseSteps.map(function (s, i) {
      const cls = 'writing-step-node' + (i < pIdx ? ' done' : (i === pIdx ? ' active' : ''));
      return '<span class="' + cls + '">' + Engine.escapeHtml(s.label) + '</span>';
    }).join('') + '</div>';

    // Standalone Task 1 / Task 2 selector only before grading starts
    let selectorHtml = '';
    if (!activeMount.fromDaily && draft.phase === 'draft') {
      const pool = Writing.getPromptsByType(draft.taskType);
      const opts = pool.map(function (p) {
        return '<option value="' + Engine.escapeHtml(p.id) + '"' + (p.id === promptObj.id ? ' selected' : '') + '>' + Engine.escapeHtml(p.topic + ' · ' + p.title.replace(/^IELTS Writing Task [12] · /, '')) + '</option>';
      }).join('');
      selectorHtml =
        '<div class="writing-toolbar-row">' +
          '<div class="segmented">' +
            '<button type="button" class="seg-tab' + (isTask1 ? ' active' : '') + '" data-wr-type="task1">Task 1 小作文（20 分钟）</button>' +
            '<button type="button" class="seg-tab' + (!isTask1 ? ' active' : '') + '" data-wr-type="task2">Task 2 大作文（40 分钟）</button>' +
          '</div>' +
          '<select id="writingPromptSelect" class="text-input writing-prompt-select" aria-label="选择写作题目">' + opts + '</select>' +
        '</div>';
    }

    const headerBarHtml =
      '<div class="encounter-head">' +
        '<h2>' + Engine.escapeHtml(promptObj.title) + '</h2>' +
        '<div class="encounter-meta-right">' +
          '<span class="exam-clock-badge' + (remSec <= 180 ? ' urgent' : '') + '">限时剩余 <strong id="writingClockVal">' + formatMmSs(remSec) + '</strong></span>' +
          '<span class="muted-note" id="writingAutosaveState">草稿自动保存</span>' +
        '</div>' +
      '</div>';

    const promptCardHtml =
      '<div class="output-prompt-box">' + Engine.escapeHtml(promptObj.prompt).replace(/\n/g, '<br>') + '</div>' +
      buildDataTableHtml(promptObj.dataTable) +
      '<div class="output-tip-line">6.5 分冲刺心法：' + Engine.escapeHtml(promptObj.targetBandTip) + '</div>';

    if (draft.phase === 'draft') {
      const apiReady = UI.isAiReady && UI.isAiReady();
      const lockedBanner = isLocked
        ? '<div class="writing-locked-banner">⏱ 限时已到，答卷已锁定（可继续对照题目审阅正文并提交批改，不可继续编辑）。</div>'
        : '';
      return stepperHtml + selectorHtml +
        '<section class="encounter-desk">' +
          headerBarHtml + promptCardHtml + lockedBanner +
          '<div class="field-group" style="margin-top:14px;">' +
            '<div class="output-textarea-head">' +
              '<label class="field-label" for="writingV1Textarea">限时初稿（v1 · 自动保存，关闭重开不丢进度）</label>' +
              '<span class="muted-note" id="writingV1Count">当前词数：<strong>' + v1Words + '</strong> / 建议目标 ' + targetWords + ' 词（至少 ' + minDraftWords + ' 词提交批改）</span>' +
            '</div>' +
            '<textarea id="writingV1Textarea" class="text-input output-textarea" rows="11"' + (isLocked ? ' readonly' : '') + ' placeholder="' + (isTask1 ? '建议四段：1. 改写题干 2. 核心趋势 Overview 3. 分组细节对比段A 4. 分组细节对比段B…' : '建议四段：1. 引言亮明立场 2. 主体段一（主题句+因果+例子） 3. 主体段二（让步/反面论证） 4. 结论重申…') + '">' + Engine.escapeHtml(draft.v1Text) + '</textarea>' +
          '</div>' +
          '<div class="output-actions-row" style="gap:10px;flex-wrap:wrap;align-items:center;">' +
            (!apiReady ? '<button type="button" class="ghost-btn" id="writingConfigAiBtn">配置 AI 考官批改接口</button>' : '') +
            '<button type="button" class="primary-btn" id="submitV1Btn"' + (gradingInFlight ? ' disabled' : '') + '>' + (gradingInFlight ? '正在按官方四项标准精批…' : (apiReady ? '提交初稿 · AI 官方四项打分与逐句改错' : '提交初稿 · 离线四项估算与逐句初诊')) + '</button>' +
          '</div>' +
        '</section>';
    }

    if (draft.phase === 'feedback' && draft.v1Feedback) {
      const limFb = draft.timeLimitSec || promptObj.timeLimitSec || 2400;
      const rewRem = Math.max(0, limFb - (draft.rewriteElapsedSec || 0));
      const rewBtnText = draft.rewriteStarted
        ? (draft.rewriteTimeLocked || rewRem <= 0 ? '返回已锁卷重修稿并提交 →' : ('继续强制重写（剩余 ' + formatMmSs(rewRem) + '） →'))
        : '对照逐句批改，开始强制重写 →';
      return stepperHtml +
        '<section class="encounter-desk">' +
          headerBarHtml +
          buildScorecardHtml(draft.v1Feedback, draft.taskType, '初稿（v1）官方四项精批') +
          '<div class="writing-mandatory-banner">' +
            '<strong>强制重写关卡：</strong>看完逐句改错后，必须重写同一篇（或集中重写问题段落），让修改真正进入肌肉记忆，方算完成今日写作任务！' +
          '</div>' +
          '<div class="output-actions-row">' +
            '<button type="button" class="primary-btn" id="enterRewriteBtn">' + Engine.escapeHtml(rewBtnText) + '</button>' +
          '</div>' +
        '</section>';
    }

    if (draft.phase === 'rewrite' && draft.v1Feedback) {
      const revStats = Writing.computeRevisionStats(draft.v1Text, draft.v2Text);
      const minRew = isTask1 ? 75 : 95;
      const editCardsHtml = (draft.v1Feedback.sentenceEdits || []).map(function (ed, idx) {
        return '<div class="writing-edit-item compact">' +
          '<div class="writing-edit-head"><strong>#' + (idx + 1) + '</strong><span class="writing-cat-tag">' + Engine.escapeHtml(ed.category) + '</span></div>' +
          '<div class="writing-edit-orig">' + Engine.escapeHtml(ed.original) + '</div>' +
          '<div class="writing-edit-rev">→ ' + Engine.escapeHtml(ed.revised) + '</div>' +
          '<div class="writing-edit-reason">' + Engine.escapeHtml(ed.reason) + '</div>' +
        '</div>';
      }).join('');

      const lockedBannerV2 = isLocked
        ? '<div class="writing-locked-banner">⏱ 限时已到，重修稿已锁定（可继续对照批改审阅并提交复评，不可继续编辑）。</div>'
        : '';
      let hasOtherDailySegs = false;
      if (activeMount.fromDaily && Discipline && Discipline.loadState) {
        const dstRw = Discipline.loadState();
        const dPlanRw = dstRw && dstRw.todayPlan && dstRw.todayPlan.date === draft.date ? dstRw.todayPlan : null;
        if (dPlanRw && dPlanRw.segments) {
          hasOtherDailySegs = dPlanRw.segments.some(function (s) { return s.id !== 'output' && !s.completed; });
        }
      }
      const submitV2Label = gradingInFlight
        ? '正在复评重修稿…'
        : (activeMount.fromDaily
            ? (hasOtherDailySegs ? '提交重修稿 · 完成写作并继续下一项 ✓' : '提交重修稿 · 完成今日写作并打卡 ✓')
            : '提交重修稿 · 复评并记入成长曲线 ✓');
      return stepperHtml +
        '<section class="encounter-desk">' +
          headerBarHtml + lockedBannerV2 +
          '<div class="writing-rewrite-grid">' +
            '<aside class="writing-ref-pane">' +
              '<h3>初稿批改对照（v1 · ' + (draft.v1Feedback.source === 'ai' ? '' : '离线估算 ') + 'Band ' + draft.v1Feedback.overallBand.toFixed(1) + '）</h3>' +
              '<p class="muted-note" style="margin:0 0 10px;">' + Engine.escapeHtml(draft.v1Feedback.problemParagraphTip) + '</p>' +
              editCardsHtml +
            '</aside>' +
            '<div class="writing-editor-pane">' +
              '<div class="output-textarea-head">' +
                '<label class="field-label" for="writingV2Textarea">强制重修稿（v2 · 必须真正修改左侧标出的原错误句）</label>' +
                '<span class="muted-note" id="writingV2Stats">词数 <strong>' + v2Words + '</strong>（≥' + minRew + '）· 已实质改动 <strong>' + revStats.changedWords + '</strong> 词</span>' +
              '</div>' +
              '<textarea id="writingV2Textarea" class="text-input output-textarea" rows="13"' + (isLocked ? ' readonly' : '') + ' placeholder="已为你载入初稿便于直接修改，请对照左侧逐句批改认真重写标出的问题句与问题段落…">' + Engine.escapeHtml(draft.v2Text) + '</textarea>' +
              '<div class="output-actions-row" style="gap:10px;flex-wrap:wrap;">' +
                '<button type="button" class="ghost-btn" id="backToFeedbackBtn">← 回看完整批改</button>' +
                '<button type="button" class="primary-btn" id="submitV2Btn"' + (gradingInFlight ? ' disabled' : '') + '>' + Engine.escapeHtml(submitV2Label) + '</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</section>';
    }

    // phase === 'done'
    const v1B = draft.v1Feedback ? draft.v1Feedback.overallBand : 5.5;
    const v2B = draft.v2Feedback ? draft.v2Feedback.overallBand : v1B;
    const diff = Number((v2B - v1B).toFixed(1));
    const diffText = diff > 0 ? ('+' + diff.toFixed(1) + ' Band 突破！') : (diff === 0 ? '稳步夯实基本功' : '已沉淀错句经验');
    let dailyAlreadySettled = Boolean(draft.dailySettled);
    let hasRemainingDailySegs = false;
    if (activeMount.fromDaily && Discipline && Discipline.loadState) {
      const dst = Discipline.loadState();
      const dPlan = dst && dst.todayPlan && dst.todayPlan.date === draft.date ? dst.todayPlan : null;
      const outSeg = dPlan && dPlan.segments.find(function (s) { return s.id === 'output'; });
      if (outSeg && (outSeg.writingDone || outSeg.completed)) dailyAlreadySettled = true;
      if (dPlan && !dPlan.completed && dPlan.segments.some(function (s) { return !s.completed; })) {
        hasRemainingDailySegs = true;
      }
    }
    const pendingSettleBanner = (activeMount.fromDaily && !dailyAlreadySettled)
      ? '<div class="plan-scale-warn" style="margin-top:12px;">⚠ 本篇重修稿已安全归档，但今日写作打卡尚未完成结算（若前置复习/听力/阅读段落未完成，补完后点击下方「重新结算今日写作打卡」即可完成打卡，绝不丢稿）。</div>'
      : '';
    return stepperHtml +
      '<section class="encounter-desk">' +
        '<div class="encounter-head"><h2>文试重修成卷 · ' + Engine.escapeHtml(promptObj.topic) + '</h2><span class="writing-overall-pill">v1 ' + v1B.toFixed(1) + ' → v2 <strong>' + v2B.toFixed(1) + '</strong>（' + diffText + '）</span></div>' +
        buildScorecardHtml(draft.v2Feedback, draft.taskType, '重修稿（v2）复评结果') +
        pendingSettleBanner +
        '<div class="output-actions-row" style="gap:10px;flex-wrap:wrap;">' +
          (!activeMount.fromDaily ? '<button type="button" class="ghost-btn" id="writingViewHistoryBtn">查看历次版本与分数曲线</button>' : '') +
          (activeMount.fromDaily && !dailyAlreadySettled ? '<button type="button" class="primary-btn" id="writingRetrySettleBtn">重新结算今日写作打卡 ✓</button>' : '') +
          (activeMount.fromDaily && dailyAlreadySettled && hasRemainingDailySegs ? '<button type="button" class="primary-btn" id="writingContinueDailyBtn">继续下一项今日修行 →</button>' : '') +
          (!activeMount.fromDaily ? '<button type="button" class="primary-btn" id="writingStartNewBtn">开启下一篇限时写作 →</button>' : '<button type="button" class="' + (dailyAlreadySettled && !hasRemainingDailySegs ? 'primary-btn' : 'ghost-btn') + '" id="writingToDailyReportBtn">' + (hasRemainingDailySegs ? '查看今日修行进度' : '查看今日修行战报 →') + '</button>') +
        '</div>' +
      '</section>';
  }

  function buildHistoryHtml() {
    const summary = Writing.getSummary();
    const listHtml = summary.essays.length
      ? summary.essays.map(function (es) {
          const v1 = es.versions[0];
          const v2 = es.versions[es.versions.length - 1];
          const deltaStr = es.improvedDelta > 0 ? ('+' + es.improvedDelta.toFixed(1)) : es.improvedDelta.toFixed(1);
          const offTag = es.latestSource === 'ai' ? '' : ' · 离线估算';
          return '<details class="writing-history-item">' +
            '<summary class="writing-history-sum">' +
              '<div><strong>' + Engine.escapeHtml(es.promptTitle) + '</strong><span class="muted-note" style="margin-left:8px;">' + Engine.escapeHtml(es.date) + ' · ' + (es.taskType === 'task1' ? 'Task 1' : 'Task 2') + offTag + '</span></div>' +
              '<span class="writing-hist-band">v1 <strong>' + v1.band.toFixed(1) + '</strong> → v2 <strong>' + v2.band.toFixed(1) + '</strong>（' + deltaStr + '）</span>' +
            '</summary>' +
            '<div class="writing-compare-grid">' +
              '<div class="writing-ver-box"><h4>初稿 v1（' + v1.wordCount + ' 词 · Band ' + v1.band.toFixed(1) + '）</h4><p>' + Engine.escapeHtml(v1.text).replace(/\n/g, '<br>') + '</p></div>' +
              '<div class="writing-ver-box"><h4>重修稿 v2（' + v2.wordCount + ' 词 · Band ' + v2.band.toFixed(1) + '）</h4><p>' + Engine.escapeHtml(v2.text).replace(/\n/g, '<br>') + '</p></div>' +
            '</div>' +
          '</details>';
        }).join('')
      : '<p class="muted-note">尚无已完成重修的作文归档。完成任意一篇「限时初稿 → 批改 → 强制重写」后，将在此保存全部版本对比与分数飞升曲线。</p>';

    return '<section class="encounter-desk">' +
      '<div class="encounter-head"><h2>写作历次版本与分数曲线</h2><span class="muted-note">共完成 ' + summary.totalEssays + ' 篇重修' + (summary.latestBand ? (' · 最新预估 Band ' + summary.latestBand.toFixed(1)) : '') + '</span></div>' +
      '<canvas id="writingCurveCanvas" class="writing-curve-canvas" aria-label="雅思写作历次 Band 分数曲线"></canvas>' +
      '<div class="writing-history-list">' + listHtml + '</div>' +
    '</section>';
  }

  function renderStudio() {
    const host = activeMount.container;
    if (!host) return;
    const draft = Writing.getOrCreateDraft({ fromDaily: activeMount.fromDaily });
    const promptObj = Writing.getPromptById(draft.promptId, draft.taskType, draft.date);

    if (activeMount.fromDaily) {
      host.innerHTML = buildStudioBodyHtml(draft, promptObj);
      bindStudioEvents(draft, promptObj);
      return;
    }

    const summary = Writing.getSummary();
    host.innerHTML =
      '<div class="focus-stage-shell">' +
        '<section class="vocab-header-card" style="margin-bottom:16px;">' +
          '<div class="vocab-header-top">' +
            '<div>' +
              '<h1 class="vocab-title">丹青文试 · 雅思限时写作与强制重修</h1>' +
              '<p class="vocab-lead">Task 1（20 分钟）与 Task 2（40 分钟）限时动笔 → 官方四项标准打分与逐句改错 → 强制重写问题段，沉淀历次版本与 Band 飞升曲线。</p>' +
            '</div>' +
            '<div class="segmented">' +
              '<button type="button" class="seg-tab' + (studioTab === 'studio' ? ' active' : '') + '" data-wr-tab="studio">限时写作台</button>' +
              '<button type="button" class="seg-tab' + (studioTab === 'history' ? ' active' : '') + '" data-wr-tab="history">版本与分数曲线 (' + summary.totalEssays + ')</button>' +
            '</div>' +
          '</div>' +
        '</section>' +
        (studioTab === 'history' ? buildHistoryHtml() : buildStudioBodyHtml(draft, promptObj)) +
      '</div>';

    host.querySelectorAll('[data-wr-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        Sound.SFX.click();
        studioTab = btn.getAttribute('data-wr-tab');
        renderStudio();
      });
    });

    if (studioTab === 'history') {
      requestAnimationFrame(function () {
        drawWritingCurve($('writingCurveCanvas'), Writing.getScoreCurve());
      });
    } else {
      bindStudioEvents(draft, promptObj);
    }
  }

  function enterRewritePhase(fromDailyFlag) {
    const isDaily = fromDailyFlag !== undefined ? Boolean(fromDailyFlag) : activeMount.fromDaily;
    const cur = Writing.getActiveDraft(isDaily);
    if (!cur) return null;
    const seedV2 = cur.v2Text && cur.v2Text.trim() ? cur.v2Text : cur.v1Text;
    const limit = cur.timeLimitSec || 2400;
    if (!cur.rewriteStarted) {
      // First entry into rewrite starts a fresh rewrite countdown (so v1 time-up never softlocks mandatory rewrite)
      const res = Writing.updateActiveDraft({
        phase: 'rewrite', v2Text: seedV2,
        rewriteStarted: true, rewriteElapsedSec: 0, rewriteTimeLocked: false,
        elapsedSec: 0, timeLocked: false
      }, isDaily);
      return res && res.draft;
    }
    // Returning from feedback MUST preserve elapsed rewrite time and lock state (never resets timer or unlocks locked paper!)
    const keepElapsed = Math.min(limit, Math.max(cur.rewriteElapsedSec || 0, 0));
    const keepLocked = Boolean(cur.rewriteTimeLocked || keepElapsed >= limit);
    const res = Writing.updateActiveDraft({
      phase: 'rewrite', v2Text: seedV2,
      rewriteStarted: true, rewriteElapsedSec: keepElapsed, rewriteTimeLocked: keepLocked,
      elapsedSec: keepElapsed, timeLocked: keepLocked
    }, isDaily);
    return res && res.draft;
  }

  function settleDailyWritingCheckin(draftObj, fb2Obj, opts) {
    const cur = draftObj || Writing.getActiveDraft(true);
    if (!cur || !Discipline || !Discipline.completeWritingWithRewrite) return { ok: false, error: '未检测到可结算的写作草稿' };
    const callPayload = { promptId: cur.promptId, date: cur.date };
    if (opts && opts.nowDate) callPayload.nowDate = opts.nowDate;
    const fin = Discipline.completeWritingWithRewrite(callPayload);
    if (!fin || !fin.ok) {
      if (fin && fin.alreadyCompleted) {
        Writing.updateActiveDraft({ dailySettled: true }, true);
        UI.showToast('今日写作打卡已完成结算，不重复发放修为');
      } else {
        Writing.updateActiveDraft({ dailySettled: false }, true);
        UI.showToast((fin && fin.error) || '今日写作打卡暂未结算，补完前置段落后可点「重新结算今日写作打卡」');
      }
      return { ok: false, fin: fin };
    }
    Writing.updateActiveDraft({ dailySettled: true }, true);
    const totalAward = (fin.writingXp || 0) + (fin.bonusXp || 0) + (fin.restoredHeldXp || 0);
    if (totalAward > 0) UI.awardCultivation(totalAward, false);
    if (fin.needsSpeaking && global.SpireDailyView && global.SpireDailyView.renderActiveDailyStage) {
      UI.showToast('写口双练第 1/2 步写作重修完成！继续完成口语输出即可打卡');
      global.SpireDailyView.renderActiveDailyStage();
      return { ok: true, navigated: true, fin: fin };
    }
    if (fin.planCompleted && UI.leaveFocusChrome && UI.renderDailyReportView) {
      const fb = fb2Obj || cur.v2Feedback;
      const bandLabel = fb ? ((fb.source === 'ai' ? '' : '离线估算 ') + 'Band ' + fb.overallBand.toFixed(1)) : '';
      UI.showToast('重修成卷！' + bandLabel + '，今日修行已全部打卡完成！');
      UI.leaveFocusChrome();
      UI.renderDailyReportView(fin.report);
      return { ok: true, navigated: true, fin: fin };
    }
    if (fin.fastRushPending) {
      const remMin = Math.max(1, Math.ceil((fin.fastRushRemainingSec || 60) / 60));
      UI.showToast('重修已完成！有效专注还差约 ' + remMin + ' 分钟满门槛后自动补打卡（已保留半数题目修为）');
    } else if (fin.plan && fin.plan.segments && fin.plan.segments.some(function (s) { return !s.completed; })) {
      UI.showToast('今日写作重修已完成（+' + totalAward + ' 修为），可点下方「继续下一项今日修行」衔接其余段落！');
    } else {
      UI.showToast('今日写作重修已结算（+' + totalAward + ' 修为）！');
    }
    return { ok: true, navigated: false, fin: fin };
  }

  function bindStudioEvents(draft, promptObj) {
    const confirmDraftDiscard = function () {
      const liveText = ($('writingV1Textarea') ? $('writingV1Textarea').value : draft.v1Text) || '';
      if (!liveText.trim()) return true;
      return window.confirm('切换题型或题目将开启新草稿（原草稿会自动转存至过期备份），确定切换吗？');
    };

    document.querySelectorAll('[data-wr-type]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const nextType = btn.getAttribute('data-wr-type');
        if (nextType === draft.taskType) return;
        if (!confirmDraftDiscard()) return;
        cancelDraftSaveDebounce();
        Sound.SFX.click();
        Writing.getOrCreateDraft({ taskType: nextType, forceNew: true, fromDaily: false });
        renderStudio();
        startWritingClock();
      });
    });

    if ($('writingPromptSelect')) {
      $('writingPromptSelect').addEventListener('change', function () {
        const nextId = $('writingPromptSelect').value;
        if (nextId === draft.promptId) return;
        if (!confirmDraftDiscard()) {
          $('writingPromptSelect').value = draft.promptId;
          return;
        }
        cancelDraftSaveDebounce();
        Writing.getOrCreateDraft({ taskType: draft.taskType, promptId: nextId, forceNew: true, fromDaily: false });
        renderStudio();
        startWritingClock();
      });
    }

    if ($('writingConfigAiBtn') && UI.openApiDialog) {
      $('writingConfigAiBtn').addEventListener('click', function () { UI.openApiDialog(); });
    }

    const v1Ta = $('writingV1Textarea');
    if (v1Ta) {
      v1Ta.addEventListener('input', function () {
        if (draft.timeLocked) return;
        const wc = Writing.countWords(v1Ta.value);
        const minDraft = draft.taskType === 'task1' ? Writing.MIN_DRAFT_WORDS.task1 : Writing.MIN_DRAFT_WORDS.task2;
        const target = promptObj.minWords || (draft.taskType === 'task1' ? 150 : 250);
        if ($('writingV1Count')) $('writingV1Count').innerHTML = '当前词数：<strong>' + wc + '</strong> / 建议目标 ' + target + ' 词（至少 ' + minDraft + ' 词提交批改）';
        if ($('writingAutosaveState')) $('writingAutosaveState').textContent = '保存中…';
        cancelDraftSaveDebounce();
        const snapSig = getDraftSig(draft);
        const snapFromDaily = activeMount.fromDaily;
        const snapVal = v1Ta.value;
        draftSaveDebounce = setTimeout(function () {
          draftSaveDebounce = null;
          const liveDraft = Writing.getActiveDraft(snapFromDaily);
          if (!liveDraft || getDraftSig(liveDraft) !== snapSig || liveDraft.timeLocked) return;
          Writing.updateActiveDraft({ v1Text: snapVal }, snapFromDaily);
          if ($('writingAutosaveState')) $('writingAutosaveState').textContent = '已自动保存 ✓';
        }, 400);
      });
    }

    if ($('submitV1Btn')) {
      $('submitV1Btn').addEventListener('click', async function () {
        if (gradingInFlight) return;
        cancelDraftSaveDebounce();
        flushLiveWritingTimer();
        const text = v1Ta ? v1Ta.value.trim() : (draft.v1Text || '').trim();
        const draftCheck = Writing.validateDraftSubmission(text, draft.taskType);
        if (!draftCheck.ok) {
          UI.showToast(draftCheck.error);
          return;
        }
        Writing.updateActiveDraft({ v1Text: text }, activeMount.fromDaily);
        gradingInFlight = true;
        renderStudio();
        const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
        gradingAbort = ac;
        try {
          const fb = await Writing.gradeEssay(draft.taskType, promptObj, text, false, null, ac ? ac.signal : undefined);
          gradingInFlight = false;
          gradingAbort = null;
          // Keep rewrite lock untouched if rewrite already started; otherwise move cleanly to feedback
          const fbPatch = { v1Text: text, v1Feedback: fb, phase: 'feedback' };
          if (!draft.rewriteStarted) fbPatch.timeLocked = false;
          Writing.updateActiveDraft(fbPatch, activeMount.fromDaily);
          Sound.SFX.hit(3);
          renderStudio();
        } catch (err) {
          gradingInFlight = false;
          gradingAbort = null;
          if (!err || err.name !== 'AbortError') UI.showToast('批改失败：' + (err && err.message ? err.message : '请重试'));
          renderStudio();
        }
      });
    }

    if ($('enterRewriteBtn')) {
      $('enterRewriteBtn').addEventListener('click', function () {
        cancelDraftSaveDebounce();
        Sound.SFX.click();
        enterRewritePhase(activeMount.fromDaily);
        renderStudio();
        startWritingClock();
      });
    }

    if ($('backToFeedbackBtn')) {
      $('backToFeedbackBtn').addEventListener('click', function () {
        cancelDraftSaveDebounce();
        flushLiveWritingTimer();
        Sound.SFX.click();
        const curRw = Writing.getActiveDraft(activeMount.fromDaily) || draft;
        const savedElapsed = Math.max(curRw.elapsedSec || 0, curRw.rewriteElapsedSec || 0, liveElapsedSec || 0);
        const savedLocked = Boolean(curRw.timeLocked || curRw.rewriteTimeLocked || savedElapsed >= (curRw.timeLimitSec || 2400));
        Writing.updateActiveDraft({
          phase: 'feedback',
          rewriteStarted: true,
          rewriteElapsedSec: savedElapsed,
          rewriteTimeLocked: savedLocked,
          elapsedSec: savedElapsed,
          timeLocked: savedLocked
        }, activeMount.fromDaily);
        renderStudio();
      });
    }

    const v2Ta = $('writingV2Textarea');
    if (v2Ta) {
      v2Ta.addEventListener('input', function () {
        if (draft.timeLocked) return;
        const st = Writing.computeRevisionStats(draft.v1Text, v2Ta.value);
        const minRew = draft.taskType === 'task1' ? 75 : 95;
        if ($('writingV2Stats')) $('writingV2Stats').innerHTML = '词数 <strong>' + st.wordCountV2 + '</strong>（≥' + minRew + '）· 已实质改动 <strong>' + st.changedWords + '</strong> 词';
        cancelDraftSaveDebounce();
        const snapSig = getDraftSig(draft);
        const snapFromDaily = activeMount.fromDaily;
        const snapVal = v2Ta.value;
        draftSaveDebounce = setTimeout(function () {
          draftSaveDebounce = null;
          const liveDraft = Writing.getActiveDraft(snapFromDaily);
          if (!liveDraft || getDraftSig(liveDraft) !== snapSig || liveDraft.timeLocked) return;
          Writing.updateActiveDraft({ v2Text: snapVal }, snapFromDaily);
          if ($('writingAutosaveState')) $('writingAutosaveState').textContent = '重修稿已自动保存 ✓';
        }, 400);
      });
    }

    if ($('submitV2Btn')) {
      $('submitV2Btn').addEventListener('click', async function () {
        if (gradingInFlight) return;
        cancelDraftSaveDebounce();
        flushLiveWritingTimer();
        const cur = Writing.getActiveDraft(activeMount.fromDaily) || draft;
        const textV2 = v2Ta ? v2Ta.value.trim() : (cur.v2Text || '').trim();
        const check = Writing.validateRewriteSubmission(cur.v1Text, textV2, cur.taskType, cur.v1Feedback);
        if (!check.ok) {
          UI.showToast(check.error);
          return;
        }
        Writing.updateActiveDraft({ v2Text: textV2 }, activeMount.fromDaily);
        gradingInFlight = true;
        renderStudio();
        const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
        gradingAbort = ac;
        try {
          const fb2 = await Writing.gradeEssay(cur.taskType, promptObj, textV2, true, cur.v1Feedback, ac ? ac.signal : undefined);
          gradingInFlight = false;
          gradingAbort = null;
          const upRes = Writing.updateActiveDraft({ v2Text: textV2, v2Feedback: fb2, phase: 'done' }, activeMount.fromDaily);
          const updated = upRes && upRes.draft ? upRes.draft : Object.assign({}, cur, { v2Text: textV2, v2Feedback: fb2, phase: 'done' });
          const arc = Writing.archiveCompletedEssay(updated);
          if (!arc.ok) {
            UI.showToast('重修存档写入失败，请先复制作文内容并清理浏览器存储空间后重试。');
            renderStudio();
            return;
          }

          Sound.SFX.victory();
          if (activeMount.fromDaily && Discipline && Discipline.completeWritingWithRewrite) {
            // Strictly enforce guards via idempotent settlement helper; if blocked (e.g. earlier segment unfinished), done view exposes retry button!
            const sRes = settleDailyWritingCheckin(updated, fb2);
            if (sRes && sRes.navigated) return;
          } else {
            // Standalone studio reward (after archive succeeds)
            const rf = Discipline ? Discipline.evaluateReward({ itemKey: 'writing:' + cur.promptId + ':' + cur.date, date: cur.date, commit: true }) : { factor: 1 };
            const baseXp = fb2.overallBand > (cur.v1Feedback ? cur.v1Feedback.overallBand : 0) ? 34 : 26;
            const earnedXp = Math.max(0, Math.min(34, Math.round(baseXp * rf.factor)));
            if (earnedXp > 0) UI.awardCultivation(earnedXp, false);
            UI.showToast('重修成卷！已归档版本对比并更新写作分数曲线（+' + earnedXp + ' 修为）');
          }
          renderStudio();
        } catch (err) {
          gradingInFlight = false;
          gradingAbort = null;
          if (!err || err.name !== 'AbortError') UI.showToast('复评失败：' + (err && err.message ? err.message : '请重试'));
          renderStudio();
        }
      });
    }

    if ($('writingViewHistoryBtn')) {
      $('writingViewHistoryBtn').addEventListener('click', function () {
        Sound.SFX.click();
        studioTab = 'history';
        renderStudio();
      });
    }
    if ($('writingStartNewBtn')) {
      $('writingStartNewBtn').addEventListener('click', function () {
        cancelDraftSaveDebounce();
        Sound.SFX.click();
        const pool = Writing.getPromptsByType(draft.taskType);
        const curIdx = pool.findIndex(function (p) { return p.id === draft.promptId; });
        const nextPrompt = pool[(curIdx + 1) % pool.length];
        Writing.getOrCreateDraft({ taskType: draft.taskType, promptId: nextPrompt.id, forceNew: true, fromDaily: false });
        renderStudio();
        startWritingClock();
      });
    }
    if ($('writingRetrySettleBtn')) {
      $('writingRetrySettleBtn').addEventListener('click', function () {
        Sound.SFX.click();
        const sRes = settleDailyWritingCheckin(Writing.getActiveDraft(true) || draft, draft.v2Feedback);
        if (!sRes || !sRes.navigated) renderStudio();
      });
    }
    if ($('writingContinueDailyBtn') && global.SpireDailyView && global.SpireDailyView.renderActiveDailyStage) {
      $('writingContinueDailyBtn').addEventListener('click', function () {
        Sound.SFX.click();
        global.SpireDailyView.renderActiveDailyStage();
      });
    }
    if ($('writingToDailyReportBtn') && UI.renderDailyReportView) {
      $('writingToDailyReportBtn').addEventListener('click', function () {
        if (UI.leaveFocusChrome) UI.leaveFocusChrome();
        UI.renderDailyReportView();
      });
    }
  }

  global.SpireWritingView = {
    openWritingStudio: openWritingStudio,
    mountDailyWriting: mountDailyWriting,
    stopWritingTimers: stopWritingTimers,
    tickWritingClockOnce: tickWritingClockOnce,
    enterRewritePhase: enterRewritePhase,
    retryDailyWritingSettle: settleDailyWritingCheckin,
    drawWritingCurve: drawWritingCurve
  };
  UI.openWritingStudio = openWritingStudio;
  UI.mountDailyWriting = mountDailyWriting;
})(window);
