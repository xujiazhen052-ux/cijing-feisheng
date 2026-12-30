(function (global) {
  'use strict';

  const UI = global.SpireUI;
  const Sound = global.SpireSound;
  const Engine = global.SpireEngine;
  const Discipline = global.SpireDiscipline;
  if (!UI || !Discipline) return;

  const $ = UI.$;
  const state = UI.state;

  let focusTickerId = null;
  let tickAccumSec = 0;
  let draftSaveTimer = null;
  let speakingTimerId = null;
  let speakingSecLeft = 120;
  let speakingRunning = false;
  let planEditorDay = Discipline.getWeekdayKey();
  let planEditorDraft = null;
  let dailySeenModesIdx = 0;
  let dailyReviewedSrsIds = [];
  let exitHandlersBound = false;

  function formatMmSs(totalSec) {
    const s = Math.max(0, Math.floor(Number(totalSec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  }

  function tryEnterFullscreen() {
    try {
      const el = document.documentElement;
      if (el && typeof el.requestFullscreen === 'function' && !document.fullscreenElement) {
        const p = el.requestFullscreen();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      }
    } catch (e) {}
  }

  function tryExitFullscreen() {
    try {
      if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
        const p = document.exitFullscreen();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      }
    } catch (e) {}
  }

  function stopFocusTimers() {
    if (focusTickerId) { clearInterval(focusTickerId); focusTickerId = null; }
    if (draftSaveTimer) { clearTimeout(draftSaveTimer); draftSaveTimer = null; }
    if (speakingTimerId) { clearInterval(speakingTimerId); speakingTimerId = null; }
    speakingRunning = false;
    if (tickAccumSec > 0) {
      Discipline.tickFocusSeconds(tickAccumSec);
      tickAccumSec = 0;
    }
  }

  function leaveFocusChrome() {
    stopFocusTimers();
    if (global.SpireWritingView && global.SpireWritingView.stopWritingTimers) {
      global.SpireWritingView.stopWritingTimers();
    }
    tryExitFullscreen();
    if (document.body && document.body.classList) {
      document.body.classList.remove('focus-mode-active');
    }
  }

  /* ==================== Home Screen Daily Hero ==================== */
  function buildDailyHomeHeroHtml() {
    const streak = Discipline.evaluateStreak();
    const plan = Discipline.getOrCreateTodayPlan();
    const dayCfg = Discipline.getDaySchedule();
    const totalMin = plan.segments.reduce(function (sum, s) { return sum + (s.targetMinutes || 0); }, 0);
    const doneSegs = plan.segments.filter(function (s) { return s.completed; }).length;
    const activeSeg = plan.segments[plan.activeSegmentIndex] || plan.segments[0];
    const inProgress = !plan.completed && (plan.started || plan.answeredCount > 0 || plan.totalFocusSec > 0 || plan.pomoState === 'rest');
    const focusedMin = Math.floor((plan.totalFocusSec || 0) / 60);

    let mainBtnText = '开始今日修行';
    let mainBtnAction = 'start_full';
    if (plan.completed) {
      mainBtnText = '查看今日战报（已打卡 ✓）';
      mainBtnAction = 'view_report';
    } else if (plan.pomoState === 'rest') {
      mainBtnText = '继续 5 分钟专注休息 · 断点续学';
      mainBtnAction = 'resume';
    } else if (inProgress) {
      mainBtnText = '继续今日修行 · 第 ' + (plan.activeSegmentIndex + 1) + '/' + plan.segments.length + ' 段' + (focusedMin > 0 ? ('（已专注 ' + focusedMin + ' 分钟）') : '');
      mainBtnAction = 'resume';
    }

    const segmentsHtml = plan.segments.map(function (seg, idx) {
      const cls = 'daily-step-item' + (seg.completed ? ' is-done' : (idx === plan.activeSegmentIndex && inProgress ? ' is-active' : ''));
      const progressText = seg.completed
        ? '已完成'
        : (seg.doneCount > 0 ? (seg.doneCount + '/' + seg.targetCount) : (seg.targetMinutes + ' 分钟'));
      return '<li class="' + cls + '">' +
        '<div class="daily-step-main">' +
          '<span class="daily-step-title">' + Engine.escapeHtml(seg.label) + '</span>' +
          '<span class="daily-step-sub">' + Engine.escapeHtml(seg.note || seg.subtitle) + '</span>' +
        '</div>' +
        '<span class="daily-step-meta">' + Engine.escapeHtml(progressText) + '</span>' +
      '</li>';
    }).join('');

    const weekDotsHtml = streak.weekSlots.map(function (slot) {
      const labelMap = { done: '已打卡', shield: '护签符保护', today: '今日待打卡', miss: '未打卡', future: '未到' };
      return '<span class="week-dot is-' + slot.status + '" title="' + Engine.escapeHtml(slot.label + '：' + (labelMap[slot.status] || '')) + '">' + Engine.escapeHtml(slot.label.slice(1)) + '</span>';
    }).join('');

    const noticeHtml = streak.noticeText
      ? '<div class="daily-encourage-note">' + Engine.escapeHtml(streak.noticeText) + '</div>'
      : '';

    const adaptive = Engine.computeAdaptiveMix ? Engine.computeAdaptiveMix() : null;
    const adaptiveBannerHtml = (adaptive && adaptive.hasSignal && !dayCfg.isMockDay)
      ? '<div class="daily-adaptive-note">' + Engine.escapeHtml(adaptive.summaryText) + '</div>'
      : '';

    const secondaryActions = [];
    if (!plan.completed && !inProgress && !dayCfg.isMockDay) {
      secondaryActions.push('<button type="button" class="text-link-btn" id="startMin10Btn">状态差？先练 10 分钟不断签</button>');
    } else if (plan.completed && plan.mode === 'min10') {
      secondaryActions.push('<button type="button" class="text-link-btn" id="upgradeFullFromHomeBtn">状态回来了：升级完整今日修行 →</button>');
    }
    secondaryActions.push('<button type="button" class="text-link-btn" id="openPlanConfigBtn">自定义每周四项计划</button>');
    secondaryActions.push('<button type="button" class="text-link-btn" id="homeQuickMockBtn">整套模考</button>');
    secondaryActions.push('<button type="button" class="text-link-btn" id="homeQuickTimedReadBtn">阅读 20 分钟整篇</button>');
    secondaryActions.push('<button type="button" class="text-link-btn" id="homeQuickWritingBtn">限时写作</button>');

    return '<section class="daily-hero-card" aria-labelledby="dailyHeroHeading">' +
      '<div class="daily-hero-top">' +
        '<div>' +
          '<h1 class="daily-hero-title" id="dailyHeroHeading">' + (dayCfg.isMockDay ? '周六固定模考日' : '今日修行') + '</h1>' +
          '<p class="daily-hero-sub">' + Engine.escapeHtml(dayCfg.weekdayLabel) + '计划 · 共 ' + plan.segments.length + ' 段约 ' + totalMin + ' 分钟（' + (plan.completed ? '今日已达成' : ('当前进度 ' + doneSegs + '/' + plan.segments.length + ' 段')) + '）</p>' +
        '</div>' +
        '<div class="daily-streak-box">' +
          '<div class="streak-num-row">连续 <strong>' + streak.currentDays + '</strong> 天 · 本周 ' + streak.weekDone + '/7 天（' + streak.weekRatePct + '%）</div>' +
          '<div class="week-dots-row" aria-label="本周打卡状态">' + weekDotsHtml + '</div>' +
          '<div class="shield-status-line">护签符（每周 1 次自动防断签）：' + (streak.shieldAvailable ? '本周可用' : '本周已启用保护') + '</div>' +
        '</div>' +
      '</div>' +
      noticeHtml +
      adaptiveBannerHtml +
      '<ol class="daily-roadmap-list">' + segmentsHtml + '</ol>' +
      '<div class="daily-hero-actions">' +
        '<button type="button" class="primary-btn daily-primary-cta" id="startDailyMainBtn" data-daily-action="' + mainBtnAction + '">' + Engine.escapeHtml(mainBtnText) + '</button>' +
        '<div class="daily-secondary-links">' + secondaryActions.join('<span class="crumb-sep" aria-hidden="true">·</span>') + '</div>' +
      '</div>' +
    '</section>';
  }

  function bindDailyHomeEvents() {
    if ($('startDailyMainBtn')) {
      $('startDailyMainBtn').addEventListener('click', function () {
        Sound.SFX.click();
        const act = $('startDailyMainBtn').getAttribute('data-daily-action');
        if (act === 'view_report') {
          openDailyReportModalOrView();
        } else {
          openDailyFlow(act === 'start_full' ? 'full' : null, false, true);
        }
      });
    }
    if ($('startMin10Btn')) {
      $('startMin10Btn').addEventListener('click', function () {
        Sound.SFX.click();
        openDailyFlow('min10', false, true);
      });
    }
    if ($('upgradeFullFromHomeBtn')) {
      $('upgradeFullFromHomeBtn').addEventListener('click', function () {
        Sound.SFX.click();
        Discipline.upgradeMin10ToFull();
        openDailyFlow('full', false, true);
      });
    }
    if ($('openPlanConfigBtn')) {
      $('openPlanConfigBtn').addEventListener('click', function () {
        Sound.SFX.click();
        openPlanConfigDialog();
      });
    }
    if ($('homeQuickMockBtn') && UI.openMockExam) {
      $('homeQuickMockBtn').addEventListener('click', function () { Sound.SFX.click(); UI.openMockExam(false); });
    }
    if ($('homeQuickTimedReadBtn') && UI.openTimedReading) {
      $('homeQuickTimedReadBtn').addEventListener('click', function () { Sound.SFX.click(); UI.openTimedReading(false); });
    }
    if ($('homeQuickWritingBtn') && UI.openWritingStudio) {
      $('homeQuickWritingBtn').addEventListener('click', function () { Sound.SFX.click(); UI.openWritingStudio(false); });
    }
  }

  /* ==================== Custom Weekly 4-Skill Plan Editor Dialog ==================== */
  function openPlanConfigDialog() {
    const dlg = $('planConfigDialog');
    if (!dlg) return;
    planEditorDraft = JSON.parse(JSON.stringify(Discipline.getWeeklySchedule()));
    planEditorDay = Discipline.getWeekdayKey();
    renderPlanEditorBody();
    if (!dlg.open) {
      if (UI.pushModalHistory) UI.pushModalHistory('planConfigDialog');
      dlg.showModal();
    }
  }

  function readCurrentDayFormIntoDraft() {
    if (!planEditorDraft || !planEditorDraft[planEditorDay]) return;
    const d = planEditorDraft[planEditorDay];
    if ($('peMockDayOn')) d.isMockDay = $('peMockDayOn').checked;
    if ($('peRevOn')) d.review.enabled = $('peRevOn').checked;
    if ($('peRevMin')) d.review.minutes = Number($('peRevMin').value) || 20;
    if ($('peRevCnt')) d.review.count = Number($('peRevCnt').value) || 8;
    if ($('peRevNote')) d.review.note = $('peRevNote').value.trim();

    if ($('peLisOn')) d.listening.enabled = $('peLisOn').checked;
    if ($('peLisMin')) d.listening.minutes = Number($('peLisMin').value) || 40;
    if ($('peLisCnt')) d.listening.count = Number($('peLisCnt').value) || 10;
    if ($('peLisFocus')) d.listening.focus = $('peLisFocus').value;
    if ($('peLisNote')) d.listening.note = $('peLisNote').value.trim();

    if ($('peReadOn')) d.reading.enabled = $('peReadOn').checked;
    if ($('peReadMin')) d.reading.minutes = Number($('peReadMin').value) || 35;
    if ($('peReadCnt')) d.reading.count = Number($('peReadCnt').value) || 8;
    if ($('peReadFocus')) d.reading.focus = $('peReadFocus').value;
    if ($('peReadNote')) d.reading.note = $('peReadNote').value.trim();

    if ($('peOutOn')) d.output.enabled = $('peOutOn').checked;
    if ($('peOutMin')) d.output.minutes = Number($('peOutMin').value) || 25;
    if ($('peOutKind')) d.output.kind = $('peOutKind').value;
    if ($('peOutNote')) d.output.note = $('peOutNote').value.trim();
  }

  function renderPlanEditorBody() {
    const host = $('planConfigBody');
    if (!host || !planEditorDraft) return;
    const todayWd = Discipline.getWeekdayKey();
    const d = planEditorDraft[planEditorDay];
    const totalDayMin = (d.review.enabled ? d.review.minutes : 0) +
      (d.listening.enabled ? d.listening.minutes : 0) +
      (d.reading.enabled ? d.reading.minutes : 0) +
      (d.output.enabled ? d.output.minutes : 0);

    const tabsHtml = Discipline.WEEKDAY_ORDER.map(function (wd) {
      const act = wd === planEditorDay;
      const isToday = wd === todayWd;
      return '<button type="button" class="seg-tab' + (act ? ' active' : '') + '" data-pe-day="' + wd + '">' +
        Engine.escapeHtml(Discipline.WEEKDAY_LABELS[wd] + (isToday ? '·今' : '')) + '</button>';
    }).join('');

    const optHtml = function (list, selected) {
      return list.map(function (o) {
        return '<option value="' + Engine.escapeHtml(o.id) + '"' + (o.id === selected ? ' selected' : '') + '>' + Engine.escapeHtml(o.label) + '</option>';
      }).join('');
    };

    host.innerHTML =
      '<div class="plan-day-tabs segmented" role="tablist" aria-label="选择星期">' + tabsHtml + '</div>' +
      '<p class="muted-note" style="margin:8px 0 10px;">正在设置 <strong>' + Engine.escapeHtml(Discipline.WEEKDAY_LABELS[planEditorDay]) + '</strong> 的四项安排（当前预计总时长：<strong>' + (d.isMockDay ? 65 : totalDayMin) + ' 分钟</strong>）。保存后点首页「今日修行」即按此顺序自动串行。</p>' +
      '<label class="switch-row" style="margin-bottom:12px;"><input type="checkbox" id="peMockDayOn"' + (d.isMockDay ? ' checked' : '') + '><span><strong>设为固定模考日</strong>（周六默认开启：直接进入听力+阅读严格限时整套模考并校准七维 Elo）</span></label>' +

      '<div class="plan-slot-grid">' +
        '<div class="plan-slot-card">' +
          '<label class="switch-row"><input type="checkbox" id="peRevOn"' + (d.review.enabled ? ' checked' : '') + '><strong>1. 错题与错词复习</strong></label>' +
          '<div class="plan-slot-fields">' +
            '<label>时长(分)<input type="number" id="peRevMin" class="text-input" min="5" max="60" value="' + d.review.minutes + '"></label>' +
            '<label>目标题数<input type="number" id="peRevCnt" class="text-input" min="2" max="20" value="' + d.review.count + '"></label>' +
          '</div>' +
          '<input type="text" id="peRevNote" class="text-input" maxlength="60" value="' + Engine.escapeHtml(d.review.note) + '" placeholder="今日复习备注（如：清空到期错题+听写错词）">' +
        '</div>' +

        '<div class="plan-slot-card">' +
          '<label class="switch-row"><input type="checkbox" id="peLisOn"' + (d.listening.enabled ? ' checked' : '') + '><strong>2. 雅思听力精听</strong></label>' +
          '<div class="plan-slot-fields">' +
            '<label>时长(分)<input type="number" id="peLisMin" class="text-input" min="10" max="90" value="' + d.listening.minutes + '"></label>' +
            '<label>目标题数<input type="number" id="peLisCnt" class="text-input" min="3" max="20" value="' + d.listening.count + '"></label>' +
          '</div>' +
          '<select id="peLisFocus" class="text-input">' + optHtml(Discipline.LISTENING_FOCUS_OPTS, d.listening.focus) + '</select>' +
          '<input type="text" id="peLisNote" class="text-input" maxlength="60" value="' + Engine.escapeHtml(d.listening.note) + '" placeholder="今日听力重点（如：Part 1 拼写+转折词）">' +
        '</div>' +

        '<div class="plan-slot-card">' +
          '<label class="switch-row"><input type="checkbox" id="peReadOn"' + (d.reading.enabled ? ' checked' : '') + '><strong>3. 雅思阅读限时</strong></label>' +
          '<div class="plan-slot-fields">' +
            '<label>时长(分)<input type="number" id="peReadMin" class="text-input" min="10" max="90" value="' + d.reading.minutes + '"></label>' +
            '<label>目标题数<input type="number" id="peReadCnt" class="text-input" min="3" max="20" value="' + d.reading.count + '"></label>' +
          '</div>' +
          '<select id="peReadFocus" class="text-input">' + optHtml(Discipline.READING_FOCUS_OPTS, d.reading.focus) + '</select>' +
          '<input type="text" id="peReadNote" class="text-input" maxlength="60" value="' + Engine.escapeHtml(d.reading.note) + '" placeholder="今日阅读重点（如：先定位再区分 F/NG）">' +
        '</div>' +

        '<div class="plan-slot-card">' +
          '<label class="switch-row"><input type="checkbox" id="peOutOn"' + (d.output.enabled ? ' checked' : '') + '><strong>4. 写作 / 口语输出</strong></label>' +
          '<div class="plan-slot-fields">' +
            '<label>时长(分)<input type="number" id="peOutMin" class="text-input" min="10" max="60" value="' + d.output.minutes + '"></label>' +
            '<label>当天训练项<select id="peOutKind" class="text-input">' + optHtml(Discipline.OUTPUT_FOCUS_OPTS, d.output.kind) + '</select></label>' +
          '</div>' +
          '<input type="text" id="peOutNote" class="text-input" maxlength="60" value="' + Engine.escapeHtml(d.output.note) + '" placeholder="今日输出目标（如：写 1 篇 Task 2 主体段）">' +
        '</div>' +
      '</div>' +

      '<div class="plan-editor-tools">' +
        '<button type="button" class="ghost-btn" id="peCopyWeekdaysBtn">将当前设置复制到周一至周五</button>' +
        '<button type="button" class="ghost-btn" id="peResetDefaultBtn">恢复 5.5→6.5 推荐方案</button>' +
      '</div>';

    host.querySelectorAll('[data-pe-day]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        readCurrentDayFormIntoDraft();
        planEditorDay = btn.getAttribute('data-pe-day');
        renderPlanEditorBody();
      });
    });

    if ($('peCopyWeekdaysBtn')) {
      $('peCopyWeekdaysBtn').addEventListener('click', function () {
        readCurrentDayFormIntoDraft();
        const tpl = JSON.parse(JSON.stringify(planEditorDraft[planEditorDay]));
        ['mon', 'tue', 'wed', 'thu', 'fri'].forEach(function (wd) {
          planEditorDraft[wd] = JSON.parse(JSON.stringify(tpl));
        });
        UI.showToast('已将 ' + Discipline.WEEKDAY_LABELS[planEditorDay] + ' 安排复制到周一至周五（点击「保存计划」生效）');
      });
    }

    if ($('peResetDefaultBtn')) {
      $('peResetDefaultBtn').addEventListener('click', function () {
        const res = Discipline.resetWeeklyScheduleToDefault();
        planEditorDraft = JSON.parse(JSON.stringify(res.schedule));
        renderPlanEditorBody();
        UI.showToast('已恢复推荐的 5.5→6.5 每周计划');
      });
    }
  }

  function bindGlobalDailyDialogEvents() {
    if (exitHandlersBound) return;
    exitHandlersBound = true;

    const planForm = $('planConfigForm');
    if (planForm) {
      planForm.addEventListener('submit', function (e) {
        e.preventDefault();
        readCurrentDayFormIntoDraft();
        const res = Discipline.saveWeeklySchedule(planEditorDraft);
        if (res && res.ok) {
          if ($('planConfigDialog')) $('planConfigDialog').close();
          UI.showToast('每周四项学习计划已保存！');
          if (state.view === 'title') UI.renderTitle(true);
        }
      });
    }

    const exitForm = $('focusExitForm');
    if (exitForm) {
      exitForm.addEventListener('submit', function (e) {
        e.preventDefault();
        const checked = document.querySelector('input[name="interruptReason"]:checked');
        const reason = checked ? checked.value : 'other';
        const note = $('focusExitNote') ? $('focusExitNote').value : '';
        Discipline.recordInterruption(reason, note);
        if ($('focusExitDialog')) $('focusExitDialog').close();
        leaveFocusChrome();
        UI.showToast('已保存断点与中断原因，休息好随时回来续学！');
        UI.renderTitle(true);
      });
    }

    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', function () {
        if (document.hidden && tickAccumSec > 0 && state.view === 'daily') {
          Discipline.tickFocusSeconds(tickAccumSec);
          tickAccumSec = 0;
        }
      });
    }
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('beforeunload', function () {
        if (tickAccumSec > 0 && state.view === 'daily') {
          Discipline.tickFocusSeconds(tickAccumSec);
          tickAccumSec = 0;
        }
      });
    }
  }

  /* ==================== Focus Mode Entry, Pomodoro Loop & Segment Runner ==================== */
  function startFocusTicker() {
    stopFocusTimers();
    tickAccumSec = 0;
    focusTickerId = setInterval(function () {
      if (state.view !== 'daily') { stopFocusTimers(); return; }
      const plan = Discipline.getOrCreateTodayPlan();
      if (!plan || plan.completed) { stopFocusTimers(); return; }

      if (plan.pomoState === 'rest') {
        const res = Discipline.tickFocusSeconds(0);
        if (res.state === 'rest_finished') {
          Sound.SFX.heal();
          UI.showToast('5 分钟专注休息结束！欢迎回到刚才的任务');
          renderActiveDailyStage();
          return;
        }
        const cd = $('restCountdownText');
        if (cd) cd.textContent = formatMmSs(res.restRemainingSec);
        return;
      }

      // Pause focus accrual if tab is hidden or exit dialog is open
      if (document.hidden || document.querySelector('dialog[open]')) return;

      tickAccumSec += 1;
      const livePomoLeft = Math.max(0, Discipline.POMO_FOCUS_SEC - ((plan.pomoFocusSec || 0) + tickAccumSec));
      const liveTotalMin = Math.floor(((plan.totalFocusSec || 0) + tickAccumSec) / 60);
      if ($('dailyPomoTimer')) $('dailyPomoTimer').textContent = formatMmSs(livePomoLeft);
      if ($('dailyTotalMinText')) $('dailyTotalMinText').textContent = liveTotalMin + ' 分钟';

      if (tickAccumSec >= 5 || livePomoLeft <= 0) {
        const toFlush = tickAccumSec;
        tickAccumSec = 0;
        const res = Discipline.tickFocusSeconds(toFlush);
        if (res.state === 'rest_started') {
          Sound.stopSpeech();
          Sound.SFX.heal();
          renderActiveDailyStage();
        }
      }
    }, 1000);
  }

  function pickModeForDailySegment(seg) {
    if (!seg) return 'reading_tfng';
    const adaptive = Engine.computeAdaptiveMix ? Engine.computeAdaptiveMix() : null;
    if (seg.id === 'review' || seg.id === 'min10') {
      const due = Engine.getDueNemeses(null, [], false);
      if (due.length) return due[0].nem.mode;
      const fallback = ['listening_dictation', 'reading_tfng', 'listening_distractor', 'reading_synonym'];
      return fallback[(dailySeenModesIdx++) % fallback.length];
    }
    if (seg.id === 'listening') {
      if (seg.focus && seg.focus !== 'mixed' && Engine.ROOM_META[seg.focus]) return seg.focus;
      const lOrd = (adaptive && adaptive.listeningOrder && adaptive.listeningOrder.length >= 3)
        ? adaptive.listeningOrder
        : ['listening_dictation', 'listening_distractor', 'listening_map'];
      // Weight top weak/error-cause mode 50%, 2nd 33%, 3rd 17%
      const seq = [lOrd[0], lOrd[0], lOrd[1], lOrd[0], lOrd[1], lOrd[2]];
      return seq[(dailySeenModesIdx++) % seq.length];
    }
    if (seg.id === 'reading') {
      if (seg.focus && seg.focus !== 'mixed' && Engine.ROOM_META[seg.focus]) return seg.focus;
      const rOrd = (adaptive && adaptive.readingOrder && adaptive.readingOrder.length >= 4)
        ? adaptive.readingOrder
        : ['reading_tfng', 'reading_synonym', 'reading_heading', 'reading_summary'];
      // Weakest reading type always appears first and receives highest task-flow share
      const seq = [rOrd[0], rOrd[0], rOrd[1], rOrd[0], rOrd[2], rOrd[1], rOrd[3]];
      return seq[(dailySeenModesIdx++) % seq.length];
    }
    return 'reading_tfng';
  }

  function openDailyFlow(modeOverride, replaceHistory, requestFs) {
    bindGlobalDailyDialogEvents();
    if (UI.cancelPendingAi) UI.cancelPendingAi();
    if (global.SpireVocabTrainer) global.SpireVocabTrainer.unmount();
    Sound.stopSpeech();
    UI.stopWaveAnim();
    UI.stopRoundTimer();
    if (global.SpireArena) global.SpireArena.detach();

    const plan = Discipline.markTodayPlanStarted(modeOverride);
    state.view = 'daily';
    state.combat = null;
    if (document.body && document.body.classList) {
      document.body.classList.add('focus-mode-active');
    }
    if (requestFs) tryEnterFullscreen();
    UI.updateTopHud();
    if (UI.syncRoute) UI.syncRoute({ key: 'daily', view: 'daily', hash: '#daily' }, Boolean(replaceHistory));

    if (plan.completed) {
      leaveFocusChrome();
      renderDailyReportView();
      return;
    }

    renderActiveDailyStage();
    startFocusTicker();
  }

  function buildFocusBarHtml(plan) {
    const seg = plan.segments[plan.activeSegmentIndex] || plan.segments[0];
    const doneTotal = plan.segments.reduce(function (acc, s) { return acc + (s.doneCount || 0); }, 0);
    const targetTotal = Math.max(1, plan.segments.reduce(function (acc, s) { return acc + (s.targetCount || 1); }, 0));
    const pct = Math.min(100, Math.round((doneTotal / targetTotal) * 100));
    const pomoLeft = Math.max(0, Discipline.POMO_FOCUS_SEC - (plan.pomoFocusSec || 0));
    const focusMin = Math.floor((plan.totalFocusSec || 0) / 60);

    const pills = plan.segments.map(function (s, idx) {
      const cls = 'focus-seg-pill' + (s.completed ? ' done' : (idx === plan.activeSegmentIndex ? ' active' : ''));
      return '<span class="' + cls + '">' + Engine.escapeHtml(s.label.split(' · ')[0]) + ' ' + s.doneCount + '/' + s.targetCount + '</span>';
    }).join('');

    return '<header class="focus-topbar">' +
      '<div class="focus-topbar-left">' +
        '<strong class="focus-seg-name">' + Engine.escapeHtml(seg.label) + '</strong>' +
        '<div class="focus-seg-pills">' + pills + '</div>' +
      '</div>' +
      '<div class="focus-topbar-right">' +
        '<span class="focus-stat-text" title="距离下一次 5 分钟强制呼吸休息">番茄钟 <strong id="dailyPomoTimer">' + formatMmSs(pomoLeft) + '</strong></span>' +
        '<span class="focus-stat-text">已专注 <strong id="dailyTotalMinText">' + focusMin + ' 分钟</strong></span>' +
        '<button type="button" class="ghost-btn focus-exit-btn" id="dailyExitFocusBtn">退出专注</button>' +
      '</div>' +
      '<div class="focus-progress-track" aria-label="今日总进度 ' + pct + '%"><div class="focus-progress-fill" style="width:' + pct + '%"></div></div>' +
    '</header>';
  }

  function renderActiveDailyStage() {
    const plan = Discipline.getOrCreateTodayPlan();
    if (!plan) return;
    if (plan.completed) {
      leaveFocusChrome();
      renderDailyReportView();
      return;
    }

    // Check if forced 5-minute Pomodoro rest is active (persisted across refresh, NO skip button!)
    if (plan.pomoState === 'rest') {
      const check = Discipline.tickFocusSeconds(0);
      if (check.state === 'rest') {
        renderPomodoroRestScreen(plan, check.restRemainingSec);
        return;
      }
    }

    const seg = plan.segments[plan.activeSegmentIndex] || plan.segments[0];
    if (seg.id === 'mock' && UI.openMockExam) {
      leaveFocusChrome();
      UI.openMockExam(false);
      return;
    }
    if (seg.id === 'output') {
      renderOutputWorkshop(plan, seg);
      return;
    }

    // SM-2 Driven Review Queue: pulls urgent due mistakes & due wrong words first!
    let forcedSrsCard = null;
    if ((seg.id === 'review' || seg.id === 'min10') && global.SpireSRS && global.SpireSRS.getDueQueue) {
      const dueList = global.SpireSRS.getDueQueue(plan.date, { excludeIds: dailyReviewedSrsIds });
      if (dueList.length) {
        const topDue = dueList[0];
        dailyReviewedSrsIds.push(topDue.id);
        if (topDue.kind === 'vocab' && topDue.word) {
          renderInlineSrsVocabCard(plan, seg, topDue);
          return;
        }
        forcedSrsCard = topDue;
      }
    }

    const nextMode = forcedSrsCard ? forcedSrsCard.mode : pickModeForDailySegment(seg);
    const readingQuickLink = seg.id === 'reading'
      ? '<div class="daily-timed-switch"><span>本段已按最弱阅读题型排序</span><button type="button" class="text-link-btn" id="dailySwitchTimedReadBtn">切换为 20 分钟整篇严格限时模练 →</button></div>'
      : '';
    $('stage').innerHTML =
      '<div class="focus-stage-shell">' +
        buildFocusBarHtml(plan) +
        readingQuickLink +
        '<div id="combatBody" class="focus-desk-host"></div>' +
      '</div>';

    if ($('dailyExitFocusBtn')) {
      $('dailyExitFocusBtn').addEventListener('click', function () { requestExitFocus(); });
    }
    if ($('dailySwitchTimedReadBtn') && UI.openTimedReading) {
      $('dailySwitchTimedReadBtn').addEventListener('click', function () {
        leaveFocusChrome();
        UI.openTimedReading(false, { fromDaily: true });
      });
    }

    if (UI.mountDailyCombatQuestion) {
      UI.mountDailyCombatQuestion(nextMode, seg, forcedSrsCard);
    }
  }

  function renderInlineSrsVocabCard(plan, seg, srsCard) {
    Sound.stopSpeech();
    UI.stopRoundTimer();
    const word = String(srsCard.word || srsCard.itemId || '').trim();
    const key = word.toLowerCase();
    let retries = 0;
    let solved = false;

    $('stage').innerHTML =
      '<div class="focus-stage-shell">' +
        buildFocusBarHtml(plan) +
        '<section class="encounter-desk">' +
          '<div class="encounter-head"><h2>SM-2 到期错词高频复习 · 听音拼写</h2><span class="encounter-sub">已错 ' + (srsCard.lapses || 1) + ' 次 · 易错词高频优先</span></div>' +
          '<div class="audio-console">' +
            '<button type="button" class="primary-btn" id="srsVocabPlayBtn">▶ 播报单词</button>' +
            '<button type="button" class="ghost-btn" id="srsVocabSlowBtn">0.75× 慢读</button>' +
            '<span class="muted-note">共 ' + word.length + ' 个字母（拼错闪现提示 2 秒，拼对后自动按 SM-2 排期）</span>' +
          '</div>' +
          '<div id="srsVocabFlash" class="vocab-flash-box" hidden></div>' +
          '<form class="vocab-form" id="srsVocabForm" autocomplete="off">' +
            '<input type="text" id="srsVocabInput" class="vocab-input" placeholder="听音拼写该易错词，按 Enter 校验…" autocomplete="off" spellcheck="false">' +
            '<button type="submit" class="primary-btn vocab-submit-btn">确认拼写</button>' +
          '</form>' +
        '</section>' +
      '</div>';

    if ($('dailyExitFocusBtn')) $('dailyExitFocusBtn').addEventListener('click', function () { requestExitFocus(); });
    if ($('srsVocabPlayBtn')) $('srsVocabPlayBtn').addEventListener('click', function () { Sound.speakText(word, { rate: 0.94 }); });
    if ($('srsVocabSlowBtn')) $('srsVocabSlowBtn').addEventListener('click', function () { Sound.speakText(word, { rate: 0.75 }); });
    setTimeout(function () {
      if ($('srsVocabInput')) $('srsVocabInput').focus();
      Sound.speakText(word, { rate: 0.94 });
    }, 180);

    if ($('srsVocabForm')) {
      $('srsVocabForm').addEventListener('submit', function (e) {
        e.preventDefault();
        if (solved) return;
        const inp = $('srsVocabInput');
        const typed = inp ? inp.value.trim() : '';
        const box = $('srsVocabFlash');
        if (!typed) { Sound.speakText(word, { rate: 0.94 }); return; }
        if (typed.toLowerCase() !== key) {
          retries++;
          Sound.SFX.hurt();
          if (global.SpireSRS) global.SpireSRS.recordReview(srsCard.id, { kind: 'vocab', word: word, correct: false, errorType: 'spelling_err', trapBoost: true });
          if (box) {
            box.hidden = false;
            box.className = 'vocab-flash-box is-wrong visible';
            box.innerHTML = '<div class="vocab-flash-head"><span class="vocab-flash-badge">拼写有误 · 瞬时提示（2 秒后消失）</span></div><div class="vocab-flash-word">' + Engine.escapeHtml(word) + '</div>';
            setTimeout(function () { if (box && !solved) box.hidden = true; }, 2000);
          }
          if (inp) { inp.value = ''; inp.focus(); }
          return;
        }
        solved = true;
        const clean = retries === 0;
        const srsRes = global.SpireSRS ? global.SpireSRS.recordReview(srsCard.id, { kind: 'vocab', word: word, correct: true, hadRetries: !clean, fastClean: clean, errorType: 'spelling_err' }) : null;
        const rf = Discipline.evaluateReward({ itemKey: 'vocab:' + key, commit: true });
        const xp = Math.round((clean ? 6 : 3) * rf.factor);
        if (xp > 0) UI.awardCultivation(xp, false);
        Sound.SFX.hit(2);
        const step = handleDailyQuestionResolved({ correct: clean, xpGain: xp, countsForDaily: rf.countsForDaily !== false });
        if (box) {
          box.hidden = false;
          box.className = 'vocab-flash-box is-ok visible';
          box.innerHTML = '<div class="vocab-flash-head"><span class="vocab-flash-badge ok">✓ 拼写正确 · +' + xp + ' 修为' + (srsRes ? (' · SM-2 ' + srsRes.nextIntervalDays + ' 天后复测') : '') + '</span></div>' +
            '<div class="vocab-flash-word ok">' + Engine.escapeHtml(word) + '</div>' +
            '<div style="margin-top:10px;"><button type="button" class="primary-btn" id="srsVocabNextBtn">' + (step && step.planCompleted ? '查看今日战报 ✓' : '继续下一题 →') + '</button></div>';
          if ($('srsVocabNextBtn')) $('srsVocabNextBtn').addEventListener('click', function () { handleDailyAdvance(); });
        }
      });
    }
  }

  function renderPomodoroRestScreen(plan, restRemainingSec) {
    Sound.stopSpeech();
    UI.stopRoundTimer();
    const doneSegs = plan.segments.filter(function (s) { return s.completed; }).length;
    const focusMin = Math.max(1, Math.round((plan.totalFocusSec || 0) / 60));

    $('stage').innerHTML =
      '<section class="focus-rest-screen" aria-labelledby="pomoRestTitle">' +
        '<div class="focus-rest-card">' +
          '<h1 id="pomoRestTitle">25 分钟专注达成 · 强制休整 5 分钟</h1>' +
          '<p class="muted-note">请移开视线、放松肩颈并跟随青绿气海缓慢呼吸。为防止疲劳刷题，休息期间不可跳过，倒计时结束将自动回到刚才的题目。</p>' +
          '<div class="breath-orb-wrap" aria-hidden="true">' +
            '<div class="breath-orb-outer"></div>' +
            '<div class="breath-orb-core">吸气 · 呼气</div>' +
          '</div>' +
          '<div class="rest-countdown-num" id="restCountdownText">' + formatMmSs(restRemainingSec) + '</div>' +
          '<div class="rest-progress-summary">' +
            '今日已专注 <strong>' + focusMin + ' 分钟</strong> · 已完成 <strong>' + doneSegs + '/' + plan.segments.length + '</strong> 段 · 有效作答 <strong>' + (plan.answeredCount || 0) + '</strong> 题' +
          '</div>' +
          '<div style="margin-top:18px;">' +
            '<button type="button" class="ghost-btn" id="dailyExitFocusBtn">结束今日专注（记录中断原因）</button>' +
          '</div>' +
        '</div>' +
      '</section>';

    if ($('dailyExitFocusBtn')) {
      $('dailyExitFocusBtn').addEventListener('click', function () { requestExitFocus(); });
    }
  }

  function renderOutputWorkshop(plan, seg) {
    // Phase 3: Writing & Both output segments run the full Timed Task 1/2 + AI 4-Criterion Grader + Mandatory Rewrite loop right inside Focus Mode!
    if ((seg.outputKind === 'writing' || seg.outputKind === 'both') && UI.mountDailyWriting) {
      $('stage').innerHTML =
        '<div class="focus-stage-shell">' +
          buildFocusBarHtml(plan) +
          '<div id="dailyWritingHost"></div>' +
        '</div>';
      if ($('dailyExitFocusBtn')) $('dailyExitFocusBtn').addEventListener('click', function () { requestExitFocus(); });
      UI.mountDailyWriting($('dailyWritingHost'), plan, seg);
      return;
    }

    const promptObj = Discipline.getOutputPrompt(seg.outputKind === 'speaking' ? 'speaking' : 'writing', seg.promptId, plan.date);
    const isSpeaking = seg.outputKind === 'speaking';
    const isBoth = seg.outputKind === 'both';
    const draft = seg.draftText || '';
    const checkedSet = new Set(seg.checkedRubric || []);
    const wordCount = draft.trim() ? draft.trim().split(/\s+/).filter(Boolean).length : 0;

    const checklistHtml = (promptObj.checklist || []).map(function (item, idx) {
      return '<label class="switch-row output-check-row">' +
        '<input type="checkbox" data-output-check="' + idx + '"' + (checkedSet.has(idx) ? ' checked' : '') + '>' +
        '<span>' + Engine.escapeHtml(item) + '</span>' +
      '</label>';
    }).join('');

    const speakTimerHtml = (isSpeaking || isBoth)
      ? '<div class="speaking-timer-bar">' +
          '<span>Part 2 连续口述 2 分钟计时：<strong id="speakingPart2Clock">' + formatMmSs(speakingSecLeft) + '</strong></span>' +
          '<button type="button" class="ghost-btn" id="toggleSpeakTimerBtn">开始 2 分钟计时</button>' +
          '<button type="button" class="ghost-btn" id="resetSpeakTimerBtn">重置</button>' +
        '</div>'
      : '';

    $('stage').innerHTML =
      '<div class="focus-stage-shell">' +
        buildFocusBarHtml(plan) +
        '<section class="encounter-desk output-workshop-desk">' +
          '<div class="encounter-head">' +
            '<h2>' + Engine.escapeHtml(promptObj.title) + '</h2>' +
            '<span class="encounter-sub">' + Engine.escapeHtml(seg.note || ('建议专注 ' + seg.targetMinutes + ' 分钟')) + '</span>' +
          '</div>' +
          '<div class="output-prompt-box">' + Engine.escapeHtml(promptObj.prompt).replace(/\n/g, '<br>') + '</div>' +
          '<div class="output-tip-line">6.5 分冲刺提示：' + Engine.escapeHtml(promptObj.targetBandTip) + '</div>' +
          speakTimerHtml +
          '<div class="field-group" style="margin-top:14px;">' +
            '<div class="output-textarea-head">' +
              '<label class="field-label" for="dailyOutputTextarea">' + (isSpeaking ? '口语关键词提纲与复盘要点（本地自动保存）' : '限时写作草稿 / 提纲与主体段（本地自动保存）') + '</label>' +
              '<span class="muted-note" id="outputWordCountText">英文词数：' + wordCount + (isSpeaking ? '' : (' / 目标 ' + (promptObj.minWords || 250) + ' 词')) + '</span>' +
            '</div>' +
            '<textarea id="dailyOutputTextarea" class="text-input output-textarea" rows="9" placeholder="' + (isSpeaking ? '先写 4 个关键词提纲，再按下上方计时器开口说满 2 分钟；说完记下卡顿的表达…' : '先用 3 分钟列 2 个主体段论点，再直接限时动笔写作（至少完成 60 词方可提交打卡）…') + '">' + Engine.escapeHtml(draft) + '</textarea>' +
          '</div>' +
          '<div class="output-rubric-box">' +
            '<h3>完成后 6.5 分自检清单（至少勾选 2 项）</h3>' +
            checklistHtml +
          '</div>' +
          '<div class="output-actions-row">' +
            '<button type="button" class="primary-btn" id="completeOutputSegBtn">完成本段输出，生成今日战报 →</button>' +
          '</div>' +
        '</section>' +
      '</div>';

    if ($('dailyExitFocusBtn')) {
      $('dailyExitFocusBtn').addEventListener('click', function () { requestExitFocus(); });
    }

    const collectChecks = function () {
      const arr = [];
      document.querySelectorAll('[data-output-check]').forEach(function (chk) {
        if (chk.checked) arr.push(Number(chk.getAttribute('data-output-check')));
      });
      return arr;
    };

    const ta = $('dailyOutputTextarea');
    if (ta) {
      ta.addEventListener('input', function () {
        const wc = ta.value.trim() ? ta.value.trim().split(/\s+/).filter(Boolean).length : 0;
        if ($('outputWordCountText')) {
          $('outputWordCountText').textContent = '英文词数：' + wc + (isSpeaking ? '' : (' / 目标 ' + (promptObj.minWords || 250) + ' 词'));
        }
        if (draftSaveTimer) clearTimeout(draftSaveTimer);
        draftSaveTimer = setTimeout(function () {
          Discipline.saveOutputDraft(ta.value, collectChecks());
        }, 500);
      });
    }

    document.querySelectorAll('[data-output-check]').forEach(function (chk) {
      chk.addEventListener('change', function () {
        Discipline.saveOutputDraft(ta ? ta.value : '', collectChecks());
      });
    });

    if ($('toggleSpeakTimerBtn')) {
      $('toggleSpeakTimerBtn').addEventListener('click', function () {
        if (speakingRunning) {
          clearInterval(speakingTimerId);
          speakingTimerId = null;
          speakingRunning = false;
          $('toggleSpeakTimerBtn').textContent = '继续计时';
        } else {
          if (speakingSecLeft <= 0) speakingSecLeft = 120;
          speakingRunning = true;
          $('toggleSpeakTimerBtn').textContent = '暂停计时';
          speakingTimerId = setInterval(function () {
            speakingSecLeft = Math.max(0, speakingSecLeft - 1);
            if ($('speakingPart2Clock')) $('speakingPart2Clock').textContent = formatMmSs(speakingSecLeft);
            if (speakingSecLeft <= 0) {
              clearInterval(speakingTimerId);
              speakingTimerId = null;
              speakingRunning = false;
              Sound.SFX.heal();
              if ($('toggleSpeakTimerBtn')) $('toggleSpeakTimerBtn').textContent = '已满 2 分钟 · 重来';
              UI.showToast('Part 2 满 2 分钟达成！可以继续做 1 个 Part 3 追问');
            }
          }, 1000);
        }
      });
    }
    if ($('resetSpeakTimerBtn')) {
      $('resetSpeakTimerBtn').addEventListener('click', function () {
        if (speakingTimerId) { clearInterval(speakingTimerId); speakingTimerId = null; }
        speakingRunning = false;
        speakingSecLeft = 120;
        if ($('speakingPart2Clock')) $('speakingPart2Clock').textContent = formatMmSs(120);
        if ($('toggleSpeakTimerBtn')) $('toggleSpeakTimerBtn').textContent = '开始 2 分钟计时';
      });
    }

    if ($('completeOutputSegBtn')) {
      $('completeOutputSegBtn').addEventListener('click', function () {
        const res = Discipline.completeOutputSegment(ta ? ta.value : '', collectChecks());
        if (!res.ok) {
          UI.showToast(res.error || '请先完成真实输出与自检清单');
          return;
        }
        const totalXp = (res.outputXp || 0) + (res.bonusXp || 0);
        if (totalXp > 0) UI.awardCultivation(totalXp, false);
        Sound.SFX.victory();
        if (res.planCompleted) {
          leaveFocusChrome();
          renderDailyReportView(res.report);
        } else {
          renderActiveDailyStage();
        }
      });
    }
  }

  function handleDailyQuestionResolved(info) {
    if (state.view !== 'daily') return null;
    const res = Discipline.recordDailyStepProgress({
      correct: Boolean(info && info.correct),
      xpGain: Number(info && info.xpGain) || 0,
      countsForDaily: info ? info.countsForDaily !== false : true
    });
    if (res.bonusXp > 0) {
      UI.awardCultivation(res.bonusXp, false);
    }
    return res;
  }

  function handleDailyAdvance() {
    if (state.view !== 'daily') return;
    const plan = Discipline.getOrCreateTodayPlan();
    if (plan && plan.completed) {
      leaveFocusChrome();
      renderDailyReportView();
      return;
    }
    renderActiveDailyStage();
  }

  function requestExitFocus() {
    bindGlobalDailyDialogEvents();
    const dlg = $('focusExitDialog');
    if (!dlg) {
      leaveFocusChrome();
      UI.renderTitle(true);
      return;
    }
    if ($('focusExitNote')) $('focusExitNote').value = '';
    const firstRadio = document.querySelector('input[name="interruptReason"]');
    if (firstRadio) firstRadio.checked = true;
    if (!dlg.open) {
      if (UI.pushModalHistory) UI.pushModalHistory('focusExitDialog');
      dlg.showModal();
    }
  }

  /* ==================== Daily Battle Report View (Local Only) ==================== */
  function openDailyReportModalOrView() {
    leaveFocusChrome();
    renderDailyReportView();
  }

  function renderDailyReportView(reportOverride) {
    const rep = reportOverride || Discipline.getSavedReport();
    const streak = Discipline.getStreakSummary();
    state.view = 'daily_report';
    state.combat = null;
    UI.updateTopHud();
    if (UI.syncRoute) UI.syncRoute({ key: 'daily_report', view: 'daily_report', hash: '#daily-report' }, false);

    const errSummary = rep.topErrors && rep.topErrors.length
      ? rep.topErrors.map(function (e) { return Engine.escapeHtml(e.label) + '（' + e.count + ' 次）'; }).join(' · ')
      : '今日暂无已标注错因';

    const upgradeHtml = rep.mode === 'min10'
      ? '<button type="button" class="ghost-btn" id="reportUpgradeFullBtn">状态正好！升级为完整今日修行 →</button>'
      : '';

    $('stage').innerHTML =
      '<div class="room-center"><section class="room-sheet daily-report-card">' +
        '<h2>今日修行战报 · ' + Engine.escapeHtml(rep.date + ' ' + rep.weekdayLabel) + '</h2>' +
        '<p class="room-lead">' + (rep.mode === 'min10' ? '已达成 10 分钟最小起步打卡，成功稳住连续节奏！' : '今日全部修行段落已完成，稳步向雅思 6.5（小分 ≥ 6.0）迈进。') + '</p>' +
        '<div class="summary-stats">' +
          '<div><div class="sum-stat-label">今日专注时长</div><div class="sum-stat-val">' + rep.focusMin + ' 分钟</div></div>' +
          '<div><div class="sum-stat-label">有效题量 / 正确率</div><div class="sum-stat-val">' + rep.answered + ' 题 · ' + rep.accuracyPct + '%</div></div>' +
          '<div><div class="sum-stat-label">连续打卡天数</div><div class="sum-stat-val">第 ' + streak.currentDays + ' 天</div></div>' +
          '<div><div class="sum-stat-label">本周完成率</div><div class="sum-stat-val">' + streak.weekDone + '/7 天（' + streak.weekRatePct + '%）</div></div>' +
        '</div>' +
        '<div class="report-detail-box">' +
          '<div><strong>今日错因聚焦：</strong>' + errSummary + '</div>' +
          '<div><strong>距 6.5 目标差距：</strong>' + Engine.escapeHtml(rep.goalGapText) + '</div>' +
          '<div class="muted-note" style="margin-top:6px;">战报与中断复盘仅保存在本机浏览器，不上传至任何云端。</div>' +
        '</div>' +
        '<div class="title-actions" style="margin-top:18px;">' +
          '<button type="button" class="primary-btn" id="copyDailyReportBtn">一键复制战报发给监督人</button>' +
          upgradeHtml +
          '<button type="button" class="ghost-btn" id="reportBackHomeBtn">返回首页</button>' +
        '</div>' +
      '</section></div>';

    if ($('copyDailyReportBtn')) {
      $('copyDailyReportBtn').addEventListener('click', function () {
        const text = Discipline.formatDailyReportText(rep);
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(text).then(function () {
            UI.showToast('已复制今日战报文本，可直接粘贴发给监督人！');
          }).catch(function () {
            fallbackCopyText(text);
          });
        } else {
          fallbackCopyText(text);
        }
      });
    }
    if ($('reportUpgradeFullBtn')) {
      $('reportUpgradeFullBtn').addEventListener('click', function () {
        Sound.SFX.click();
        Discipline.upgradeMin10ToFull();
        openDailyFlow('full', false, true);
      });
    }
    if ($('reportBackHomeBtn')) {
      $('reportBackHomeBtn').addEventListener('click', function () {
        Sound.SFX.click();
        UI.renderTitle();
      });
    }
  }

  function fallbackCopyText(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      UI.showToast('已复制今日战报文本！');
    } catch (e) {
      UI.showToast('浏览器限制剪贴板，请手动截屏分享今日战报');
    }
  }

  const DailyView = {
    buildDailyHomeHeroHtml: buildDailyHomeHeroHtml,
    bindDailyHomeEvents: bindDailyHomeEvents,
    openPlanConfigDialog: openPlanConfigDialog,
    openDailyFlow: openDailyFlow,
    requestExitFocus: requestExitFocus,
    leaveFocusChrome: leaveFocusChrome,
    handleDailyQuestionResolved: handleDailyQuestionResolved,
    handleDailyAdvance: handleDailyAdvance,
    renderDailyReportView: renderDailyReportView,
    bindGlobalDailyDialogEvents: bindGlobalDailyDialogEvents
  };

  global.SpireDailyView = DailyView;
  UI.openDailyFlow = openDailyFlow;
  UI.openPlanConfigDialog = openPlanConfigDialog;
  UI.requestExitFocus = requestExitFocus;
  UI.leaveFocusChrome = leaveFocusChrome;
  UI.renderDailyReportView = renderDailyReportView;
})(window);
