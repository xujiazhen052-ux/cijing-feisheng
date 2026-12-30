(function (global) {
  'use strict';

  /* ==================== Native High-DPI Canvas Diagnostic Charts ==================== */
  /* 1) Multi-dimensional Listening & Reading Subskill Radar Chart (Accuracy + Sub-Elo)
     2) Speed-Accuracy 4-Quadrant Diagnostic Scatter Plot (Individual Attempts + Subskill Centroids) */

  function setupCanvas(canvas, logicalW, logicalH) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(logicalW * dpr);
    canvas.height = Math.round(logicalH * dpr);
    canvas.style.width = '100%';
    canvas.style.height = 'auto';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  function eloToRadiusFrac(elo) {
    // Map sub-Elo 950..1600 -> 0.14..1.00 (1200 baseline sits neatly at ~0.48)
    const v = (Number(elo) || 1200);
    return Math.max(0.12, Math.min(1.0, (v - 920) / 680));
  }

  function drawRadarChart(canvas, subskills) {
    if (!canvas || !Array.isArray(subskills) || !subskills.length) return;
    const W = 380;
    const H = 316;
    const ctx = setupCanvas(canvas, W, H);

    ctx.clearRect(0, 0, W, H);

    const cx = W / 2;
    const cy = H / 2 + 6;
    const maxR = 104;
    const n = subskills.length;
    const startAngle = -Math.PI / 2;

    const ptAt = function (i, frac) {
      const a = startAngle + (i * Math.PI * 2) / n;
      return {
        x: cx + Math.cos(a) * maxR * frac,
        y: cy + Math.sin(a) * maxR * frac,
        angle: a
      };
    };

    // 1. Concentric polygon rings (25%, 50%, 75%, 100%)
    const levels = [0.25, 0.5, 0.75, 1.0];
    levels.forEach(function (lv, idx) {
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const p = ptAt(i, lv);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      ctx.fillStyle = idx % 2 === 0 ? 'rgba(20, 143, 119, 0.035)' : 'rgba(255, 255, 255, 0.5)';
      ctx.fill();
      ctx.strokeStyle = lv === 0.5 ? 'rgba(20, 143, 119, 0.30)' : 'rgba(20, 82, 74, 0.14)';
      ctx.lineWidth = lv === 0.5 ? 1.2 : 1;
      if (lv === 0.5) ctx.setLineDash([3, 3]);
      else ctx.setLineDash([]);
      ctx.stroke();
    });
    ctx.setLineDash([]);

    // 2. Spokes
    for (let i = 0; i < n; i++) {
      const outer = ptAt(i, 1.0);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(outer.x, outer.y);
      ctx.strokeStyle = 'rgba(20, 82, 74, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Ring reference ticks along vertical axis
    ctx.font = '600 9.5px "Segoe UI", "PingFang SC", sans-serif';
    ctx.fillStyle = '#76918a';
    ctx.textAlign = 'center';
    ctx.fillText('100%', cx + 16, cy - maxR + 4);
    ctx.fillText('50%', cx + 14, cy - maxR * 0.5 + 4);

    // 3. Polygon A: Sub-Elo Normalized Capability (Sky Blue translucent)
    ctx.beginPath();
    subskills.forEach(function (s, i) {
      const p = ptAt(i, eloToRadiusFrac(s.elo));
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fillStyle = 'rgba(35, 131, 184, 0.18)';
    ctx.fill();
    ctx.strokeStyle = '#2383b8';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 4. Polygon B: Actual Accuracy % (Jade Green — for unattempted dims plot neutral 0.12 center dot)
    const hasAnyAttempts = subskills.some(function (s) { return s.attempts > 0; });
    if (hasAnyAttempts) {
      ctx.beginPath();
      subskills.forEach(function (s, i) {
        const frac = s.attempts > 0 ? Math.max(0.12, (s.accuracy || 0) / 100) : 0.14;
        const p = ptAt(i, frac);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.fillStyle = 'rgba(20, 143, 119, 0.24)';
      ctx.fill();
      ctx.strokeStyle = '#148f77';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    // 5. Vertices & Labels (with Skill tint + Sub-Elo + Accuracy)
    subskills.forEach(function (s, i) {
      const eloPt = ptAt(i, eloToRadiusFrac(s.elo));
      ctx.beginPath();
      ctx.arc(eloPt.x, eloPt.y, 3.3, 0, Math.PI * 2);
      ctx.fillStyle = '#2383b8';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      if (s.attempts > 0) {
        const accPt = ptAt(i, Math.max(0.12, (s.accuracy || 0) / 100));
        ctx.beginPath();
        ctx.arc(accPt.x, accPt.y, 3.8, 0, Math.PI * 2);
        ctx.fillStyle = s.accuracy < 60 ? '#d44732' : '#148f77';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      const lp = ptAt(i, 1.25);
      const isListen = s.skill === 'listening';
      ctx.textAlign = Math.abs(Math.cos(lp.angle)) < 0.2 ? 'center' : (Math.cos(lp.angle) > 0 ? 'left' : 'right');
      const offsetX = Math.abs(Math.cos(lp.angle)) < 0.2 ? 0 : (Math.cos(lp.angle) > 0 ? -6 : 6);
      const lx = lp.x + offsetX;
      const ly = lp.y + (Math.sin(lp.angle) > 0.65 ? 4 : 0);

      ctx.font = '700 12px "Microsoft YaHei UI", "PingFang SC", sans-serif';
      ctx.fillStyle = isListen ? '#1c6d9c' : '#0f735f';
      ctx.fillText(s.short, lx, ly - 2);

      ctx.font = '600 10px "Segoe UI", "Microsoft YaHei UI", sans-serif';
      ctx.fillStyle = '#536f69';
      const hasNumericBand = Boolean(s.band && /^\d\.\d$/.test(s.band));
      const bandPart = hasNumericBand ? (' · B' + s.band) : ' · 样本不足';
      const subText = s.attempts > 0 ? (s.accuracy + '% · ' + s.elo + bandPart) : ('样本不足');
      ctx.fillText(subText, lx, ly + 11);
    });
  }

  function drawQuadrantChart(canvas, quadrants, subskills) {
    if (!canvas || !quadrants) return;
    const W = 400;
    const H = 316;
    const ctx = setupCanvas(canvas, W, H);
    ctx.clearRect(0, 0, W, H);

    const pad = { top: 26, right: 20, bottom: 38, left: 46 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    // X axis: speed ratio timeSec / targetSec in [0.0 .. 2.0] (1.0 is center target pace line)
    // Y axis: accuracy / outcome quality in [0 .. 100%] (50% is center accuracy boundary)
    const xOf = function (ratio) {
      const clamped = Math.max(0.05, Math.min(1.98, Number(ratio) || 0));
      return pad.left + (clamped / 2.0) * plotW;
    };
    const yOf = function (pct) {
      const clamped = Math.max(2, Math.min(98, Number(pct) || 0));
      return pad.top + (1 - clamped / 100) * plotH;
    };

    const midX = xOf(1.0);
    const midY = yOf(50);

    // 1. Soft quadrant tinted backgrounds
    // Top-Left: 又快又准 (Jade)
    ctx.fillStyle = 'rgba(20, 143, 119, 0.09)';
    ctx.fillRect(pad.left, pad.top, midX - pad.left, midY - pad.top);
    // Top-Right: 准但太慢 (Amber)
    ctx.fillStyle = 'rgba(194, 125, 24, 0.08)';
    ctx.fillRect(midX, pad.top, pad.left + plotW - midX, midY - pad.top);
    // Bottom-Left: 快而马虎 (Sky-Orange)
    ctx.fillStyle = 'rgba(224, 122, 50, 0.08)';
    ctx.fillRect(pad.left, midY, midX - pad.left, pad.top + plotH - midY);
    // Bottom-Right: 又慢又错 (Cinnabar)
    ctx.fillStyle = 'rgba(212, 71, 50, 0.09)';
    ctx.fillRect(midX, midY, pad.left + plotW - midX, pad.top + plotH - midY);

    // Outer frame
    ctx.strokeStyle = 'rgba(20, 82, 74, 0.22)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(pad.left, pad.top, plotW, plotH);

    // Center quadrant dashed axes (x = 1.0x target time, y = 50% accuracy)
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(20, 82, 74, 0.42)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(midX, pad.top);
    ctx.lineTo(midX, pad.top + plotH);
    ctx.moveTo(pad.left, midY);
    ctx.lineTo(pad.left + plotW, midY);
    ctx.stroke();
    ctx.restore();

    // Quadrant Labels + Counts
    ctx.font = '700 10.5px "Microsoft YaHei UI", "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0f735f';
    ctx.fillText('又快又准 (' + quadrants.fastAccurate + ')', pad.left + 7, pad.top + 15);
    ctx.fillStyle = '#c26121';
    ctx.fillText('快而马虎 (' + quadrants.fastWrong + ')', pad.left + 7, pad.top + plotH - 8);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#9c6410';
    ctx.fillText('准但太慢 (' + quadrants.slowAccurate + ')', pad.left + plotW - 7, pad.top + 15);
    ctx.fillStyle = '#b93622';
    ctx.fillText('又慢又错 (' + quadrants.slowWrong + ')', pad.left + plotW - 7, pad.top + plotH - 8);

    // Axis ticks & titles
    ctx.font = '600 9.5px "Segoe UI", "Microsoft YaHei UI", sans-serif';
    ctx.fillStyle = '#536f69';
    ctx.textAlign = 'center';
    ctx.fillText('0.5×', xOf(0.5), pad.top + plotH + 14);
    ctx.fillText('1.0× 目标时长', midX, pad.top + plotH + 14);
    ctx.fillText('1.5×', xOf(1.5), pad.top + plotH + 14);
    ctx.fillText('2.0×+', xOf(1.96), pad.top + plotH + 14);
    ctx.fillText('作答耗时 / 建议时长（越左越快） →', pad.left + plotW / 2, H - 6);

    ctx.textAlign = 'right';
    ctx.fillText('100%', pad.left - 6, yOf(96) + 3);
    ctx.fillText('50%', pad.left - 6, midY + 3);
    ctx.fillText('0%', pad.left - 6, yOf(4) + 3);

    // 2. Plot individual per-question attempt dots (translucent micro-distribution)
    const colorMap = {
      fastAccurate: '#148f77',
      slowAccurate: '#c27d18',
      fastWrong: '#e07a32',
      slowWrong: '#d44732'
    };

    const pts = quadrants.points || [];
    if (!pts.length) {
      ctx.textAlign = 'center';
      ctx.font = '600 12px "Microsoft YaHei UI", sans-serif';
      ctx.fillStyle = '#6c8781';
      ctx.fillText('完成首道试炼后，此处将实时绘出速度-准确率四象限分布', pad.left + plotW / 2, midY - 10);
      return;
    }

    pts.forEach(function (pt, i) {
      // Deterministic gentle vertical spread within upper (correct) / lower (wrong) band
      const hash = ((i * 37 + Math.round(pt.timeSec * 13)) % 17) - 8;
      const baseY = pt.correct ? (pt.usedHint ? 66 : 74) : (pt.usedHint ? 24 : 30);
      const yPct = Math.max(18, Math.min(82, baseY + hash * 0.95));
      const x = xOf(pt.ratio);
      const y = yOf(yPct);

      ctx.beginPath();
      ctx.arc(x, y, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = colorMap[pt.quadrant] || '#148f77';
      ctx.globalAlpha = 0.52;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    // 3. Plot Subskill Centroid Markers (bold labeled nodes at exact avgRatio x accuracy%)
    (subskills || []).forEach(function (s) {
      if (!s.attempts || s.avgRatio === null || s.accuracy === null) return;
      const x = xOf(s.avgRatio);
      const y = yOf(Math.max(19, Math.min(81, s.accuracy)));
      const fill = s.skill === 'listening' ? '#2383b8' : '#148f77';

      ctx.beginPath();
      ctx.arc(x, y, 10.5, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.font = '700 9.5px "Microsoft YaHei UI", "PingFang SC", sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(s.short.slice(0, 2), x, y + 0.5);
      ctx.textBaseline = 'alphabetic';
    });
  }

  function renderDiagnosticSection(container, summary) {
    if (!container || !summary) return;
    const radarCanvas = container.querySelector('#diagRadarCanvas');
    const quadCanvas = container.querySelector('#diagQuadrantCanvas');
    if (radarCanvas) drawRadarChart(radarCanvas, summary.subskills || []);
    if (quadCanvas) drawQuadrantChart(quadCanvas, summary.quadrants || {}, summary.subskills || []);
  }

  function buildDiagnosticMarkup(summary) {
    const cal = summary.bandCalibration || { sampleCount: 0 };
    const calNote = cal.sampleCount > 0 ? ('已由 ' + cal.sampleCount + ' 次模考校准') : '理论 Elo 映射（模考后自动校准）';
    const subRows = (summary.subskills || []).map(function (s) {
      const accStr = s.attempts > 0 ? (s.accuracy + '%') : '待测';
      const secStr = s.attempts > 0 ? (s.avgSec + 's/' + s.targetSec + 's') : ('目标 ' + s.targetSec + 's');
      const bandStr = (s.band && /^\d\.\d$/.test(s.band)) ? ('Band ' + s.band) : '样本不足';
      const pillCls = s.attempts === 0 ? '' : (s.accuracy < 60 ? 'bad' : (s.accuracy >= 80 ? 'ok' : 'warn'));
      return '<div class="subskill-pill ' + pillCls + '">' +
        '<span class="subskill-name">' + s.short + '</span>' +
        '<span class="subskill-meta">Elo ' + s.elo + ' / <strong>' + bandStr + '</strong> · ' + accStr + ' · ' + secStr + '</span>' +
      '</div>';
    }).join('');

    return '<div class="diag-charts-grid">' +
      '<div class="diag-chart-card">' +
        '<div class="diag-card-head">' +
          '<h3>七维听读雷达图</h3>' +
          '<div class="diag-legend">' +
            '<span><i class="lg-dot jade"></i>正确率</span>' +
            '<span><i class="lg-dot sky"></i>Elo·Band</span>' +
          '</div>' +
        '</div>' +
        '<canvas id="diagRadarCanvas" class="diag-canvas" aria-label="七维听读子能力诊断雷达图"></canvas>' +
        '<div class="muted-note" style="margin-top:6px;text-align:center;">' + calNote + '</div>' +
      '</div>' +
      '<div class="diag-chart-card">' +
        '<div class="diag-card-head">' +
          '<h3>速度-准确率四象限分布</h3>' +
          '<div class="diag-legend">' +
            '<span><i class="lg-dot jade"></i>单题散点</span>' +
            '<span><i class="lg-dot sky"></i>题型质心</span>' +
          '</div>' +
        '</div>' +
        '<canvas id="diagQuadrantCanvas" class="diag-canvas" aria-label="速度与准确率四象限诊断散点图"></canvas>' +
      '</div>' +
    '</div>' +
    '<div class="diag-rx-box"><strong>智能诊断处方：</strong>' + String(summary.diagnosis || '').replace(/</g, '&lt;') + '</div>' +
    '<div class="subskill-strip">' + subRows + '</div>';
  }

  global.SpireCharts = {
    buildDiagnosticMarkup: buildDiagnosticMarkup,
    renderDiagnosticSection: renderDiagnosticSection,
    drawRadarChart: drawRadarChart,
    drawQuadrantChart: drawQuadrantChart
  };
})(window);
