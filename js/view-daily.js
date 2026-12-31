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
  let weightedModeCursor = { listening: {}, reading: {} };
  let dailyReviewedSrsIds = [];
  let activeSessionDate = '';
  let exitHandlersBound = false;
  let activeSrsVocabPendingTag = false;

  function getShortSegLabel(seg) {
    return String((seg && seg.label) || '').split(' · ')[0] || '今日修行';
  }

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
    const activeSeg = (plan.segments[plan.activeSegmentIndex] && !plan.segments[plan.activeSegmentIndex].completed)
      ? plan.segments[plan.activeSegmentIndex]
      : (plan.segments.find(function (s) { return !s.completed; }) || plan.segments[0]);
    const activeSegIdx = activeSeg ? plan.segments.indexOf(activeSeg) : 0;
    const activeShort = getShortSegLabel(activeSeg);
    const inProgress = !plan.completed && (plan.started || plan.answeredCount > 0 || plan.totalFocusSec > 0 || plan.pomoState === 'rest');
    const focusedMin = Math.floor((plan.totalFocusSec || 0) / 60);
    const unfinishedCount = plan.segments.filter(function (s) { return !s.completed; }).length;
    const canDirectStart = !plan.completed && unfinishedCount > 0 && plan.pomoState !== 'rest';
    const canPickFirst = canDirectStart && unfinishedCount > 1;

    let mainBtnText = canPickFirst ? ('开始今日修行 · 先练「' + activeShort + '」') : '开始今日修行';
    let mainBtnAction = 'start_full';
    if (plan.completed) {
      mainBtnText = '查看今日战报（已打卡 ✓）';
      mainBtnAction = 'view_report';
    } else if (plan.pomoState === 'rest') {
      mainBtnText = '继续 5 分钟专注休息 · 断点续学';
      mainBtnAction = 'resume';
    } else if (inProgress) {
      mainBtnText = unfinishedCount === 0
        ? ('继续巩固补打卡（已完成 ' + doneSegs + '/' + plan.segments.length + ' 段' + (focusedMin > 0 ? (' · 已专注 ' + focusedMin + ' 分钟') : '') + '）')
        : ('继续今日修行 · 「' + activeShort + '」（已完成 ' + doneSegs + '/' + plan.segments.length + ' 段' + (focusedMin > 0 ? (' · 已专注 ' + focusedMin + ' 分钟') : '') + '）');
      mainBtnAction = 'resume';
    }

    const segmentsHtml = plan.segments.map(function (seg, idx) {
      const isPicked = !seg.completed && idx === activeSegIdx;
      const progressText = seg.completed
        ? '✓ 已完成'
        : (seg.doneCount > 0 ? (seg.doneCount + '/' + seg.targetCount) : (seg.targetMinutes + ' 分钟'));
      if (canDirectStart && !seg.completed) {
        const goText = (inProgress && isPicked) ? '继续 →' : '开始 →';
        return '<li class="daily-step-item is-clickable' + (isPicked ? ' is-active' : '') + '">' +
          '<button type="button" class="daily-step-btn" data-home-start-seg="' + idx + '" aria-label="直接开始：' + Engine.escapeHtml(seg.label) + '">' +
            '<span class="daily-step-main">' +
              '<span class="daily-step-title">' + Engine.escapeHtml(seg.label) + '</span>' +
              '<span class="daily-step-sub">' + Engine.escapeHtml(seg.note || seg.subtitle) + '</span>' +
            '</span>' +
            '<span class="daily-step-right">' +
              '<span class="daily-step-meta">' + Engine.escapeHtml(progressText) + '</span>' +
              '<span class="daily-step-go' + (isPicked ? ' is-active' : '') + '">' + goText + '</span>' +
            '</span>' +
          '</button>' +
        '</li>';
      }
      const cls = 'daily-step-item' + (seg.completed ? ' is-done' : (isPicked ? ' is-active' : ''));
      return '<li class="' + cls + '">' +
        '<div class="daily-step-main">' +
          '<span class="daily-step-title">' + Engine.escapeHtml(seg.label) + '</span>' +
          '<span class="daily-step-sub">' + Engine.escapeHtml(seg.note || seg.subtitle) + '</span>' +
        '</div>' +
        '<div class="daily-step-right">' +
          '<span class="daily-step-meta">' + Engine.escapeHtml(progressText) + '</span>' +
        '</div>' +
      '</li>';
    }).join('');
    const roadmapHintHtml = canPickFirst
      ? '<div class="daily-roadmap-hint">直接点击下方任意未完成项即可立即开始练习，全部完成即打卡</div>'
      : '';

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

    const bonusScaleHtml = (!dayCfg.isMockDay && plan.mode === 'full' && plan.bonusScale < 1 && plan.bonusScaleReason)
      ? '<div class="plan-scale-warn">⚖ ' + Engine.escapeHtml(plan.bonusScaleReason) + '</div>'
      : '';

    const fastRushHtml = (!plan.completed && plan.fastRushPending)
      ? '<div class="plan-scale-warn">⏱ 今日题量已做完，但有效专注仅 ' + focusedMin + ' 分钟（' + (plan.mode === 'min10' ? '满 8 分钟' : '满 35 分钟') + '方计打卡，当前已保留题目修为的一半）。点「继续今日修行」再精听/复习几分钟即可自动补打卡并解锁全额修为！</div>'
      : '';
    const lowAccHtml = (!plan.completed && plan.lowAccuracyPending)
      ? '<div class="plan-scale-warn">🎯 今日题量已完，但正确率低于 40%（暂未打卡）。别灰心，继续巩固答对几题将正确率拉回 40% 以上即可自动完成今日打卡！</div>'
      : '';

    const pendingErrs = Engine.getPendingErrorTags ? Engine.getPendingErrorTags() : [];
    const pendingErrHtml = pendingErrs.length > 0
      ? '<div class="pending-tag-banner">' +
          '<div class="pending-tag-head"><strong>待补标错因（' + pendingErrs.length + ' 题）</strong><span class="muted-note">请先标注遗留错题的错因，驱动 SM-2 与明日配比</span></div>' +
          pendingErrs.slice(0, 3).map(function (pe) {
            const tags = Engine.getCoreErrorCauses();
            return '<div class="pending-tag-row">' +
              '<div class="pending-tag-meta"><strong>' + Engine.escapeHtml(pe.label) + '</strong><span>你的答案：' + Engine.escapeHtml(pe.userAnswer || '-') + ' → 正解：' + Engine.escapeHtml(pe.correctAnswer || '-') + '</span></div>' +
              '<div class="error-tag-chips">' + tags.map(function (t) {
                return '<button type="button" class="error-tag-chip" data-home-pending-att="' + Engine.escapeHtml(pe.attemptId) + '" data-home-pending-tag="' + Engine.escapeHtml(t.id) + '">' + Engine.escapeHtml(t.label) + '</button>';
              }).join('') + '</div>' +
            '</div>';
          }).join('') +
        '</div>'
      : '';

    const secondaryActions = [];
    if (!plan.completed && !inProgress && !dayCfg.isMockDay) {
      secondaryActions.push('<button type="button" class="text-link-btn" id="startMin10Btn">状态差？先练 10 分钟不断签</button>');
    } else if (!plan.completed && inProgress && plan.mode === 'full' && !dayCfg.isMockDay) {
      secondaryActions.push('<button type="button" class="text-link-btn" id="downgradeMin10HomeBtn">误点完整版 / 状态不佳？切为 10 分钟轻量保签</button>');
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
          '<div class="streak-num-row">连续 <strong>' + streak.currentDays + '</strong> 天 · 本周 ' + streak.weekDone + '/' + streak.weekDaysElapsed + ' 已过天（' + streak.weekRatePct + '%）</div>' +
          '<div class="week-dots-row" aria-label="本周打卡状态">' + weekDotsHtml + '</div>' +
          '<div class="shield-status-line">护签符（每周 1 次自动防断签）：' + (streak.shieldAvailable ? '本周可用' : '本周已启用保护') + '</div>' +
        '</div>' +
      '</div>' +
      noticeHtml +
      bonusScaleHtml +
      fastRushHtml +
      lowAccHtml +
      pendingErrHtml +
      adaptiveBannerHtml +
      roadmapHintHtml +
      '<ol class="daily-roadmap-list">' + segmentsHtml + '</ol>' +
      '<div class="daily-hero-actions">' +
        '<button type="button" class="primary-btn daily-primary-cta" id="startDailyMainBtn" data-daily-action="' + mainBtnAction + '">' + Engine.escapeHtml(mainBtnText) + '</button>' +
        '<div class="daily-secondary-links">' + secondaryActions.join('<span class="crumb-sep" aria-hidden="true">·</span>') + '</div>' +
      '</div>' +
    '</section>';
  }

  function startDailyFromSegment(segIdx, replaceHistory, requestFs) {
    const pending = Engine.getPendingErrorTags ? Engine.getPendingErrorTags() : [];
    if (pending.length > 0) {
      UI.showToast('请先在上方补标遗留的 ' + pending.length + ' 道错题错因，再开启新一轮专注修行！');
      return { ok: false, blockedByErrorTag: true };
    }
    const plan = Discipline.getOrCreateTodayPlan();
    if (!plan) return { ok: false };
    if (plan.completed) {
      openDailyReportModalOrView();
      return { ok: true, planCompleted: true };
    }
    if (plan.pomoState === 'rest') {
      openDailyFlow(null, Boolean(replaceHistory), Boolean(requestFs));
      return { ok: true, resumedRest: true };
    }
    if (plan.segments.length > 1) {
      const sel = Discipline.selectActiveSegment(segIdx);
      if (!sel || !sel.ok) {
        UI.showToast((sel && sel.error) || '该项已完成或暂不可切换');
        return sel || { ok: false };
      }
    }
    Sound.SFX.click();
    openDailyFlow(plan.mode === 'min10' ? 'min10' : 'full', Boolean(replaceHistory), Boolean(requestFs));
    return { ok: true, segment: Discipline.getOrCreateTodayPlan().segments[segIdx] || null };
  }

  function bindDailyHomeEvents() {
    document.querySelectorAll('[data-home-pending-att]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const attId = btn.getAttribute('data-home-pending-att');
        const tagId = btn.getAttribute('data-home-pending-tag');
        if (Engine.tagAttemptError(attId, tagId)) {
          Sound.SFX.click();
          UI.showToast('已补标错因，已同步更新 SM-2 与明日配比');
          UI.renderTitle(true);
        }
      });
    });
    document.querySelectorAll('[data-home-start-seg]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        startDailyFromSegment(Number(btn.getAttribute('data-home-start-seg')), false, true);
      });
    });
    if ($('startDailyMainBtn')) {
      $('startDailyMainBtn').addEventListener('click', function () {
        const pending = Engine.getPendingErrorTags ? Engine.getPendingErrorTags() : [];
        if (pending.length > 0) {
          UI.showToast('请先在上方补标遗留的 ' + pending.length + ' 道错题错因，再开启新一轮专注修行！');
          return;
        }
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
        const pending = Engine.getPendingErrorTags ? Engine.getPendingErrorTags() : [];
        if (pending.length > 0) {
          UI.showToast('请先补标遗留的 ' + pending.length + ' 道错题错因后再开始！');
          return;
        }
        Sound.SFX.click();
        openDailyFlow('min10', false, true);
      });
    }
    if ($('downgradeMin10HomeBtn')) {
      $('downgradeMin10HomeBtn').addEventListener('click', function () {
        Sound.SFX.click();
        const res = Discipline.downgradeFullToMin10();
        if (!res.ok) { UI.showToast(res.error || '切换失败'); return; }
        const grantXp = (res.bonusXp || 0) + (res.restoredHeldXp || 0);
        if (grantXp > 0) UI.awardCultivation(grantXp, false);
        UI.showToast('已平滑切为 10 分钟轻量保签模式，原有进度已保留且不断签！');
        if (res.planCompleted) renderDailyReportView(res.report);
        else openDailyFlow('min10', false, true);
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

    const policy = Discipline.getPlanBonusPolicy ? Discipline.getPlanBonusPolicy(d) : { fullEligible: true, reason: '' };
    const policyHtml = (!policy.fullEligible && policy.reason)
      ? '<div class="plan-scale-warn" style="margin:0 0 12px;">⚖ ' + Engine.escapeHtml(policy.reason) + '</div>'
      : '<div class="muted-note" style="margin:0 0 10px;">✓ 满足满额打卡标准（≥' + Discipline.MIN_FULL_SEGMENTS + ' 段且总题量 ≥' + Discipline.MIN_FULL_ITEMS + ' 题），完成可获 100% 打卡修为奖金（+60 修为）。</div>';

    const segOrder = Discipline.SEGMENT_ORDER || ['review', 'listening', 'reading', 'output'];
    const segShortMap = Discipline.SEGMENT_SHORT_LABELS || { review: '错题复习', listening: '听力精听', reading: '阅读限时', output: '写/口输出' };
    const enabledKeys = segOrder.filter(function (k) { return d[k] && d[k].enabled; });
    const effectiveFirst = (d.startFirst && enabledKeys.includes(d.startFirst)) ? d.startFirst : (enabledKeys[0] || 'listening');
    d.startFirst = effectiveFirst;
    const orderedKeys = enabledKeys.length > 1
      ? [effectiveFirst].concat(enabledKeys.filter(function (k) { return k !== effectiveFirst; }))
      : enabledKeys;
    const orderPreviewHtml = (!d.isMockDay && orderedKeys.length > 1)
      ? '<div class="plan-order-preview"><strong>当前开始顺序：</strong>' + orderedKeys.map(function (k, idx) {
          return '<span class="plan-order-chip' + (idx === 0 ? ' is-first' : '') + '">' + (idx === 0 ? '★ ' : '') + Engine.escapeHtml(segShortMap[k] || k) + '</span>';
        }).join('<span class="crumb-sep" aria-hidden="true">→</span>') + '</div>'
      : '';
    const renderFirstCtrl = function (key) {
      if (d.isMockDay || !d[key] || !d[key].enabled || enabledKeys.length <= 1) return '';
      if (effectiveFirst === key) return '<span class="plan-first-badge">★ 先开始</span>';
      return '<button type="button" class="plan-first-btn" data-pe-first="' + key + '">设为先开始</button>';
    };

    host.innerHTML =
      '<div class="plan-day-tabs segmented" role="tablist" aria-label="选择星期">' + tabsHtml + '</div>' +
      '<p class="muted-note" style="margin:8px 0 8px;">正在设置 <strong>' + Engine.escapeHtml(Discipline.WEEKDAY_LABELS[planEditorDay]) + '</strong> 的四项安排（当前预计总时长：<strong>' + (d.isMockDay ? 65 : totalDayMin) + ' 分钟</strong>）。可任选一项设为「先开始」，保存后自动排在第 1 段。</p>' +
      policyHtml +
      orderPreviewHtml +
      '<label class="switch-row" style="margin-bottom:12px;"><input type="checkbox" id="peMockDayOn"' + (d.isMockDay ? ' checked' : '') + '><span><strong>设为固定模考日</strong>（周六默认开启：直接进入听力+阅读严格限时整套模考并校准七维 Elo）</span></label>' +

      '<div class="plan-slot-grid">' +
        '<div class="plan-slot-card' + (!d.isMockDay && d.review.enabled && effectiveFirst === 'review' ? ' is-first-slot' : '') + '">' +
          '<div class="plan-slot-head"><label class="switch-row"><input type="checkbox" id="peRevOn"' + (d.review.enabled ? ' checked' : '') + '><strong>1. 错题与错词复习</strong></label>' + renderFirstCtrl('review') + '</div>' +
          '<div class="plan-slot-fields">' +
            '<label>时长(分)<input type="number" id="peRevMin" class="text-input" min="5" max="60" value="' + d.review.minutes + '"></label>' +
            '<label>目标题数<input type="number" id="peRevCnt" class="text-input" min="2" max="20" value="' + d.review.count + '"></label>' +
          '</div>' +
          '<input type="text" id="peRevNote" class="text-input" maxlength="60" value="' + Engine.escapeHtml(d.review.note) + '" placeholder="今日复习备注（如：清空到期错题+听写错词）">' +
        '</div>' +

        '<div class="plan-slot-card' + (!d.isMockDay && d.listening.enabled && effectiveFirst === 'listening' ? ' is-first-slot' : '') + '">' +
          '<div class="plan-slot-head"><label class="switch-row"><input type="checkbox" id="peLisOn"' + (d.listening.enabled ? ' checked' : '') + '><strong>2. 雅思听力精听</strong></label>' + renderFirstCtrl('listening') + '</div>' +
          '<div class="plan-slot-fields">' +
            '<label>时长(分)<input type="number" id="peLisMin" class="text-input" min="10" max="90" value="' + d.listening.minutes + '"></label>' +
            '<label>目标题数<input type="number" id="peLisCnt" class="text-input" min="3" max="20" value="' + d.listening.count + '"></label>' +
          '</div>' +
          '<select id="peLisFocus" class="text-input">' + optHtml(Discipline.LISTENING_FOCUS_OPTS, d.listening.focus) + '</select>' +
          '<input type="text" id="peLisNote" class="text-input" maxlength="60" value="' + Engine.escapeHtml(d.listening.note) + '" placeholder="今日听力重点（如：Part 1 拼写+转折词）">' +
        '</div>' +

        '<div class="plan-slot-card' + (!d.isMockDay && d.reading.enabled && effectiveFirst === 'reading' ? ' is-first-slot' : '') + '">' +
          '<div class="plan-slot-head"><label class="switch-row"><input type="checkbox" id="peReadOn"' + (d.reading.enabled ? ' checked' : '') + '><strong>3. 雅思阅读限时</strong></label>' + renderFirstCtrl('reading') + '</div>' +
          '<div class="plan-slot-fields">' +
            '<label>时长(分)<input type="number" id="peReadMin" class="text-input" min="10" max="90" value="' + d.reading.minutes + '"></label>' +
            '<label>目标题数<input type="number" id="peReadCnt" class="text-input" min="3" max="20" value="' + d.reading.count + '"></label>' +
          '</div>' +
          '<select id="peReadFocus" class="text-input">' + optHtml(Discipline.READING_FOCUS_OPTS, d.reading.focus) + '</select>' +
          '<input type="text" id="peReadNote" class="text-input" maxlength="60" value="' + Engine.escapeHtml(d.reading.note) + '" placeholder="今日阅读重点（如：先定位再区分 F/NG）">' +
        '</div>' +

        '<div class="plan-slot-card' + (!d.isMockDay && d.output.enabled && effectiveFirst === 'output' ? ' is-first-slot' : '') + '">' +
          '<div class="plan-slot-head"><label class="switch-row"><input type="checkbox" id="peOutOn"' + (d.output.enabled ? ' checked' : '') + '><strong>4. 写作 / 口语输出</strong></label>' + renderFirstCtrl('output') + '</div>' +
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

    host.querySelectorAll('[data-pe-first]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        readCurrentDayFormIntoDraft();
        const k = btn.getAttribute('data-pe-first');
        if (planEditorDraft && planEditorDraft[planEditorDay] && planEditorDraft[planEditorDay][k] && planEditorDraft[planEditorDay][k].enabled) {
          planEditorDraft[planEditorDay].startFirst = k;
          Sound.SFX.click();
          renderPlanEditorBody();
        }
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
    ['peMockDayOn', 'peRevOn', 'peRevCnt', 'peLisOn', 'peLisCnt', 'peReadOn', 'peReadCnt', 'peOutOn'].forEach(function (cid) {
      if ($(cid)) {
        $(cid).addEventListener('change', function () {
          readCurrentDayFormIntoDraft();
          renderPlanEditorBody();
        });
      }
    });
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

    if ($('downgradeFromExitBtn')) {
      $('downgradeFromExitBtn').addEventListener('click', function () {
        const res = Discipline.downgradeFullToMin10();
        if (!res.ok) { UI.showToast(res.error || '无法降级'); return; }
        if (res.bonusXp > 0) UI.awardCultivation(res.bonusXp, false);
        if (res.restoredHeldXp > 0) UI.awardCultivation(res.restoredHeldXp, false);
        if ($('focusExitDialog') && $('focusExitDialog').open) $('focusExitDialog').close();
        UI.showToast('已切为 10 分钟轻量保签模式，原有进度与修为已保留！');
        if (res.planCompleted) {
          leaveFocusChrome();
          renderDailyReportView(res.report);
        } else {
          UI.showToast('✓ 口语输出已完成（+' + totalXp + ' 修为），自动衔接下一项修行！');
          renderActiveDailyStage();
        }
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

  function renderMidnightCrossedBanner() {
    if ($('midnightCrossedBanner')) return;
    const host = $('stage');
    if (!host) return;
    const banner = document.createElement('div');
    banner.id = 'midnightCrossedBanner';
    banner.className = 'midnight-banner';
    banner.innerHTML =
      '<span>🌙 已跨过午夜 00:00，新的一天开始啦！当前界面不会静默切走，完成手头题目后可刷新开启今日新计划。</span>' +
      '<button type="button" class="primary-btn vocab-mini-btn" id="refreshNewDayPlanBtn">刷新进入今日计划</button>';
    host.insertBefore(banner, host.firstChild);
    if ($('refreshNewDayPlanBtn')) {
      $('refreshNewDayPlanBtn').addEventListener('click', function () {
        leaveFocusChrome();
        UI.renderTitle(true);
      });
    }
  }

  /* ==================== Focus Mode Entry, Pomodoro Loop & Segment Runner ==================== */
  function startFocusTicker() {
    stopFocusTimers();
    tickAccumSec = 0;
    focusTickerId = setInterval(function () {
      if (state.view !== 'daily') { stopFocusTimers(); return; }
      // Midnight / date-rollover guard: prompt gently instead of silently swapping todayPlan mid-question!
      const liveDate = Discipline.formatDateKey(new Date());
      if (activeSessionDate && liveDate !== activeSessionDate) {
        stopFocusTimers();
        renderMidnightCrossedBanner();
        return;
      }

      const plan = Discipline.getOrCreateTodayPlan(null, activeSessionDate || undefined);
      if (!plan || plan.completed) { stopFocusTimers(); return; }

      if (plan.pomoState === 'rest') {
        const res = Discipline.tickFocusSeconds(0, undefined, activeSessionDate || undefined);
        if (res.state === 'rest_finished') {
          Sound.SFX.heal();
          UI.showToast('5 分钟专注休息结束！已为你回到休息前的原题');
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
        const res = Discipline.tickFocusSeconds(toFlush, undefined, activeSessionDate || undefined);
        if (res.state === 'checkin_unlocked' && res.checkinUnlocked) {
          const totalUnlockXp = (res.bonusXp || 0) + (res.restoredHeldXp || 0);
          if (totalUnlockXp > 0) UI.awardCultivation(totalUnlockXp, false);
          Sound.SFX.victory();
          UI.showToast('有效专注时长已达标！自动补全今日打卡并解锁全额修为！');
          leaveFocusChrome();
          renderDailyReportView(res.report);
          return;
        }
        if (res.state === 'rest_started') {
          Sound.stopSpeech();
          Sound.SFX.heal();
          renderActiveDailyStage();
        }
      }
    }, 1000);
  }

  // Smooth Weighted Round-Robin using actual numeric adaptive weights (replaces hardcoded rank arrays!)
  function pickWeightedMode(bucketKey, weightsObj, fallbackModes) {
    const modes = Object.keys(weightsObj || {}).filter(function (m) { return Number(weightsObj[m]) > 0; });
    if (!modes.length) return fallbackModes[(dailySeenModesIdx++) % fallbackModes.length];
    const cur = weightedModeCursor[bucketKey] || (weightedModeCursor[bucketKey] = {});
    let totalW = 0;
    let bestMode = modes[0];
    let bestVal = -Infinity;
    modes.forEach(function (m) {
      const w = Number(weightsObj[m]) || 1;
      totalW += w;
      cur[m] = (Number(cur[m]) || 0) + w;
      if (cur[m] > bestVal) { bestVal = cur[m]; bestMode = m; }
    });
    cur[bestMode] -= totalW;
    return bestMode;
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
      const fallbackL = ['listening_dictation', 'listening_distractor', 'listening_map'];
      return pickWeightedMode('listening', adaptive && adaptive.listeningWeights, fallbackL);
    }
    if (seg.id === 'reading') {
      if (seg.focus && seg.focus !== 'mixed' && Engine.ROOM_META[seg.focus]) return seg.focus;
      const fallbackR = ['reading_tfng', 'reading_synonym', 'reading_heading', 'reading_summary'];
      return pickWeightedMode('reading', adaptive && adaptive.readingWeights, fallbackR);
    }
    return 'reading_tfng';
  }

  function openDailyFlow(modeOverride, replaceHistory, requestFs) {
    if (UI.isErrorTagGateBlocked && UI.isErrorTagGateBlocked('daily')) {
      if (state.view !== 'title' && !(UI.hasActiveUntaggedFeedback && UI.hasActiveUntaggedFeedback())) UI.renderTitle(true);
      return;
    }
    bindGlobalDailyDialogEvents();
    if (UI.cancelPendingAi) UI.cancelPendingAi();
    if (global.SpireVocabTrainer) global.SpireVocabTrainer.unmount();
    Sound.stopSpeech();
    UI.stopWaveAnim();
    UI.stopRoundTimer();
    if (global.SpireArena) global.SpireArena.detach();

    const plan = Discipline.markTodayPlanStarted(modeOverride);
    activeSessionDate = plan ? plan.date : Discipline.formatDateKey(new Date());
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
      const shortName = getShortSegLabel(s);
      const countText = s.doneCount + '/' + s.targetCount;
      if (s.completed) {
        return '<span class="focus-seg-pill done">✓ ' + Engine.escapeHtml(shortName) + ' ' + countText + '</span>';
      }
      if (idx === plan.activeSegmentIndex) {
        return '<span class="focus-seg-pill active" aria-current="step">▶ ' + Engine.escapeHtml(shortName) + ' ' + countText + '</span>';
      }
      return '<button type="button" class="focus-seg-pill is-switchable" data-switch-daily-seg="' + idx + '" title="点击切换先练「' + Engine.escapeHtml(shortName) + '」（当前进度保留）">' + Engine.escapeHtml(shortName) + ' ' + countText + '</button>';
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

  function switchDailySegment(targetIdx) {
    if (state.view !== 'daily') return { ok: false, error: '当前不在专注模式中' };
    if ((UI.hasActiveUntaggedFeedback && UI.hasActiveUntaggedFeedback()) || activeSrsVocabPendingTag) {
      UI.showToast('请先为当前错题选择 1 个错因标签，再切换其他段落！');
      return { ok: false, blockedByErrorTag: true };
    }
    const plan = Discipline.getOrCreateTodayPlan(null, activeSessionDate || undefined);
    if (!plan || plan.pomoState === 'rest') {
      UI.showToast('5 分钟强制呼吸休息进行中，休息结束后即可切换段落');
      return { ok: false, blockedByRest: true };
    }
    if (tickAccumSec > 0) {
      Discipline.tickFocusSeconds(tickAccumSec, undefined, activeSessionDate || undefined);
      tickAccumSec = 0;
    }
    if (UI.cancelPendingAi) UI.cancelPendingAi();
    Sound.stopSpeech();
    UI.stopWaveAnim();
    UI.stopRoundTimer();
    if (global.SpireWritingView && global.SpireWritingView.stopWritingTimers) {
      global.SpireWritingView.stopWritingTimers();
    }
    if (speakingTimerId) { clearInterval(speakingTimerId); speakingTimerId = null; }
    speakingRunning = false;
    if ($('dailyOutputTextarea')) {
      const checks = [];
      document.querySelectorAll('[data-output-check]').forEach(function (chk) {
        if (chk.checked) checks.push(Number(chk.getAttribute('data-output-check')));
      });
      Discipline.saveOutputDraft($('dailyOutputTextarea').value, checks, activeSessionDate || undefined);
    }
    if (global.SpireAnnotator && global.SpireAnnotator.closeOverlays) global.SpireAnnotator.closeOverlays();

    const res = Discipline.selectActiveSegment(targetIdx, activeSessionDate || undefined);
    if (!res || !res.ok) {
      UI.showToast((res && res.error) || '无法切换至该段落');
      return res || { ok: false };
    }
    Sound.SFX.click();
    state.combat = null;
    activeSrsVocabPendingTag = false;
    if (res.changed) {
      UI.showToast('已切换至「' + getShortSegLabel(res.segment) + '」，原段落进度已自动保留');
    }
    renderActiveDailyStage();
    return res;
  }

  function bindFocusBarEvents() {
    if ($('dailyExitFocusBtn')) {
      $('dailyExitFocusBtn').addEventListener('click', function () { requestExitFocus(); });
    }
    document.querySelectorAll('[data-switch-daily-seg]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchDailySegment(Number(btn.getAttribute('data-switch-daily-seg')));
      });
    });
  }

  function renderActiveDailyStage() {
    const plan = Discipline.getOrCreateTodayPlan(null, activeSessionDate || undefined);
    if (!plan) return;
    if (plan.completed) {
      leaveFocusChrome();
      renderDailyReportView();
      return;
    }

    // Check if forced 5-minute Pomodoro rest is active (persisted across refresh, NO skip button!)
    if (plan.pomoState === 'rest') {
      const check = Discipline.tickFocusSeconds(0, undefined, activeSessionDate || undefined);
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

    // Restore exact pre-rest question snapshot when returning from mandatory 5-minute Pomodoro rest!
    const snap = plan.activeQuestionSnapshot || null;
    if (snap && snap.kind === 'srs_vocab' && snap.word) {
      const existingCard = (global.SpireSRS && global.SpireSRS.getCard) ? global.SpireSRS.getCard(snap.cardId, plan.date) : null;
      renderInlineSrsVocabCard(plan, seg, existingCard || { id: snap.cardId, kind: 'vocab', word: snap.word, lapses: 1 });
      return;
    }

    // SM-2 Driven Review Queue: pulls urgent due mistakes & due wrong words first!
    let forcedSrsCard = null;
    let restoredSnapshot = (snap && snap.kind === 'combat') ? snap : null;
    if (!restoredSnapshot && (seg.id === 'review' || seg.id === 'min10') && global.SpireSRS && global.SpireSRS.getDueQueue) {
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

    const nextMode = restoredSnapshot ? restoredSnapshot.mode : (forcedSrsCard ? forcedSrsCard.mode : pickModeForDailySegment(seg));
    const readingQuickLink = seg.id === 'reading'
      ? '<div class="daily-timed-switch"><span>本段已按最弱阅读题型加权排序</span><button type="button" class="text-link-btn" id="dailySwitchTimedReadBtn">切换为 20 分钟整篇严格限时模练（交卷自动完成本段）→</button></div>'
      : '';
    const fastRushBanner = plan.fastRushPending
      ? '<div class="plan-scale-warn" style="margin-bottom:10px;">⏱ 题量已达成，但有效专注时长尚未满 ' + (plan.mode === 'min10' ? '8' : '35') + ' 分钟（当前 ' + Math.floor((plan.totalFocusSec || 0) / 60) + ' 分钟）。请继续精听或复习巩固，时长达标即自动补全打卡并解锁全额修为！</div>'
      : (plan.lowAccuracyPending
          ? '<div class="plan-scale-warn" style="margin-bottom:10px;">🎯 当前正确率低于 40%，暂未打卡。继续认真答对几题将正确率拉回 40% 以上即可自动打卡！</div>'
          : '');
    $('stage').innerHTML =
      '<div class="focus-stage-shell">' +
        buildFocusBarHtml(plan) +
        fastRushBanner +
        readingQuickLink +
        '<div id="combatBody" class="focus-desk-host"></div>' +
      '</div>';

    bindFocusBarEvents();
    if ($('dailySwitchTimedReadBtn') && UI.openTimedReading) {
      $('dailySwitchTimedReadBtn').addEventListener('click', function () {
        if (UI.isErrorTagGateBlocked && UI.isErrorTagGateBlocked('timed_reading')) return;
        leaveFocusChrome();
        UI.openTimedReading(false, { fromDaily: true });
      });
    }

    if (UI.mountDailyCombatQuestion) {
      UI.mountDailyCombatQuestion(nextMode, seg, forcedSrsCard, restoredSnapshot);
    }
  }

  function renderInlineSrsVocabCard(plan, seg, srsCard) {
    Sound.stopSpeech();
    UI.stopRoundTimer();
    state.combat = null;
    const word = String(srsCard.word || srsCard.itemId || '').trim();
    const key = word.toLowerCase();
    let retries = 0;
    let usedSlow = false;
    let usedFlashHint = false;
    let solved = false;
    let pendingVocabAttemptId = '';
    let vocabTagPicked = false;
    activeSrsVocabPendingTag = false;
    const cardStartedAt = Date.now();
    if (Discipline.saveActiveQuestionSnapshot) {
      Discipline.saveActiveQuestionSnapshot({ kind: 'srs_vocab', cardId: srsCard.id, word: word }, plan.date);
    }

    $('stage').innerHTML =
      '<div class="focus-stage-shell">' +
        buildFocusBarHtml(plan) +
        '<section class="encounter-desk">' +
          '<div class="encounter-head"><h2>SM-2 到期错词高频复习 · 听音拼写</h2><span class="encounter-sub">已错 ' + (srsCard.lapses || 1) + ' 次 · 易错词高频优先</span></div>' +
          '<div class="audio-console">' +
            '<button type="button" class="primary-btn" id="srsVocabPlayBtn">▶ 播报单词</button>' +
            '<button type="button" class="ghost-btn" id="srsVocabSlowBtn">0.75× 慢读 (×0.5)</button>' +
            '<span class="muted-note">共 ' + word.length + ' 个字母（拼错闪现提示 2 秒，修为按辅助项折算）</span>' +
          '</div>' +
          '<div id="srsVocabFlash" class="vocab-flash-box" hidden></div>' +
          '<form class="vocab-form" id="srsVocabForm" autocomplete="off">' +
            '<input type="text" id="srsVocabInput" class="vocab-input" placeholder="听音拼写该易错词，按 Enter 校验…" autocomplete="off" spellcheck="false">' +
            '<button type="submit" class="primary-btn vocab-submit-btn">确认拼写</button>' +
          '</form>' +
        '</section>' +
      '</div>';

    bindFocusBarEvents();
    if ($('srsVocabPlayBtn')) $('srsVocabPlayBtn').addEventListener('click', function () { Sound.speakText(word, { rate: 0.94 }); });
    if ($('srsVocabSlowBtn')) $('srsVocabSlowBtn').addEventListener('click', function () { usedSlow = true; Sound.speakText(word, { rate: 0.75 }); });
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
          usedFlashHint = true;
          Sound.SFX.hurt();
          if (global.SpireSRS) global.SpireSRS.recordReview(srsCard.id, { kind: 'vocab', word: word, correct: false, errorType: 'spelling_err', trapBoost: true, date: plan.date });
          if (!pendingVocabAttemptId && Engine.addPendingErrorTag) {
            pendingVocabAttemptId = 'srs_vocab_' + key + '_' + Date.now().toString(36);
            activeSrsVocabPendingTag = true;
            Engine.addPendingErrorTag({
              attemptId: pendingVocabAttemptId,
              mode: 'listening_dictation',
              itemId: 'vocab:' + key,
              label: 'SM-2 错词听写：' + word,
              userAnswer: typed,
              correctAnswer: word
            });
          }
          if (box) {
            box.hidden = false;
            box.className = 'vocab-flash-box is-wrong visible';
            box.innerHTML = '<div class="vocab-flash-head"><span class="vocab-flash-badge">拼写有误 · 瞬时提示（2 秒后消失 · 触发提示折算）</span></div><div class="vocab-flash-word">' + Engine.escapeHtml(word) + '</div>';
            setTimeout(function () { if (box && !solved) box.hidden = true; }, 2000);
          }
          if (inp) { inp.value = ''; inp.focus(); }
          return;
        }
        solved = true;
        const clean = retries === 0;
        const elapsedMs = Math.max(500, Date.now() - cardStartedAt);
        const srsRes = global.SpireSRS ? global.SpireSRS.recordReview(srsCard.id, {
          kind: 'vocab', word: word, correct: true, hadRetries: !clean, usedHint: usedFlashHint,
          fastClean: clean && !usedSlow && elapsedMs <= 7000, errorType: 'spelling_err', date: plan.date
        }) : null;
        // Apply full anti-farm reward evaluation (slow playback / flash hint / already mastered discounts!)
        const rf = Discipline.evaluateReward({
          itemKey: 'vocab:' + key,
          correct: true,
          usedSlow: usedSlow,
          usedHint: usedFlashHint,
          date: plan.date,
          commit: true
        });
        const xp = Math.round((clean ? 6 : 3) * rf.factor);
        if (xp > 0) UI.awardCultivation(xp, false);
        Sound.SFX.hit(2);
        const step = handleDailyQuestionResolved({ correct: clean, xpGain: xp, countsForDaily: rf.countsForDaily !== false });
        if (box) {
          box.hidden = false;
          box.className = 'vocab-flash-box is-ok visible';
          const needCauseTag = Boolean(!clean && pendingVocabAttemptId && !vocabTagPicked);
          const tagRowHtml = needCauseTag
            ? '<div style="margin-top:8px;"><span class="muted-note">必选错因标注：</span>' +
                '<button type="button" class="error-tag-chip" data-srs-vtag="missed_audio">没听清</button> ' +
                '<button type="button" class="error-tag-chip" data-srs-vtag="spelling_err">拼写错</button>' +
              '</div>'
            : '';
          box.innerHTML = '<div class="vocab-flash-head"><span class="vocab-flash-badge ok">✓ 拼写正确 · +' + xp + ' 修为' + (rf.reason ? ('（' + Engine.escapeHtml(rf.reason) + '）') : '') + (srsRes ? (' · SM-2 ' + srsRes.nextIntervalDays + ' 天后复测') : '') + '</span></div>' +
            '<div class="vocab-flash-word ok">' + Engine.escapeHtml(word) + '</div>' +
            tagRowHtml +
            '<div style="margin-top:10px;"><button type="button" class="primary-btn" id="srsVocabNextBtn"' + (needCauseTag ? ' disabled' : '') + '>' + (needCauseTag ? '请先标注错因（没听清 / 拼写错）' : (step && step.planCompleted ? '查看今日战报 ✓' : '继续下一题 →')) + '</button></div>';
          box.querySelectorAll('[data-srs-vtag]').forEach(function (b) {
            b.addEventListener('click', function () {
              const tid = b.getAttribute('data-srs-vtag');
              vocabTagPicked = true;
              activeSrsVocabPendingTag = false;
              if (pendingVocabAttemptId) Engine.tagAttemptError(pendingVocabAttemptId, tid);
              if (global.SpireSRS) global.SpireSRS.updateCardErrorType(srsCard.id, tid, plan.date);
              box.querySelectorAll('[data-srs-vtag]').forEach(function (x) { x.classList.toggle('active', x === b); });
              if ($('srsVocabNextBtn')) {
                $('srsVocabNextBtn').disabled = false;
                $('srsVocabNextBtn').textContent = step && step.planCompleted ? '查看今日战报 ✓' : '继续下一题 →';
              }
            });
          });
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
    // Phase 3: Writing runs full Writing loop; 'both' runs Writing first, then Speaking (BOTH must finish!)
    const needWritingFirst = seg.outputKind === 'writing' || (seg.outputKind === 'both' && !seg.writingDone);
    if (needWritingFirst && UI.mountDailyWriting) {
      $('stage').innerHTML =
        '<div class="focus-stage-shell">' +
          buildFocusBarHtml(plan) +
          (seg.outputKind === 'both' ? '<div class="daily-encourage-note" style="margin-bottom:10px;">写口双练（第 1/2 步：限时写作与强制重修）——完成后自动进入口语 Part 2/3 训练。</div>' : '') +
          '<div id="dailyWritingHost"></div>' +
        '</div>';
      bindFocusBarEvents();
      UI.mountDailyWriting($('dailyWritingHost'), plan, seg);
      return;
    }

    const promptObj = Discipline.getOutputPrompt('speaking', seg.outputKind === 'speaking' ? seg.promptId : '', plan.date);
    const isBoth = seg.outputKind === 'both';
    const draft = seg.draftText || '';
    const checkedSet = new Set(seg.checkedRubric || []);
    const nonSpaceChars = draft.replace(/\s+/g, '').length;
    const reqChecks = (promptObj.checklist || []).length || 4;

    const checklistHtml = (promptObj.checklist || []).map(function (item, idx) {
      return '<label class="switch-row output-check-row">' +
        '<input type="checkbox" data-output-check="' + idx + '"' + (checkedSet.has(idx) ? ' checked' : '') + '>' +
        '<span>' + Engine.escapeHtml(item) + '</span>' +
      '</label>';
    }).join('');

    const speakTimerHtml =
      '<div class="speaking-timer-bar">' +
        '<span>Part 2 连续口述 2 分钟计时：<strong id="speakingPart2Clock">' + formatMmSs(speakingSecLeft) + '</strong></span>' +
        '<button type="button" class="ghost-btn" id="toggleSpeakTimerBtn">开始 2 分钟计时</button>' +
        '<button type="button" class="ghost-btn" id="resetSpeakTimerBtn">重置</button>' +
      '</div>';

    const hasOtherUnfinished = plan.segments.some(function (s, idx) { return idx !== plan.activeSegmentIndex && !s.completed; });
    const completeBtnLabel = hasOtherUnfinished ? '完成口语输出，继续下一项修行 →' : '完成口语输出，生成今日战报 →';

    $('stage').innerHTML =
      '<div class="focus-stage-shell">' +
        buildFocusBarHtml(plan) +
        (isBoth ? '<div class="daily-encourage-note" style="margin-bottom:10px;">✓ 写口双练第 1/2 步写作重修已完成！现在完成第 2/2 步口语输出即可打卡。</div>' : '') +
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
              '<label class="field-label" for="dailyOutputTextarea">口语提纲与复盘要点（至少 80 字 · 本地自动保存）</label>' +
              '<span class="muted-note" id="outputWordCountText">有效字数：' + nonSpaceChars + ' / 至少 80 字</span>' +
            '</div>' +
            '<textarea id="dailyOutputTextarea" class="text-input output-textarea" rows="9" placeholder="先写下 Part 2 四个要点的关键词提纲与 Part 3 观点例子（至少 80 字），按下上方 2 分钟计时器大声开口说出，说完记录卡顿与优化表达…">' + Engine.escapeHtml(draft) + '</textarea>' +
          '</div>' +
          '<div class="output-rubric-box">' +
            '<h3>完成后 6.5 分自检清单（须全部完成并勾选 ' + reqChecks + '/' + reqChecks + ' 项）</h3>' +
            checklistHtml +
          '</div>' +
          '<div class="output-actions-row">' +
            '<button type="button" class="primary-btn" id="completeOutputSegBtn">' + Engine.escapeHtml(completeBtnLabel) + '</button>' +
          '</div>' +
        '</section>' +
      '</div>';

    bindFocusBarEvents();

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
        const chars = ta.value.replace(/\s+/g, '').length;
        if ($('outputWordCountText')) {
          $('outputWordCountText').textContent = '有效字数：' + chars + ' / 至少 80 字';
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
        const res = Discipline.completeOutputSegment(ta ? ta.value : '', collectChecks(), activeSessionDate || undefined);
        if (!res.ok) {
          UI.showToast(res.error || '请先完成真实输出与全部自检清单');
          return;
        }
        const totalXp = (res.outputXp || 0) + (res.bonusXp || 0) + (res.restoredHeldXp || 0);
        if (totalXp > 0) UI.awardCultivation(totalXp, false);
        Sound.SFX.victory();
        if (res.planCompleted) {
          leaveFocusChrome();
          renderDailyReportView(res.report);
        } else if (res.fastRushPending) {
          const remMin = Math.max(1, Math.ceil((res.fastRushRemainingSec || 60) / 60));
          UI.showToast('本段已完成！还差约 ' + remMin + ' 分钟有效专注满门槛后自动补打卡（已保留半数题目修为）');
          renderActiveDailyStage();
        } else {
          UI.showToast('✓ 口语输出已完成（+' + totalXp + ' 修为），自动衔接下一项修行！');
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
      countsForDaily: info ? info.countsForDaily !== false : true,
      date: activeSessionDate || undefined
    });
    const totalGrant = (res.bonusXp || 0) + (res.restoredHeldXp || 0);
    if (totalGrant > 0) {
      UI.awardCultivation(totalGrant, false);
    }
    if (res.lowAccuracyPending) {
      UI.showToast('当前正确率仅 ' + (res.accuracyPct || 0) + '%（需 ≥40% 才计有效打卡），请继续巩固答对几题！');
    } else if (res.clockRollbackBlocked) {
      UI.showToast('检测到系统日期回拨至历史日期，不予重复结算历史打卡。');
    } else if (res.fastRushPending) {
      const remMin = Math.max(1, Math.ceil((res.fastRushRemainingSec || 60) / 60));
      UI.showToast('题量已完，但有效专注还差约 ' + remMin + ' 分钟（暂不打卡，已保留题目修为的一半；继续专注即可自动打卡）');
    }
    return res;
  }

  function handleDailyAdvance() {
    if (state.view !== 'daily') return;
    const plan = Discipline.getOrCreateTodayPlan(null, activeSessionDate || undefined);
    if (plan && plan.completed) {
      leaveFocusChrome();
      renderDailyReportView();
      return;
    }
    renderActiveDailyStage();
  }

  function requestExitFocus() {
    // Mandatory Error-Cause Closure: do NOT let user escape untagged wrong feedback by exiting Focus Mode!
    if (state.combat && state.combat.turnResolved && state.combat.feedback && !state.combat.feedback.ok && state.combat.feedback.attemptId && !state.combat.feedback.selectedErrorTag) {
      UI.showToast('请先点击 1 个错因标签完成本题复盘，再退出专注模式！');
      return;
    }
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
    const curPlan = Discipline.getOrCreateTodayPlan(null, activeSessionDate || undefined);
    if ($('downgradeFromExitBtn')) {
      const canDowngrade = Boolean(curPlan && !curPlan.completed && curPlan.mode === 'full' && !curPlan.segments.some(function (s) { return s.id === 'mock'; }));
      $('downgradeFromExitBtn').hidden = !canDowngrade;
    }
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

    const upgradeHtml = (rep.completed && rep.mode === 'min10')
      ? '<button type="button" class="ghost-btn" id="reportUpgradeFullBtn">状态正好！升级为完整今日修行 →</button>'
      : '';

    const leadCopy = !rep.completed
      ? (rep.fastRushPending
          ? '今日题量已完成，但有效专注时长未满打卡门槛（尚未打卡，已保留题目修为的一半），继续专注补足时长即可自动打卡！'
          : '今日修行进行中（当前进度 ' + rep.completedSegments + '/' + rep.totalSegments + ' 段，尚未达标打卡）。')
      : (rep.mode === 'min10'
          ? '已达成 10 分钟最小起步打卡，成功稳住连续节奏！'
          : '今日全部修行段落已完成，稳步向雅思 6.5（小分 ≥ 6.0）迈进。');

    const cloudOn = Boolean(global.SpireTelemetry && global.SpireTelemetry.isCloudEnabled && global.SpireTelemetry.isCloudEnabled());
    const privacyNote = cloudOn
      ? '战报、作文与中断复盘仅保存在本机浏览器；匿名做题指标已按你的同意同步至云端（可随时在「错题与报告」关闭或删除）。'
      : '战报、作文与中断复盘仅保存在本机浏览器；当前已关闭云端统计，所有数据均留在本地。';

    $('stage').innerHTML =
      '<div class="room-center"><section class="room-sheet daily-report-card">' +
        '<h2>' + (rep.completed ? '今日修行战报' : '今日修行进度（未打卡）') + ' · ' + Engine.escapeHtml(rep.date + ' ' + rep.weekdayLabel) + '</h2>' +
        '<p class="room-lead">' + Engine.escapeHtml(leadCopy) + '</p>' +
        '<div class="summary-stats">' +
          '<div><div class="sum-stat-label">今日专注时长</div><div class="sum-stat-val">' + rep.focusMin + ' 分钟</div></div>' +
          '<div><div class="sum-stat-label">有效题量 / 正确率</div><div class="sum-stat-val">' + rep.answered + ' 题 · ' + rep.accuracyPct + '%</div></div>' +
          '<div><div class="sum-stat-label">连续打卡天数</div><div class="sum-stat-val">第 ' + streak.currentDays + ' 天</div></div>' +
          '<div><div class="sum-stat-label">本周完成率</div><div class="sum-stat-val">' + streak.weekDone + '/' + streak.weekDaysElapsed + ' 天（' + streak.weekRatePct + '%）</div></div>' +
        '</div>' +
        '<div class="report-detail-box">' +
          '<div><strong>今日错因聚焦：</strong>' + errSummary + '</div>' +
          (rep.writingOfflineEstimate != null ? ('<div><strong>最近写作估算：</strong>离线估算 Band ' + rep.writingOfflineEstimate.toFixed(1) + '（封顶 6.0，不计入正式写作水平）</div>') : '') +
          '<div><strong>距 6.5 目标差距：</strong>' + Engine.escapeHtml(rep.goalGapText) + '</div>' +
          '<div class="muted-note" style="margin-top:6px;">' + Engine.escapeHtml(privacyNote) + '</div>' +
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
    startDailyFromSegment: startDailyFromSegment,
    switchDailySegment: switchDailySegment,
    renderActiveDailyStage: renderActiveDailyStage,
    pickModeForDailySegment: pickModeForDailySegment,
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
