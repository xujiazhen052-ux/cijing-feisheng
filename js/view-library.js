(function (global) {
  'use strict';

  const UI = global.SpireUI;
  const API = global.SpireAPI;
  const Engine = global.SpireEngine;
  if (!UI) return;

  const $ = UI.$;
  const state = UI.state;

  let openingLibrary = false;

  async function openLibraryDialog(opts) {
    const o = opts || {};
    const dlg = $('audioDialog');
    if (!dlg || openingLibrary) return;
    openingLibrary = true;
    try {
      $('audioAiResult').hidden = true;

      if (!state.libraryBooks.length) {
        state.libraryBooks = await API.fetchCambridgeLibrary();
      }

      const bookSel = $('libraryBookSelect');
      if (!state.libraryBooks.length) {
        const isWeb = API.isStaticWebMode && API.isStaticWebMode();
        const hintText = isWeb
          ? '公网在线版 · 已完整内置剑19–21精编真题（89套听读关卡 + 1616高频词 + 100%三段式精讲）'
          : (state.serverInfo.server
            ? '轻量演示包未附带外部原书 PDF/MP3（战斗内已完整内置剑19–21精编真题与精讲）'
            : '直接离线预览模式（战斗内已完整内置剑19–21精编真题与三段式精讲解析）');
        bookSel.innerHTML = '<option value="">' + hintText + '</option>';
        $('cambridgeTrackSelect').innerHTML = '<option value="">公网/轻量版使用浏览器原生英语朗读，请直接进入「仙途」或「听词筑基」开始练习</option>';
        $('audioTrackStatus').textContent = isWeb
          ? '出于版权与国内加载速度考量，公网版不包含原始剑雅扫描 PDF/MP3；所有内置剑 19–21 精选听读题、三段式精讲与 1,616 高频词均已完整上线。'
          : '如需查阅完整剑4–21原书 PDF 与 267 轨原声，请放置剑雅题库目录后通过本地脚本启动';
        $('libTabAudio').hidden = false;
        $('libTabPdf').hidden = true;
        $('openPdfExternalBtn').hidden = true;
        if (!dlg.open) {
          if (UI.pushModalHistory) UI.pushModalHistory('audioDialog');
          dlg.showModal();
        }
        return;
      }

      bookSel.innerHTML = state.libraryBooks.map(function (b) {
        const extras = [];
        if (b.audioCount) extras.push(b.audioCount + '音轨');
        if (b.testPdfs && b.testPdfs.length) extras.push('原书');
        if (b.analysisPdfId) extras.push('精讲');
        return '<option value="' + Engine.escapeHtml(b.book) + '">' + Engine.escapeHtml(b.title + ' · ' + extras.join('/')) + '</option>';
      }).join('');

      if (o.book && state.libraryBooks.some(function (b) { return b.book === Number(o.book); })) {
        state.libSelectedBook = Number(o.book);
        state.libSelectedTestPdfId = '';
      } else if (!state.libraryBooks.some(function (b) { return b.book === state.libSelectedBook; })) {
        state.libSelectedBook = state.libraryBooks[0].book;
        state.libSelectedTestPdfId = '';
      }
      bookSel.value = String(state.libSelectedBook);

      if (o.tab) state.libTab = o.tab;
      state.libPendingAudioId = o.audioId || '';
      state.libPendingSeekSec = Number(o.seekSec) || 0;
      renderLibraryView();
      if (!dlg.open) {
        if (UI.pushModalHistory) UI.pushModalHistory('audioDialog');
        dlg.showModal();
      }
    } finally {
      openingLibrary = false;
    }
  }

  function renderLibraryView() {
    const book = state.libraryBooks.find(function (b) { return b.book === state.libSelectedBook; }) || state.libraryBooks[0];
    if (!book) return;

    document.querySelectorAll('[data-lib-tab]').forEach(function (btn) {
      const active = btn.getAttribute('data-lib-tab') === state.libTab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    const isAudio = state.libTab === 'audio';
    $('libTabAudio').hidden = !isAudio;
    $('libTabPdf').hidden = isAudio;
    const extLink = $('openPdfExternalBtn');

    if (isAudio) {
      extLink.hidden = true;
      const sel = $('cambridgeTrackSelect');
      const tracks = book.tracks || [];
      if (!tracks.length) {
        sel.innerHTML = '<option value="">《剑' + Engine.escapeHtml(book.book) + '》暂无匹配本地 MP3</option>';
        $('audioTrackStatus').textContent = '可切换其他书册或查看原书/精讲 PDF';
      } else {
        sel.innerHTML = tracks.map(function (t) {
          return '<option value="' + Engine.escapeHtml(t.id) + '">' + Engine.escapeHtml(t.label) + ' — ' + Engine.escapeHtml(t.name) + '</option>';
        }).join('');
        $('audioTrackStatus').textContent = '《剑' + String(book.book) + '》已挂载 ' + tracks.length + ' 条原声音轨（全库共 ' + state.libraryBooks.length + ' 册）';
        if (state.libPendingAudioId && tracks.some(function (t) { return t.id === state.libPendingAudioId; })) {
          sel.value = state.libPendingAudioId;
        }
        loadSelectedCambridgeTrack(state.libPendingSeekSec || 0);
        state.libPendingAudioId = '';
        state.libPendingSeekSec = 0;
      }
      return;
    }

    const subBar = $('pdfSubBar');
    const frame = $('libraryPdfFrame');
    let pdfUrl = '';

    if (state.libTab === 'test') {
      const pdfs = book.testPdfs || [];
      if (!pdfs.length) {
        subBar.innerHTML = '<span class="muted-note">《剑' + Engine.escapeHtml(book.book) + '》未检测到真题原书 PDF。</span>';
        frame.removeAttribute('data-loaded-url');
        frame.src = 'about:blank';
        extLink.hidden = true;
        return;
      }
      if (!pdfs.some(function (p) { return p.id === state.libSelectedTestPdfId; })) {
        state.libSelectedTestPdfId = pdfs[0].id;
      }
      subBar.innerHTML = pdfs.map(function (p) {
        const act = p.id === state.libSelectedTestPdfId;
        return '<button type="button" class="ghost-btn' + (act ? ' rate-btn active' : '') + '" data-pick-pdf="' + Engine.escapeHtml(p.id) + '">' + Engine.escapeHtml(p.label) + '</button>';
      }).join('') + '<span class="muted-note" style="margin-left:auto;">大文件若内嵌加载较慢，可点右上角「新窗口全屏阅读 ↗」</span>';
      subBar.querySelectorAll('[data-pick-pdf]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          state.libSelectedTestPdfId = btn.getAttribute('data-pick-pdf');
          renderLibraryView();
        });
      });
      pdfUrl = '/api/library/file?id=' + encodeURIComponent(state.libSelectedTestPdfId);
    } else {
      if (book.analysisPdfId) {
        subBar.innerHTML = '<span class="muted-note">当前阅览：<strong>' + Engine.escapeHtml(book.analysisPdfName) + '</strong>（剑桥雅思无水印精讲解析版）</span>' +
          '<span class="muted-note" style="margin-left:auto;">若 PDF 较大，推荐点右上角「新窗口全屏阅读 ↗」</span>';
        pdfUrl = '/api/library/file?id=' + encodeURIComponent(book.analysisPdfId);
      } else {
        const jumpC19 = book.book !== 19
          ? '<button type="button" class="ghost-btn" id="jumpToC19AnalysisBtn">查阅《剑19》无水印精讲解析</button>'
          : '';
        subBar.innerHTML = '<span class="muted-note">《剑' + Engine.escapeHtml(book.book) + '》最新真题的深度精讲已直接融合进游戏战斗解析中；原书末页自带官方录音原文与答案。</span>' +
          '<button type="button" class="ghost-btn" id="jumpToOrigPdfBtn">打开《剑' + Engine.escapeHtml(book.book) + '》原书录音原文与答案</button>' +
          jumpC19;
        if ($('jumpToOrigPdfBtn')) $('jumpToOrigPdfBtn').addEventListener('click', function () { state.libTab = 'test'; renderLibraryView(); });
        if ($('jumpToC19AnalysisBtn')) $('jumpToC19AnalysisBtn').addEventListener('click', function () { state.libSelectedBook = 19; $('libraryBookSelect').value = '19'; renderLibraryView(); });
        frame.removeAttribute('data-loaded-url');
        frame.src = 'about:blank';
        extLink.hidden = true;
        return;
      }
    }

    extLink.href = pdfUrl;
    extLink.hidden = false;
    if (frame.getAttribute('data-loaded-url') !== pdfUrl) {
      frame.setAttribute('data-loaded-url', pdfUrl);
      frame.src = pdfUrl;
    }
  }

  function loadSelectedCambridgeTrack(seekSec) {
    const id = $('cambridgeTrackSelect').value;
    const player = $('cambridgePlayer');
    if (id && player) {
      player.src = '/api/audio/file?id=' + encodeURIComponent(id);
      if (Number(seekSec) > 0) {
        const target = Number(seekSec);
        const onLoaded = function () {
          player.removeEventListener('loadedmetadata', onLoaded);
          try { player.currentTime = Math.min(target, Math.max(0, (player.duration || target) - 1)); player.play().catch(function () {}); } catch (e) {}
        };
        player.addEventListener('loadedmetadata', onLoaded);
      }
    }
  }

  function bindLibraryEvents() {
    if ($('audioDialog')) {
      $('audioDialog').addEventListener('close', function () {
        const p = $('cambridgePlayer'); if (p) p.pause();
        const f = $('libraryPdfFrame');
        if (f) { f.removeAttribute('data-loaded-url'); f.src = 'about:blank'; }
      });
    }
    if ($('libraryBookSelect')) {
      $('libraryBookSelect').addEventListener('change', function () {
        state.libSelectedBook = Number($('libraryBookSelect').value) || 21;
        state.libSelectedTestPdfId = '';
        renderLibraryView();
      });
    }
    document.querySelectorAll('[data-lib-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.libTab = btn.getAttribute('data-lib-tab');
        renderLibraryView();
      });
    });
    if ($('cambridgeTrackSelect')) $('cambridgeTrackSelect').addEventListener('change', loadSelectedCambridgeTrack);
    document.querySelectorAll('.rate-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        $('cambridgePlayer').playbackRate = Number(btn.getAttribute('data-rate'));
        document.querySelectorAll('.rate-btn').forEach(function (b) { b.classList.toggle('active', b === btn); });
      });
    });
    if ($('audioBack5Btn')) $('audioBack5Btn').addEventListener('click', function () { const p = $('cambridgePlayer'); p.currentTime = Math.max(0, (p.currentTime || 0) - 5); });
    if ($('audioFwd5Btn')) $('audioFwd5Btn').addEventListener('click', function () { const p = $('cambridgePlayer'); p.currentTime = Math.min(p.duration || 9999, (p.currentTime || 0) + 5); });
    if ($('aiCheckNotesBtn')) {
      $('aiCheckNotesBtn').addEventListener('click', async function () {
        const notes = $('audioNotesArea').value.trim();
        if (!notes) { UI.showToast('请先输入盲听速记词句'); return; }
        const cfg = API.loadConfig();
        if (!(cfg.protocol === 'antigravity' ? state.serverInfo.agyInstalled : API.isReady(cfg))) {
          UI.showToast('请先配置灵枢 API');
          UI.openApiDialog();
          return;
        }
        const box = $('audioAiResult');
        box.hidden = false;
        box.textContent = '灵枢 AI 正在检查拼写与单复数陷阱…';
        try {
          box.textContent = await API.diagnoseMistake({
            modeLabel: '剑雅真音阁盲听体检',
            prompt: $('cambridgeTrackSelect').selectedOptions[0].textContent,
            userAnswer: notes,
            correctAnswer: '检查拼写、单复数风险并给 3 组高频同义替换',
            note: ''
          });
        } catch (err) {
          box.textContent = '灵枢体检失败：' + err.message;
        }
      });
    }
  }

  UI.openLibraryDialog = openLibraryDialog;
  UI.renderLibraryView = renderLibraryView;
  UI.loadSelectedCambridgeTrack = loadSelectedCambridgeTrack;
  UI.bindLibraryEvents = bindLibraryEvents;
})(window);
