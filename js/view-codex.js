(function (global) {
  'use strict';

  const UI = global.SpireUI;
  const API = global.SpireAPI;
  const Engine = global.SpireEngine;
  if (!UI) return;

  const $ = UI.$;
  const state = UI.state;

  function openCodexDialog(initialTab) {
    if (initialTab && ['nemesis', 'paraphrases', 'analytics'].includes(initialTab)) {
      state.codexTab = initialTab;
    }
    renderCodexContent();
    const dlg = $('codexDialog');
    if (dlg && !dlg.open) {
      if (UI.pushModalHistory) UI.pushModalHistory('codexDialog');
      dlg.showModal();
    }
  }

  function renderCodexContent() {
    document.querySelectorAll('[data-codex-tab]').forEach(function (b) {
      const act = b.getAttribute('data-codex-tab') === state.codexTab;
      b.classList.toggle('active', act);
      b.setAttribute('aria-selected', String(act));
    });
    const meta = Engine.loadMeta();
    const box = $('codexContent');
    if (state.codexTab === 'nemesis') {
      if (!meta.nemesisPool.length) {
        box.innerHTML = '<p class="muted-note">错题本当前为空。答错的听读题目会自动录入并接入 SM-2 间隔重复队列，易错拼写与听力题自动提高复现频率。</p>';
        return;
      }
      const seq = meta.reviewSeq || 0;
      const todayKey = global.SpireSRS ? global.SpireSRS.formatDateKey(new Date()) : '';
      box.innerHTML = '<table class="codex-table"><thead><tr><th>题型</th><th>考点 / 出处</th><th>误答 → 真解</th><th>SM-2 排期 / 待斩</th><th>精听闭环</th></tr></thead><tbody>' +
        meta.nemesisPool.map(function (m) {
          const ml = (Engine.ROOM_META[m.mode] && Engine.ROOM_META[m.mode].label) || m.mode;
          const srsCard = global.SpireSRS ? global.SpireSRS.getCard(m.key, todayKey) : null;
          let statusLabel = !(typeof m.dueAfterSeq === 'number' && seq < m.dueAfterSeq) ? '已到期可复试' : ('间隔 ' + (m.dueAfterSeq - seq) + ' 境后重现');
          if (srsCard) {
            statusLabel = srsCard.dueDate <= todayKey
              ? ('SM-2 今日到期' + (srsCard.trapBoost ? '·高频' : ''))
              : ('SM-2 ' + srsCard.dueDate + ' 复测（间隔' + srsCard.intervalDays + '天）');
          }
          const isListen = String(m.mode || '').startsWith('listening');
          const listenAct = (isListen && UI.openIntensiveListening)
            ? '<button type="button" class="ghost-btn vocab-mini-btn" data-codex-listen-key="' + Engine.escapeHtml(m.key) + '">🎧 精听原声</button>'
            : '<span class="muted-note">-</span>';
          const aiTag = m.snapshot ? ' · AI题' : '';
          return '<tr><td>' + Engine.escapeHtml(ml + aiTag) + '</td><td>' + Engine.escapeHtml(m.trap || m.label) + '</td><td>' + Engine.escapeHtml(m.lastUserAnswer || '-') + ' → <strong>' + Engine.escapeHtml(m.correctAnswer) + '</strong></td><td>' + Engine.escapeHtml(statusLabel) + '（余 ' + m.hitsRemaining + ' 次）</td><td>' + listenAct + '</td></tr>';
        }).join('') + '</tbody></table>';
      box.querySelectorAll('[data-codex-listen-key]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const key = btn.getAttribute('data-codex-listen-key');
          const m = meta.nemesisPool.find(function (x) { return x.key === key; });
          if (!m) return;
          const resolved = Engine.resolveBankItem ? Engine.resolveBankItem(m.mode, m.itemId, m.parentId, m.subIndex) : null;
          if (resolved && UI.openIntensiveListening) {
            UI.openIntensiveListening(resolved, m.subIndex || 0);
          } else {
            UI.showToast('未找到该题原声数据');
          }
        });
      });
    } else if (state.codexTab === 'analytics') {
      const s = Engine.getAnalyticsSummary();
      const cal = s.bandCalibration || { sampleCount: 0, listeningOffset: 0, readingOffset: 0 };
      const calTag = cal.sampleCount > 0 ? ('已模考校准 ×' + cal.sampleCount) : '未模考校准';
      const fmtCalBand = function (b) { return (b && /^\d\.\d$/.test(b)) ? ('B' + b) : '样本不足'; };
      const kpiHtml =
        '<div class="analytics-kpi-grid">' +
          '<div class="analytics-kpi"><div class="analytics-kpi-label">听力 Elo / 预估 Band</div><div class="analytics-kpi-val">' + s.listeningElo + ' · ' + Engine.escapeHtml(fmtCalBand(s.listeningCalibratedBand)) + '</div><div class="analytics-kpi-sub">综合估分 ' + Engine.escapeHtml(s.listeningBand) + ' · 均时 ' + s.listeningAvgSec + 's</div></div>' +
          '<div class="analytics-kpi"><div class="analytics-kpi-label">阅读 Elo / 预估 Band</div><div class="analytics-kpi-val">' + s.readingElo + ' · ' + Engine.escapeHtml(fmtCalBand(s.readingCalibratedBand)) + '</div><div class="analytics-kpi-sub">综合估分 ' + Engine.escapeHtml(s.readingBand) + ' · 均时 ' + s.readingAvgSec + 's</div></div>' +
          '<div class="analytics-kpi"><div class="analytics-kpi-label">模考校准状态</div><div class="analytics-kpi-val">' + Engine.escapeHtml(calTag) + '</div><div class="analytics-kpi-sub">累计日志 ' + s.totalAttempts + ' 条 · 已校 ' + s.calibratedItems + ' 题</div></div>' +
          '<div class="analytics-kpi"><div class="analytics-kpi-label">超时作答占比</div><div class="analytics-kpi-val">' + s.overtimeRate + '%</div><div class="analytics-kpi-sub">支持导出 CSV / JSON 复盘</div></div>' +
        '</div>';
      const chartsHtml = global.SpireCharts ? global.SpireCharts.buildDiagnosticMarkup(s) : '';

      // Phase 2 Mock Calibration & 20-Min Timed Reading + Phase 3 Writing Curve Card
      const lastMock = (s.mockHistory && s.mockHistory[0]) || null;
      const lastTimedR = (s.timedReadingHistory && s.timedReadingHistory[0]) || null;
      const wSum = (global.SpireWriting && global.SpireWriting.getSummary) ? global.SpireWriting.getSummary() : null;
      const examCalCardHtml =
        '<div class="weakness-report-card">' +
          '<div class="diag-card-head">' +
            '<h3>整套模考校准 · 20 分钟阅读限时 · 写作重修进度</h3>' +
            '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
              '<button type="button" class="ghost-btn vocab-mini-btn" id="codexLaunchMockBtn">整套限时模考</button>' +
              '<button type="button" class="ghost-btn vocab-mini-btn" id="codexLaunchTimedReadBtn">20 分钟阅读</button>' +
              '<button type="button" class="ghost-btn vocab-mini-btn" id="codexLaunchWritingBtn">写作版本与曲线</button>' +
            '</div>' +
          '</div>' +
          '<div class="ab-metrics cols-4" style="margin-top:8px;">' +
            '<div><span>最近模考成绩</span><strong>' + (lastMock ? ('L ' + lastMock.listeningBand.toFixed(1) + ' / R ' + lastMock.readingBand.toFixed(1)) : '暂无模考') + '</strong></div>' +
            '<div><span>Elo→Band 偏置</span><strong>' + (cal.sampleCount > 0 ? ('L ' + (cal.listeningOffset >= 0 ? '+' : '') + cal.listeningOffset + ' / R ' + (cal.readingOffset >= 0 ? '+' : '') + cal.readingOffset) : '待模考校准') + '</strong></div>' +
            '<div><span>最近 20 分阅读</span><strong>' + (lastTimedR ? (Math.round((lastTimedR.correct / Math.max(1, lastTimedR.total)) * 100) + '% · ' + Math.round(lastTimedR.elapsedSec / 60) + '分') : '暂无记录') + '</strong></div>' +
            '<div><span>写作重修 Band</span><strong>' + (wSum && wSum.latestBand ? ((wSum.latestSource === 'ai' ? 'Band ' : '离线估算 ') + wSum.latestBand.toFixed(1) + ' (' + wSum.totalEssays + '篇)') : '待首篇重修') + '</strong></div>' +
          '</div>' +
        '</div>';

      // A/B Cognitive Load Comparison Card (Roguelike vs Focus)
      const ab = s.abComparison || { roguelike: { count: 0 }, focus: { count: 0 } };
      const renderCohortCard = function (coh, badgeCls, icon) {
        const has = coh.count > 0;
        return '<div class="ab-cohort-col ' + badgeCls + '">' +
          '<div class="ab-cohort-title">' + icon + ' ' + Engine.escapeHtml(coh.label) + ' <span class="ab-n">N = ' + coh.count + '</span></div>' +
          '<div class="ab-metrics">' +
            '<div><span>正确率</span><strong>' + (has ? (coh.accuracy + '%') : '待采样') + '</strong></div>' +
            '<div><span>平均耗时</span><strong>' + (has ? (coh.avgSec + 's') : '-') + '</strong></div>' +
            '<div><span>超时占比</span><strong>' + (has ? (coh.overtimeRate + '%') : '-') + '</strong></div>' +
          '</div>' +
        '</div>';
      };
      let abDeltaNote = '分别体验「5 关闯关」与「自由直练」后，可在此对比两种练习方式下的正确率与作答速度。';
      if (ab.roguelike.count > 0 && ab.focus.count > 0) {
        const accDiff = ab.roguelike.accuracy - ab.focus.accuracy;
        const secDiff = Number((ab.roguelike.avgSec - ab.focus.avgSec).toFixed(1));
        abDeltaNote = '模式对比差值（5 关闯关 − 自由直练）：正确率 ' + (accDiff >= 0 ? '+' : '') + accDiff + '% · 均时 ' + (secDiff >= 0 ? '+' : '') + secDiff + 's。';
      }
      const abHtml =
        '<div class="ab-compare-card">' +
          '<div class="diag-card-head"><h3>练习模式对比（5 关闯关 vs 自由直练）</h3><span class="muted-note">自动按模式归档统计</span></div>' +
          '<div class="ab-cohort-grid">' +
            renderCohortCard(ab.roguelike, 'mode-rogue', '🏔') +
            renderCohortCard(ab.focus, 'mode-focus', '🎯') +
          '</div>' +
          '<div class="ab-delta-note">' + Engine.escapeHtml(abDeltaNote) + '</div>' +
        '</div>';

      // Metacognitive Error-Attribution & Personal Weakness Report Card
      const er = s.errorReport || { milestoneTarget: 30, totalAttempts: 0, progressPct: 0, taggedCount: 0, unlocked: false, ranking: [], summaryText: '' };
      const coreRank = s.coreCauseRanking || [];
      const coreBarsHtml = coreRank.length
        ? '<div class="error-rank-list" style="margin-top:10px;">' + coreRank.map(function (rk) {
            return '<div class="error-rank-item">' +
              '<div class="error-rank-top"><strong>' + Engine.escapeHtml(rk.label) + '</strong><span>' + rk.count + ' 次（' + rk.sharePct + '%）</span></div>' +
              '<div class="error-rank-track"><div class="error-rank-fill" style="width:' + Math.max(8, rk.sharePct) + '%"></div></div>' +
              '<div class="error-rank-advice">' + Engine.escapeHtml(rk.advice) + '</div>' +
            '</div>';
          }).join('') + '</div>'
        : '<p class="muted-note" style="margin:8px 0 0;">尚无已标注错因：每道错题必选 6 大核心错因，系统将按此自动调整明日任务流配比。</p>';

      const adaptiveNoteHtml = s.adaptivePlan
        ? '<div class="daily-encourage-note" style="margin-top:10px;"><strong>明日任务流智能配比：</strong>' + Engine.escapeHtml(s.adaptivePlan.summaryText) + '</div>'
        : '';

      const reportHtml =
        '<div class="weakness-report-card">' +
          '<div class="diag-card-head">' +
            '<h3>六大核心错因聚合与明日自适应配比</h3>' +
            '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
              '<span class="report-status-pill ' + (er.unlocked ? 'unlocked' : '') + '">' + (er.unlocked ? '✓ 完整诊断已解锁' : ('积累进度 ' + er.totalAttempts + '/' + er.milestoneTarget + ' 题 · 实时初诊')) + '</span>' +
              '<button type="button" class="ghost-btn vocab-mini-btn" id="copyWeaknessReportBtn">复制诊断报告 MD</button>' +
            '</div>' +
          '</div>' +
          '<div class="error-milestone-bar"><div class="error-milestone-fill" style="width:' + er.progressPct + '%"></div></div>' +
          '<div class="diag-rx-box" style="margin-top:10px;"><strong>错因诊断结论（已标注 ' + er.taggedCount + ' / ' + er.totalWrong + ' 错题）：</strong>' + Engine.escapeHtml(er.summaryText) + '</div>' +
          adaptiveNoteHtml +
          coreBarsHtml +
        '</div>';

      const tableHtml = s.recentLogs.length
        ? '<table class="codex-table" style="margin-top:14px;"><thead><tr><th>模式</th><th>题型</th><th>题目出处</th><th>结果</th><th>耗时</th><th>技能/子 Elo</th><th>错因自检</th></tr></thead><tbody>' +
          s.recentLogs.map(function (r) {
            const ml = (Engine.ROOM_META[r.mode] && Engine.ROOM_META[r.mode].short) || r.mode;
            const pmShort = r.playMode === 'focus' ? '自由直练' : '5关闯关';
            const delta = r.playerEloAfter - r.playerEloBefore;
            const sign = delta >= 0 ? '+' : '';
            const subAfter = typeof r.subEloAfter === 'number' ? r.subEloAfter : '-';
            const tagObj = r.errorTag ? Engine.getErrorTagById(r.errorTag) : null;
            const tagCell = tagObj ? ('<span class="log-err-tag">' + Engine.escapeHtml(tagObj.label) + '</span>') : (r.correct ? '-' : '<span class="muted-note">未标注</span>');
            return '<tr><td>' + pmShort + '</td><td>' + Engine.escapeHtml(ml) + '</td><td>' + Engine.escapeHtml(r.sourceTag || r.itemId) + '</td><td>' + (r.correct ? '<strong style="color:var(--jade-bright);">✓ 对</strong>' : '<strong style="color:var(--cinnabar);">✕ 错</strong>') + '</td><td>' + (r.timeMs / 1000).toFixed(1) + 's' + (r.overtime ? ' (超时)' : '') + '</td><td>' + r.playerEloAfter + ' (' + sign + delta + ') / ' + subAfter + '</td><td>' + tagCell + '</td></tr>';
          }).join('') + '</tbody></table>'
        : '<p class="muted-note" style="margin-top:10px;">完成任意一道听力或阅读题目后，系统将记录精确耗时（毫秒）、正误、模式（肉鸽/清心）、错因自检及玩家↔题目双向 Elo。</p>';
      // Cloud Telemetry / Participant Experiment Identity, Consent & Deletion Card
      let telemetryHtml = '';
      if (global.SpireTelemetry) {
        const ts = global.SpireTelemetry.getStatus();
        const badgeText = !ts.configured
          ? '💾 仅本地存储（未配置云端上报）'
          : (ts.enabled
            ? ('☁ 已开启匿名上报（' + (ts.provider === 'supabase' ? 'Supabase' : 'Cloudflare D1') + ' · 已同步 ' + ts.syncedCount + ' · 待传 ' + ts.pendingCount + '）')
            : '🔒 已关闭云端上报（数据仅保存在你的浏览器本地）');
        const adminExportBtn = (ts.enabled && ts.provider === 'worker')
          ? '<button type="button" class="ghost-btn vocab-mini-btn" id="cloudAdminExportBtn">导师导出全班 CSV</button>'
          : '';
        const consentControlHtml = ts.configured
          ? '<div class="telemetry-privacy-row">' +
              '<label class="switch-row" style="margin:0;">' +
                '<input type="checkbox" id="telemetryConsentToggle"' + (ts.enabled ? ' checked' : '') + '>' +
                '<span>允许匿名上传做题指标（仅编号/题型/对错/耗时/能力分，绝不上传原答案与 API Key）</span>' +
              '</label>' +
              '<button type="button" class="ghost-btn vocab-mini-btn danger-btn" id="deleteCloudDataBtn">删除我的云端数据</button>' +
            '</div>'
          : '';
        telemetryHtml =
          '<div class="telemetry-strip-card">' +
            '<div class="telemetry-strip-top">' +
              '<div><strong>🔬 课题实验编号：<code>' + Engine.escapeHtml(ts.participant.id) + '</code></strong><span class="muted-note" style="margin-left:8px;">' + Engine.escapeHtml(badgeText) + '</span></div>' +
              '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
                (ts.enabled ? '<button type="button" class="ghost-btn vocab-mini-btn" id="cloudSyncNowBtn">立即同步</button>' : '') +
                adminExportBtn +
              '</div>' +
            '</div>' +
            consentControlHtml +
            '<div class="telemetry-alias-row">' +
              '<input type="text" id="participantAliasInput" class="text-input telemetry-alias-input" maxlength="32" value="' + Engine.escapeHtml(ts.participant.alias || '') + '" placeholder="可选：填写班级/匿名代号（如 23英语1班-08，方便课题分组统计）">' +
              '<button type="button" class="ghost-btn vocab-mini-btn" id="saveParticipantAliasBtn">保存代号</button>' +
            '</div>' +
          '</div>';
      }

      // Local-Only Weekly Self-Discipline & Interruption Review Card
      let disciplineHtml = '';
      if (global.SpireDiscipline) {
        const wr = global.SpireDiscipline.getWeeklyReview();
        const intBars = wr.totalInterruptions7d > 0
          ? '<div class="error-rank-list" style="margin-top:10px;">' + wr.reasonBreakdown.filter(function (x) { return x.count > 0; }).map(function (rk) {
              return '<div class="error-rank-item">' +
                '<div class="error-rank-top"><strong>' + Engine.escapeHtml(rk.label) + '</strong><span>' + rk.count + ' 次（' + rk.sharePct + '%）</span></div>' +
                '<div class="error-rank-track"><div class="error-rank-fill" style="width:' + Math.max(8, rk.sharePct) + '%"></div></div>' +
              '</div>';
            }).join('') + '</div>'
          : '<p class="muted-note" style="margin:8px 0 0;">近 7 天暂无中途退出记录，专注状态很稳！</p>';
        disciplineHtml =
          '<div class="weakness-report-card">' +
            '<div class="diag-card-head">' +
              '<h3>每周自律与中断原因复盘（纯本地）</h3>' +
              '<button type="button" class="ghost-btn vocab-mini-btn" id="codexOpenDailyReportBtn">查看今日战报</button>' +
            '</div>' +
            '<div class="ab-metrics cols-4" style="margin-top:6px;">' +
              '<div><span>连续打卡</span><strong>' + wr.streak.currentDays + ' 天</strong></div>' +
              '<div><span>本周打卡</span><strong>' + wr.streak.weekDone + '/' + wr.streak.weekDaysElapsed + ' 天（' + wr.streak.weekRatePct + '%）</strong></div>' +
              '<div><span>本周护签符</span><strong>' + (wr.streak.shieldAvailable ? '可用 (1/1)' : '已用 (0/1)') + '</strong></div>' +
              '<div><span>近7天中断</span><strong>' + wr.totalInterruptions7d + ' 次</strong></div>' +
            '</div>' +
            '<div class="diag-rx-box" style="margin-top:10px;">' + Engine.escapeHtml(wr.advice) + '</div>' +
            intBars +
          '</div>';
      }

      box.innerHTML = kpiHtml + examCalCardHtml + disciplineHtml + chartsHtml + abHtml + reportHtml + telemetryHtml + tableHtml;
      if ($('codexLaunchMockBtn') && UI.openMockExam) {
        $('codexLaunchMockBtn').addEventListener('click', function () {
          if ($('codexDialog') && $('codexDialog').open) $('codexDialog').close();
          UI.openMockExam(false);
        });
      }
      if ($('codexLaunchTimedReadBtn') && UI.openTimedReading) {
        $('codexLaunchTimedReadBtn').addEventListener('click', function () {
          if ($('codexDialog') && $('codexDialog').open) $('codexDialog').close();
          UI.openTimedReading(false);
        });
      }
      if ($('codexLaunchWritingBtn') && UI.openWritingStudio) {
        $('codexLaunchWritingBtn').addEventListener('click', function () {
          if ($('codexDialog') && $('codexDialog').open) $('codexDialog').close();
          UI.openWritingStudio(false, { tab: 'history' });
        });
      }
      if ($('codexOpenDailyReportBtn') && UI.renderDailyReportView) {
        $('codexOpenDailyReportBtn').addEventListener('click', function () {
          if ($('codexDialog') && $('codexDialog').open) $('codexDialog').close();
          UI.renderDailyReportView();
        });
      }
      if ($('telemetryConsentToggle') && global.SpireTelemetry) {
        $('telemetryConsentToggle').addEventListener('change', function (e) {
          global.SpireTelemetry.setConsent(e.target.checked ? 'granted' : 'declined');
          if (UI.updateConsentBanner) UI.updateConsentBanner();
          UI.showToast(e.target.checked ? '已开启匿名学习数据上报（不含原答案与 API Key）' : '已关闭云端上报并清空待传队列，数据仅存本地');
          renderCodexContent();
        });
      }
      if ($('deleteCloudDataBtn') && global.SpireTelemetry) {
        $('deleteCloudDataBtn').addEventListener('click', async function () {
          if (!window.confirm('确认软删除你本浏览器编号（' + global.SpireTelemetry.loadParticipant().id + '）的云端记录吗？将抹除代号与明细字段、标记删除（不再纳入任何统计视图）并吊销该编号，本地记录不受影响。')) return;
          const btn = $('deleteCloudDataBtn');
          btn.disabled = true;
          btn.textContent = '删除中…';
          try {
            const res = await global.SpireTelemetry.deleteMyCloudData();
            if (UI.updateConsentBanner) UI.updateConsentBanner();
            UI.showToast('已抹除并停用云端 ' + (res.deleted || 0) + ' 条记录（移出统计视图并吊销编号），已关闭上报');
            renderCodexContent();
          } catch (err) {
            UI.showToast(err && err.message ? err.message : '云端删除失败，请检查网络');
            btn.disabled = false;
            btn.textContent = '删除我的云端数据';
          }
        });
      }
      if ($('saveParticipantAliasBtn') && global.SpireTelemetry) {
        $('saveParticipantAliasBtn').addEventListener('click', function () {
          const val = $('participantAliasInput') ? $('participantAliasInput').value : '';
          global.SpireTelemetry.setParticipantAlias(val);
          UI.showToast(val.trim() ? ('已保存实验代号：' + val.trim()) : '已清空实验代号（仅保留匿名随机编号）');
        });
      }
      if ($('cloudSyncNowBtn') && global.SpireTelemetry) {
        $('cloudSyncNowBtn').addEventListener('click', async function () {
          const res = await global.SpireTelemetry.flushQueue();
          UI.showToast(res.ok ? ('云端同步完成（本次上传 ' + (res.sent || 0) + ' 条）') : ('仍有 ' + res.pending + ' 条待传，请检查网络或云端配置'));
          renderCodexContent();
        });
      }
      if ($('cloudAdminExportBtn') && global.SpireTelemetry) {
        $('cloudAdminExportBtn').addEventListener('click', async function () {
          const key = window.prompt('请输入你在 Cloudflare Worker 中设置的 ADMIN_EXPORT_KEY（将仅通过请求头 X-Admin-Key 发送，不会写入网址或历史记录）：');
          if (!key || !key.trim()) return;
          const btn = $('cloudAdminExportBtn');
          if (btn) btn.disabled = true;
          try {
            const st = global.SpireTelemetry.getStatus();
            const endpoint = String(st.workerEndpoint || '').replace(/\/+$/, '') + '/export';
            const res = await fetch(endpoint, {
              method: 'GET',
              headers: { 'X-Admin-Key': key.trim() }
            });
            if (!res.ok) throw new Error('导出失败（HTTP ' + res.status + '，请核对密钥）');
            const csv = await res.text();
            downloadTextFile('spire-class-attempts-' + new Date().toISOString().slice(0, 10) + '.csv', csv, 'text/csv;charset=utf-8');
            UI.showToast('已通过安全请求头导出全班数据 CSV');
          } catch (err) {
            UI.showToast(err && err.message ? err.message : '导出失败，请检查网络与 Worker 配置');
          } finally {
            if (btn) btn.disabled = false;
          }
        });
      }
      if ($('copyWeaknessReportBtn')) {
        $('copyWeaknessReportBtn').addEventListener('click', function () {
          const md = Engine.exportWeaknessReportMarkdown();
          if (navigator.clipboard) {
            navigator.clipboard.writeText(md).then(function () { UI.showToast('已复制个人雅思听读弱点诊断报告（Markdown）！'); });
          } else {
            downloadTextFile('词境飞升-弱点诊断报告-' + new Date().toISOString().slice(0, 10) + '.md', md, 'text/markdown;charset=utf-8');
            UI.showToast('已下载个人弱点诊断报告 Markdown！');
          }
        });
      }
      if (global.SpireCharts) {
        requestAnimationFrame(function () { global.SpireCharts.renderDiagnosticSection(box, s); });
      }
    } else {
      if (!meta.paraphraseArchive.length) {
        box.innerHTML = '<p class="muted-note">尚未收录同义真经，完成任意听读试炼即可自动积攒。</p>';
        return;
      }
      box.innerHTML = '<table class="codex-table"><thead><tr><th>题干关键词</th><th>原文 / 音频同义替换</th><th>话题</th></tr></thead><tbody>' +
        meta.paraphraseArchive.map(function (p) {
          return '<tr><td><strong>' + Engine.escapeHtml(p.stem) + '</strong></td><td>' + Engine.escapeHtml(p.match) + '</td><td>' + Engine.escapeHtml(p.topic) + '</td></tr>';
        }).join('') + '</tbody></table>';
    }
  }

  function downloadTextFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 100);
  }

  function bindCodexEvents() {
    document.querySelectorAll('[data-codex-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.codexTab = btn.getAttribute('data-codex-tab');
        document.querySelectorAll('[data-codex-tab]').forEach(function (b) {
          b.classList.toggle('active', b === btn);
          b.setAttribute('aria-selected', String(b === btn));
        });
        renderCodexContent();
      });
    });
    if ($('exportLogCsvBtn')) {
      $('exportLogCsvBtn').addEventListener('click', function () {
        const stamp = new Date().toISOString().slice(0, 10);
        downloadTextFile('词境飞升-作答日志-' + stamp + '.csv', Engine.exportAttemptLogCsv(), 'text/csv;charset=utf-8');
        UI.showToast('已导出逐题作答日志 CSV');
      });
    }
    if ($('exportLogJsonBtn')) {
      $('exportLogJsonBtn').addEventListener('click', function () {
        const stamp = new Date().toISOString().slice(0, 10);
        downloadTextFile('词境飞升-Elo数据-' + stamp + '.json', Engine.exportAttemptLogJson(), 'application/json;charset=utf-8');
        UI.showToast('已导出 Elo 与逐题日志 JSON');
      });
    }
    if ($('copyCodexMdBtn')) {
      $('copyCodexMdBtn').addEventListener('click', function () {
        if (navigator.clipboard) {
          navigator.clipboard.writeText(Engine.exportNotebookMarkdown()).then(function () {
            UI.showToast('已复制 Markdown');
          });
        }
      });
    }
    if ($('syncNotebookBtn')) {
      $('syncNotebookBtn').addEventListener('click', async function () {
        try {
          await API.syncMistakesToNotebook(Engine.exportNotebookMarkdown());
          UI.showToast('已写入 02_错题与同义替换本.md！');
        } catch (err) {
          UI.showToast(err.message);
        }
      });
    }
  }

  UI.openCodexDialog = openCodexDialog;
  UI.renderCodexContent = renderCodexContent;
  UI.downloadTextFile = downloadTextFile;
  UI.bindCodexEvents = bindCodexEvents;
})(window);
