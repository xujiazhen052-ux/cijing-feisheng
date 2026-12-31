(function (global) {
  'use strict';

  const UI = global.SpireUI;
  const Sound = global.SpireSound;
  const Engine = global.SpireEngine;
  if (!UI || !Engine) return;

  const $ = UI.$;
  const state = UI.state;
  const EXAM_STORE_KEY = 'synonym_spire_exam_v1';
  const EXAM_SCHEMA_VERSION = 1;

  let activeExam = null;      // { kind: 'mock' | 'timed_reading', ... }
  let examTimerId = null;
  let examResult = null;
  let intensiveState = { item: null, subIndex: 0, rate: 1.0, loop: false, loopTimer: null };

  function formatMmSs(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  function todayLocalDate() {
    if (Engine.formatLocalDateKey) return Engine.formatLocalDateKey(new Date());
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function diffDateKeys(olderStr, newerStr) {
    if (typeof olderStr !== 'string' || typeof newerStr !== 'string') return 0;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(olderStr) || !/^\d{4}-\d{2}-\d{2}$/.test(newerStr)) return 0;
    const a = olderStr.split('-').map(Number);
    const b = newerStr.split('-').map(Number);
    const tA = new Date(a[0], a[1] - 1, a[2], 12, 0, 0, 0).getTime();
    const tB = new Date(b[0], b[1] - 1, b[2], 12, 0, 0, 0).getTime();
    return Math.round((tB - tA) / 86400000);
  }

  function getRemainingSec(exam, nowMs) {
    if (!exam) return 0;
    const now = Number(nowMs) > 0 ? Number(nowMs) : Date.now();
    if (Number.isFinite(Number(exam.deadlineAt)) && Number(exam.deadlineAt) > 0) {
      return Math.max(0, Math.ceil((Number(exam.deadlineAt) - now) / 1000));
    }
    return (exam.kind === 'mock' && exam.section === 'listening')
      ? Math.max(0, Math.round(Number(exam.listeningSecLeft) || 0))
      : Math.max(0, Math.round(Number(exam.readingSecLeft) || 0));
  }

  // Strip ALL answer keys / explanations from persisted checkpoint so localStorage inspection cannot leak answers!
  function stripQuestionAnswers(q) {
    if (!q || typeof q !== 'object') return null;
    const validModes = ['listening_dictation', 'listening_distractor', 'listening_map', 'reading_tfng', 'reading_summary', 'reading_heading', 'reading_synonym'];
    if (!validModes.includes(q.mode) || typeof q.uid !== 'string' || !q.uid) return null;
    const clean = {
      uid: String(q.uid).slice(0, 32),
      skill: q.skill === 'listening' ? 'listening' : 'reading',
      mode: q.mode,
      itemId: String(q.itemId || '').slice(0, 80),
      parentId: String(q.parentId || '').slice(0, 80),
      subIndex: Math.max(0, Math.min(99, Math.round(Number(q.subIndex) || 0))),
      band: Number.isFinite(Number(q.band)) ? Number(q.band) : 6.5,
      sourceTag: String(q.sourceTag || '').slice(0, 80),
      topic: String(q.topic || '').slice(0, 80),
      promptTitle: String(q.promptTitle || '').slice(0, 120)
    };
    if (q.wordLimit) clean.wordLimit = String(q.wordLimit).slice(0, 40);
    if (q.sentenceBefore != null) clean.sentenceBefore = String(q.sentenceBefore);
    if (q.sentenceAfter != null) clean.sentenceAfter = String(q.sentenceAfter);
    // Strip spoken & lines listening transcripts from persisted checkpoint so localStorage never leaks listening answers!
    if (q.audioId) clean.audioId = String(q.audioId);
    if (typeof q.startSec === 'number') clean.startSec = q.startSec;
    if (typeof q.endSec === 'number') clean.endSec = q.endSec;
    if (q.question != null) clean.question = String(q.question);
    if (Array.isArray(q.options)) clean.options = q.options.map(function (o) { return String(o || ''); });
    if (q.target != null) clean.target = String(q.target);
    if (Array.isArray(q.pins)) clean.pins = q.pins;
    if (Array.isArray(q.roads)) clean.roads = q.roads;
    if (Array.isArray(q.landmarks)) clean.landmarks = q.landmarks;
    if (q.title != null) clean.title = String(q.title);
    if (Array.isArray(q.sentences)) clean.sentences = q.sentences;
    if (q.statement != null) clean.statement = String(q.statement);
    if (q.subtype) clean.subtype = String(q.subtype);
    if (q.inputMode) clean.inputMode = String(q.inputMode);
    if (Array.isArray(q.paragraphs)) clean.paragraphs = q.paragraphs;
    if (q.task && typeof q.task === 'object') {
      clean.task = {
        prompt: q.task.prompt || '',
        statement: q.task.statement || '',
        summaryBefore: q.task.summaryBefore || '',
        summaryAfter: q.task.summaryAfter || '',
        wordLimit: q.task.wordLimit || '',
        wordBank: Array.isArray(q.task.wordBank) ? q.task.wordBank.slice() : undefined,
        options: Array.isArray(q.task.options) ? q.task.options.slice() : undefined
      };
    }
    if (q.paragraph != null) clean.paragraph = String(q.paragraph);
    if (q.stemWord != null) clean.stemWord = String(q.stemWord);
    return clean;
  }

  function sanitizeExamCheckpoint(raw, expectedKind) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const kind = raw.kind === 'timed_reading' ? 'timed_reading' : (raw.kind === 'mock' ? 'mock' : '');
    if (!kind || (expectedKind && kind !== expectedKind)) return null;
    if (!Array.isArray(raw.questions) || !raw.questions.length) return null;
    const cleanQs = raw.questions.map(stripQuestionAnswers).filter(Boolean);
    if (!cleanQs.length) return null;
    const listeningCount = kind === 'mock'
      ? Math.max(0, Math.min(cleanQs.length, Math.round(Number(raw.listeningCount) || cleanQs.filter(function (x) { return x.skill === 'listening'; }).length)))
      : 0;
    const readingCount = cleanQs.length - listeningCount;
    const section = (kind === 'mock' && raw.section === 'listening') ? 'listening' : 'reading';
    const minIdx = (kind === 'mock' && section === 'reading') ? listeningCount : 0;
    const maxIdx = (kind === 'mock' && section === 'listening') ? Math.max(0, listeningCount - 1) : (cleanQs.length - 1);
    const curIdxRaw = Number(raw.currentIndex);
    const currentIndex = Number.isInteger(curIdxRaw) ? Math.max(minIdx, Math.min(maxIdx, curIdxRaw)) : minIdx;
    const nowMs = Date.now();
    let startedAt = Number.isFinite(Number(raw.startedAt)) && Number(raw.startedAt) > 0 ? Math.round(Number(raw.startedAt)) : nowMs;
    if (startedAt > nowMs + 60000) startedAt = nowMs;
    const readingDurationSec = Math.max(60, Math.min(7200, Math.round(Number(raw.readingDurationSec) || (kind === 'timed_reading' ? 20 * 60 : (raw.examType === 'half' ? 20 * 60 : 40 * 60)))));
    const listeningDurationSec = Math.max(60, Math.min(7200, Math.round(Number(raw.listeningDurationSec) || (raw.examType === 'half' ? 12 * 60 : 25 * 60))));
    let deadlineAt = Number(raw.deadlineAt);
    if (!Number.isFinite(deadlineAt) || deadlineAt <= 0) {
      const legacySec = (kind === 'mock' && section === 'listening')
        ? Math.max(0, Math.min(7200, Math.round(Number(raw.listeningSecLeft) || listeningDurationSec)))
        : Math.max(0, Math.min(7200, Math.round(Number(raw.readingSecLeft) || readingDurationSec)));
      deadlineAt = nowMs + legacySec * 1000;
    }
    // Cap deadlineAt upper bound so tampering localStorage cannot extend exam time!
    const maxDeadlineAt = kind === 'timed_reading'
      ? (startedAt + readingDurationSec * 1000)
      : (section === 'listening'
          ? (startedAt + listeningDurationSec * 1000)
          : (startedAt + (listeningDurationSec + readingDurationSec) * 1000));
    if (deadlineAt > maxDeadlineAt) deadlineAt = maxDeadlineAt;

    const cleanAns = {};
    if (raw.answers && typeof raw.answers === 'object' && !Array.isArray(raw.answers)) {
      cleanQs.forEach(function (q) {
        const v = raw.answers[q.uid];
        if (typeof v === 'string') cleanAns[q.uid] = v.slice(0, 120);
        else if (typeof v === 'number' && Number.isFinite(v)) cleanAns[q.uid] = v;
      });
    }
    const cleanTime = {};
    if (raw.timeByUid && typeof raw.timeByUid === 'object' && !Array.isArray(raw.timeByUid)) {
      cleanQs.forEach(function (q) {
        const t = Number(raw.timeByUid[q.uid]);
        if (Number.isFinite(t) && t >= 0) cleanTime[q.uid] = Math.min(3600000, Math.round(t));
      });
    }
    const cleanPlay = {};
    if (raw.playCount && typeof raw.playCount === 'object' && !Array.isArray(raw.playCount)) {
      cleanQs.forEach(function (q) {
        const p = Number(raw.playCount[q.uid]);
        if (Number.isFinite(p) && p >= 0) cleanPlay[q.uid] = Math.min(2, Math.round(p));
      });
    }
    const remSec = getRemainingSec({ kind: kind, section: section, deadlineAt: deadlineAt });
    return {
      kind: kind,
      date: typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date) ? raw.date : todayLocalDate(),
      seedId: String(raw.seedId || ('exam_' + startedAt.toString(36))).slice(0, 48),
      examType: raw.examType === 'half' ? 'half' : 'full',
      fromDaily: Boolean(raw.fromDaily),
      section: section,
      listeningCount: listeningCount,
      readingCount: readingCount,
      listeningDurationSec: listeningDurationSec,
      readingDurationSec: readingDurationSec,
      listeningSecLeft: section === 'listening' ? remSec : 0,
      readingSecLeft: section === 'reading' ? remSec : readingDurationSec,
      startedAt: startedAt,
      deadlineAt: Math.round(deadlineAt),
      totalElapsedSec: Math.max(0, Math.min(14400, Math.round(Number(raw.totalElapsedSec) || 0))),
      currentIndex: currentIndex,
      questions: cleanQs,
      answers: cleanAns,
      timeByUid: cleanTime,
      playCount: cleanPlay
    };
  }

  function loadExamStoreRaw() {
    let raw = null;
    try {
      raw = localStorage.getItem(EXAM_STORE_KEY);
      if (!raw) return { version: EXAM_SCHEMA_VERSION, activeMock: null, activeTimedReading: null, abandonedMockByDate: {} };
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        if (Engine.backupCorruptStorage) Engine.backupCorruptStorage(EXAM_STORE_KEY, raw);
        return { version: EXAM_SCHEMA_VERSION, activeMock: null, activeTimedReading: null, abandonedMockByDate: {} };
      }
      // Migrate legacy single-slot { version: 1, exam } cleanly into dual-slot store
      let activeMock = parsed.activeMock ? sanitizeExamCheckpoint(parsed.activeMock, 'mock') : null;
      let activeTimedReading = parsed.activeTimedReading ? sanitizeExamCheckpoint(parsed.activeTimedReading, 'timed_reading') : null;
      if (parsed.exam && typeof parsed.exam === 'object') {
        if (parsed.exam.kind === 'mock' && !activeMock) activeMock = sanitizeExamCheckpoint(parsed.exam, 'mock');
        if (parsed.exam.kind === 'timed_reading' && !activeTimedReading) activeTimedReading = sanitizeExamCheckpoint(parsed.exam, 'timed_reading');
      }
      const abandoned = {};
      if (parsed.abandonedMockByDate && typeof parsed.abandonedMockByDate === 'object' && !Array.isArray(parsed.abandonedMockByDate)) {
        Object.keys(parsed.abandonedMockByDate).filter(function (k) { return /^\d{4}-\d{2}-\d{2}$/.test(k); }).sort().slice(-7).forEach(function (dk) {
          const rec = parsed.abandonedMockByDate[dk];
          if (rec && typeof rec === 'object') {
            abandoned[dk] = {
              full: Boolean(rec.full),
              half: Boolean(rec.half),
              any: Boolean(rec.any || rec.full || rec.half)
            };
          }
        });
      }
      return {
        version: EXAM_SCHEMA_VERSION,
        activeMock: activeMock,
        activeTimedReading: activeTimedReading,
        abandonedMockByDate: abandoned
      };
    } catch (e) {
      if (raw && Engine.backupCorruptStorage) Engine.backupCorruptStorage(EXAM_STORE_KEY, raw);
      return { version: EXAM_SCHEMA_VERSION, activeMock: null, activeTimedReading: null, abandonedMockByDate: {} };
    }
  }

  function saveExamStoreObj(storeObj) {
    try {
      storeObj.version = EXAM_SCHEMA_VERSION;
      localStorage.setItem(EXAM_STORE_KEY, JSON.stringify(storeObj));
      return { ok: true };
    } catch (e) {
      if (UI.showToast) UI.showToast('模考/限时进度写入本地存储失败，请检查存储空间');
      return { ok: false };
    }
  }

  function saveExamCheckpoint(exam, clearKind) {
    const st = loadExamStoreRaw();
    if (!exam) {
      if (clearKind === 'mock') st.activeMock = null;
      else if (clearKind === 'timed_reading') st.activeTimedReading = null;
      else { st.activeMock = null; st.activeTimedReading = null; }
      return saveExamStoreObj(st);
    }
    const clean = sanitizeExamCheckpoint(exam, exam.kind);
    if (!clean) return { ok: false };
    if (clean.kind === 'mock') st.activeMock = clean;
    else st.activeTimedReading = clean;
    return saveExamStoreObj(st);
  }

  function loadExamCheckpoint(kind) {
    const st = loadExamStoreRaw();
    if (kind === 'mock') return st.activeMock;
    if (kind === 'timed_reading') return st.activeTimedReading;
    return st.activeMock || st.activeTimedReading;
  }

  function isMockAbandonedToday(examType, dateOverride) {
    const dk = dateOverride || todayLocalDate();
    const st = loadExamStoreRaw();
    const rec = st.abandonedMockByDate && st.abandonedMockByDate[dk];
    if (!rec) return false;
    // Cross-spec abandon lock: abandoning either half or full blocks BOTH specs until tomorrow!
    return Boolean(rec.any || rec.full || rec.half);
  }

  function recordMockAbandon(examType, dateOverride) {
    const dk = dateOverride || todayLocalDate();
    const st = loadExamStoreRaw();
    if (!st.abandonedMockByDate[dk]) st.abandonedMockByDate[dk] = { full: false, half: false, any: false };
    st.abandonedMockByDate[dk].any = true;
    if (examType === 'half') st.abandonedMockByDate[dk].half = true;
    else st.abandonedMockByDate[dk].full = true;
    st.activeMock = null;
    return saveExamStoreObj(st);
  }

  function resolveOfficialAnswerKey(q) {
    const base = Engine.resolveBankItem ? Engine.resolveBankItem(q.mode, q.itemId, q.parentId, q.subIndex) : null;
    if (!base) return q;
    if (q.mode === 'listening_dictation') {
      return Object.assign({}, q, {
        spoken: base.spoken || q.spoken || '',
        answers: Array.isArray(base.answers) ? base.answers.slice() : [base.displayAnswer],
        displayAnswer: base.displayAnswer || '',
        paraphrase: base.paraphrase || null,
        explanation: base.explanation || '',
        analysis: base.analysis || null
      });
    }
    if (q.mode === 'listening_distractor') {
      return Object.assign({}, q, {
        lines: Array.isArray(base.lines) ? base.lines : q.lines,
        correctIndex: base.correctIndex,
        displayAnswer: (base.options && base.options[base.correctIndex]) || '',
        turnSignalWord: base.turnSignalWord || '',
        paraphrase: base.paraphrase || null,
        explanation: base.trapExplanation || '',
        analysis: base.analysis || null
      });
    }
    if (q.mode === 'listening_map') {
      const ms = (base.missions || [])[q.subIndex] || (base.missions || [])[0] || {};
      return Object.assign({}, q, {
        spoken: ms.spoken || q.spoken || '',
        correctPin: ms.correctPin,
        displayAnswer: '坐标 ' + (ms.correctPin || ''),
        explanation: ms.explanation || '',
        analysis: ms.analysis || null
      });
    }
    if (q.mode === 'reading_tfng') {
      const cl = (base.claims || [])[q.subIndex] || (base.claims || [])[0] || {};
      return Object.assign({}, q, {
        verdict: cl.verdict,
        displayAnswer: cl.verdict || '',
        evidenceIdx: cl.evidenceIdx,
        paraphrase: (cl.stemTerm && cl.passageTerm && cl.verdict !== 'NOT GIVEN') ? { stem: cl.stemTerm, match: cl.passageTerm } : null,
        explanation: cl.explanation || '',
        analysis: cl.analysis || null
      });
    }
    if (q.mode === 'reading_summary') {
      const tk = (base.tasks || [])[q.subIndex] || (base.tasks || [])[0] || {};
      const isPara = base.subtype === 'para_match';
      return Object.assign({}, q, {
        task: tk,
        displayAnswer: isPara ? ((tk.options && tk.options[tk.correctIndex]) || '') : String(tk.displayAnswer || ''),
        paraphrase: (tk.stemTerm && tk.passageTerm) ? { stem: tk.stemTerm, match: tk.passageTerm } : null,
        explanation: tk.explanation || '',
        analysis: tk.analysis || null
      });
    }
    if (q.mode === 'reading_heading') {
      return Object.assign({}, q, {
        correctIndex: base.correctIndex,
        displayAnswer: (base.options && base.options[base.correctIndex]) || '',
        paraphrase: base.paraphrase || null,
        explanation: base.explanation || '',
        analysis: base.analysis || null
      });
    }
    if (q.mode === 'reading_synonym') {
      const target = (base.pairs || [])[0] || {};
      const opts = Array.isArray(q.options) ? q.options : [];
      const cIdx = opts.indexOf(target.match);
      return Object.assign({}, q, {
        correctIndex: cIdx,
        displayAnswer: target.match || '',
        paraphrase: target.stem && target.match ? { stem: target.stem, match: target.match } : null,
        explanation: '核心同义改写：' + (target.stem || '') + ' ↔ ' + (target.match || '') + (target.note ? ('（' + target.note + '）') : ''),
        analysis: base.analysis || null
      });
    }
    return q;
  }

  function stopExamTimer() {
    if (examTimerId) { clearInterval(examTimerId); examTimerId = null; }
  }

  /* ==================== Question Flattener for Strict Timed Exams ==================== */
  function buildListeningPool(count) {
    const Data = global.SpireData || {};
    const out = [];
    const dict = Engine.shuffle((Data.DICTATION_BANK || []).slice());
    const dist = Engine.shuffle((Data.DISTRACTOR_BANK || []).slice());
    const maps = Engine.shuffle((Data.MAP_BANK || []).slice());

    // Target IELTS Listening mix: ~50% Dictation (Part 1/4), ~35% Distractor (Part 2/3), ~15% Map (Part 2)
    const nDict = Math.max(4, Math.round(count * 0.5));
    const nDist = Math.max(3, Math.round(count * 0.35));
    const nMap = Math.max(1, count - nDict - nDist);

    dict.slice(0, nDict).forEach(function (it) {
      out.push({
        uid: 'L_' + out.length,
        skill: 'listening',
        mode: 'listening_dictation',
        itemId: it.id,
        parentId: it.id,
        subIndex: 0,
        band: it.band || 6.0,
        sourceTag: it.sourceTag || it.part || '听力填空',
        topic: it.topic || '',
        promptTitle: '听力填空 · ' + (it.part || 'Part 1') + ' · ' + (it.topic || ''),
        wordLimit: it.wordLimit || 'ONE WORD',
        sentenceBefore: it.sentenceBefore || '',
        sentenceAfter: it.sentenceAfter || '',
        spoken: it.spoken || '',
        audioId: it.audioId || '',
        startSec: it.startSec,
        endSec: it.endSec,
        answers: Array.isArray(it.answers) ? it.answers.slice() : [it.displayAnswer],
        displayAnswer: it.displayAnswer || '',
        paraphrase: it.paraphrase || null,
        explanation: it.explanation || '',
        analysis: it.analysis || null
      });
    });

    dist.slice(0, nDist).forEach(function (it) {
      out.push({
        uid: 'L_' + out.length,
        skill: 'listening',
        mode: 'listening_distractor',
        itemId: it.id,
        parentId: it.id,
        subIndex: 0,
        band: it.band || 6.5,
        sourceTag: it.sourceTag || it.part || '听力干扰',
        topic: it.topic || '',
        promptTitle: '听力干扰选择 · ' + (it.part || 'Part 2') + ' · ' + (it.topic || ''),
        question: it.question || '',
        lines: Array.isArray(it.lines) ? it.lines : [],
        options: Array.isArray(it.options) ? it.options.slice() : [],
        correctIndex: it.correctIndex,
        displayAnswer: (it.options && it.options[it.correctIndex]) || '',
        audioId: it.audioId || '',
        startSec: it.startSec,
        endSec: it.endSec,
        turnSignalWord: it.turnSignalWord || '',
        paraphrase: it.paraphrase || null,
        explanation: it.trapExplanation || '',
        analysis: it.analysis || null
      });
    });

    let addedMap = 0;
    for (let mi = 0; mi < maps.length && addedMap < nMap; mi++) {
      const m = maps[mi];
      for (let si = 0; si < (m.missions || []).length && addedMap < nMap; si++) {
        const ms = m.missions[si];
        out.push({
          uid: 'L_' + out.length,
          skill: 'listening',
          mode: 'listening_map',
          itemId: m.id + '#' + si,
          parentId: m.id,
          subIndex: si,
          band: m.band || 6.5,
          sourceTag: m.sourceTag || m.title || '听力地图',
          topic: m.title || '',
          promptTitle: '听力地图 · ' + (m.title || '') + ' · 定位 ' + (ms.target || ''),
          target: ms.target || '',
          spoken: ms.spoken || '',
          pins: m.pins || [],
          roads: m.roads || [],
          landmarks: m.landmarks || [],
          correctPin: ms.correctPin,
          displayAnswer: '坐标 ' + ms.correctPin,
          explanation: ms.explanation || '',
          analysis: ms.analysis || null
        });
        addedMap++;
      }
    }
    return out.slice(0, count);
  }

  function buildReadingPool(count) {
    const Data = global.SpireData || {};
    const out = [];
    const tfngBank = Engine.shuffle((Data.TFNG_BANK || []).slice());
    const sumBank = Engine.shuffle((Data.SUMMARY_BANK || []).slice());
    const hdBank = Engine.shuffle((Data.HEADING_BANK || []).slice());
    const synBank = Engine.shuffle((Data.SYNONYM_BANK || []).slice());

    // Balanced 4 IELTS Reading question types: T/F/NG, Summary/Para-Match, Headings, Synonym Matching
    const nTfng = Math.max(3, Math.round(count * 0.35));
    const nSum = Math.max(3, Math.round(count * 0.3));
    const nHd = Math.max(2, Math.round(count * 0.2));
    const nSyn = Math.max(1, count - nTfng - nSum - nHd);

    let addedTfng = 0;
    for (let i = 0; i < tfngBank.length && addedTfng < nTfng; i++) {
      const p = tfngBank[i];
      for (let c = 0; c < (p.claims || []).length && addedTfng < nTfng; c++) {
        const cl = p.claims[c];
        out.push({
          uid: 'R_' + out.length,
          skill: 'reading',
          mode: 'reading_tfng',
          itemId: p.id + '#' + c,
          parentId: p.id,
          subIndex: c,
          band: p.band || 6.5,
          sourceTag: p.sourceTag || p.title || 'T/F/NG',
          topic: p.topic || '',
          title: p.title || '',
          promptTitle: '阅读判断 T/F/NG · ' + (p.title || ''),
          sentences: p.sentences || [],
          statement: cl.statement || '',
          verdict: cl.verdict,
          displayAnswer: cl.verdict,
          evidenceIdx: cl.evidenceIdx,
          paraphrase: (cl.stemTerm && cl.passageTerm && cl.verdict !== 'NOT GIVEN') ? { stem: cl.stemTerm, match: cl.passageTerm } : null,
          explanation: cl.explanation || '',
          analysis: cl.analysis || null
        });
        addedTfng++;
      }
    }

    let addedSum = 0;
    for (let i = 0; i < sumBank.length && addedSum < nSum; i++) {
      const p = sumBank[i];
      for (let t = 0; t < (p.tasks || []).length && addedSum < nSum; t++) {
        const tk = p.tasks[t];
        const isPara = p.subtype === 'para_match';
        const isWb = !isPara && p.inputMode === 'wordbank';
        out.push({
          uid: 'R_' + out.length,
          skill: 'reading',
          mode: 'reading_summary',
          subtype: p.subtype,
          inputMode: p.inputMode,
          itemId: p.id + '#' + t,
          parentId: p.id,
          subIndex: t,
          band: p.band || 6.5,
          sourceTag: p.sourceTag || p.topic || '摘要填空',
          topic: p.topic || '',
          title: p.title || '',
          promptTitle: (isPara ? '段落信息匹配 · ' : '摘要填空 · ') + (p.title || ''),
          paragraphs: p.paragraphs || [],
          task: tk,
          displayAnswer: isPara ? ((tk.options && tk.options[tk.correctIndex]) || '') : String(tk.displayAnswer || ''),
          paraphrase: (tk.stemTerm && tk.passageTerm) ? { stem: tk.stemTerm, match: tk.passageTerm } : null,
          explanation: tk.explanation || '',
          analysis: tk.analysis || null
        });
        addedSum++;
      }
    }

    hdBank.slice(0, nHd).forEach(function (it) {
      out.push({
        uid: 'R_' + out.length,
        skill: 'reading',
        mode: 'reading_heading',
        itemId: it.id,
        parentId: it.id,
        subIndex: 0,
        band: it.band || 6.5,
        sourceTag: it.sourceTag || it.topic || '段落主旨',
        topic: it.topic || '',
        promptTitle: '段落主旨匹配 · ' + (it.topic || ''),
        paragraph: it.paragraph || '',
        options: Array.isArray(it.options) ? it.options.slice() : [],
        correctIndex: it.correctIndex,
        displayAnswer: (it.options && it.options[it.correctIndex]) || '',
        paraphrase: it.paraphrase || null,
        explanation: it.explanation || '',
        analysis: it.analysis || null
      });
    });

    // Convert Synonym pairs into crisp 4-choice Academic Paraphrase questions for exam flow
    for (let si = 0; si < synBank.length && out.length < count; si++) {
      const sb = synBank[si];
      const pairs = sb.pairs || [];
      if (pairs.length < 3) continue;
      const target = pairs[0];
      const opts = Engine.shuffle(pairs.slice(0, 4).map(function (p) { return p.match; }));
      const cIdx = opts.indexOf(target.match);
      out.push({
        uid: 'R_' + out.length,
        skill: 'reading',
        mode: 'reading_synonym',
        itemId: sb.id,
        parentId: sb.id,
        subIndex: 0,
        band: sb.band || 6.5,
        sourceTag: sb.sourceTag || sb.topic || '同义替换',
        topic: sb.topic || '',
        promptTitle: '同义替换识别 · ' + (sb.topic || ''),
        stemWord: target.stem,
        options: opts,
        correctIndex: cIdx,
        displayAnswer: target.match,
        paraphrase: { stem: target.stem, match: target.match },
        explanation: '核心同义改写：' + target.stem + ' ↔ ' + target.match + (target.note ? ('（' + target.note + '）') : ''),
        analysis: sb.analysis || null
      });
    }

    return out.slice(0, count);
  }

  /* ==================== Launchers: Mock Exam & 20-Min Timed Reading ==================== */
  function openMockExam(replaceHistory, opts) {
    const o = opts || {};
    if (UI.isErrorTagGateBlocked && UI.isErrorTagGateBlocked('mock')) {
      if (state.view !== 'title' && !(UI.hasActiveUntaggedFeedback && UI.hasActiveUntaggedFeedback())) UI.renderTitle(true);
      return;
    }
    if (UI.leaveFocusChrome) UI.leaveFocusChrome();
    if (UI.cancelPendingAi) UI.cancelPendingAi();
    if (global.SpireVocabTrainer) global.SpireVocabTrainer.unmount();
    Sound.stopSpeech(); UI.stopWaveAnim(); UI.stopRoundTimer();
    if (global.SpireArena) global.SpireArena.detach();
    stopExamTimer();

    state.view = 'mock';
    state.combat = null;
    UI.updateTopHud();
    if (UI.syncRoute) UI.syncRoute({ key: 'mock', view: 'mock', hash: '#mock' }, Boolean(replaceHistory));

    const saved = loadExamCheckpoint('mock');
    if (saved && !o.fresh) {
      activeExam = saved;
      activeExam.qEnteredAt = Date.now();
      // Strictly enforce wall-clock deadline across page closes / sleep!
      const rem = getRemainingSec(activeExam);
      if (rem <= 0) {
        if (activeExam.section === 'listening') {
          const overflowMs = Math.max(0, Date.now() - activeExam.deadlineAt);
          activeExam.section = 'reading';
          activeExam.currentIndex = activeExam.listeningCount;
          activeExam.deadlineAt = Date.now() + activeExam.readingDurationSec * 1000 - overflowMs;
          if (getRemainingSec(activeExam) <= 0) {
            submitActiveExam(true);
            return;
          }
          saveExamCheckpoint(activeExam);
          UI.showToast('离页期间听力时间已到，已自动切换至阅读限时考场并扣减超时！');
        } else {
          submitActiveExam(true);
          return;
        }
      }
      renderActiveExamStage();
      startExamTicker();
      return;
    }

    renderMockBriefing();
  }

  function openTimedReading(replaceHistory, opts) {
    const o = opts || {};
    if (UI.isErrorTagGateBlocked && UI.isErrorTagGateBlocked('timed_reading')) {
      if (state.view !== 'title' && !(UI.hasActiveUntaggedFeedback && UI.hasActiveUntaggedFeedback())) UI.renderTitle(true);
      return;
    }
    if (UI.leaveFocusChrome) UI.leaveFocusChrome();
    if (UI.cancelPendingAi) UI.cancelPendingAi();
    if (global.SpireVocabTrainer) global.SpireVocabTrainer.unmount();
    Sound.stopSpeech(); UI.stopWaveAnim(); UI.stopRoundTimer();
    if (global.SpireArena) global.SpireArena.detach();
    stopExamTimer();

    state.view = 'timed_reading';
    state.combat = null;
    UI.updateTopHud();
    if (UI.syncRoute) UI.syncRoute({ key: 'timed_reading', view: 'timed_reading', hash: '#timed-reading' }, Boolean(replaceHistory));

    const saved = loadExamCheckpoint('timed_reading');
    if (saved && !o.fresh) {
      activeExam = saved;
      activeExam.qEnteredAt = Date.now();
      if (getRemainingSec(activeExam) <= 0) {
        submitActiveExam(true);
        return;
      }
      renderActiveExamStage();
      startExamTicker();
      return;
    }

    startNewTimedReading(Boolean(o.fromDaily));
  }

  function renderMockBriefing() {
    const meta = Engine.loadMeta();
    const cal = meta.bandCalibration || { sampleCount: 0 };
    const isSat = global.SpireDiscipline && global.SpireDiscipline.getWeekdayKey() === 'sat';
    const historyHtml = (meta.mockHistory && meta.mockHistory.length)
      ? '<table class="codex-table" style="margin-top:12px;"><thead><tr><th>日期</th><th>规格</th><th>听力</th><th>阅读</th><th>模考均分</th></tr></thead><tbody>' +
        meta.mockHistory.slice(0, 6).map(function (m) {
          return '<tr><td>' + Engine.escapeHtml(m.date) + '</td><td>' + (m.examType === 'half' ? '半程速测' : '标准整套') + '</td><td>' + m.listeningCorrect + '/' + m.listeningTotal + ' (<strong>' + m.listeningBand.toFixed(1) + '</strong>)</td><td>' + m.readingCorrect + '/' + m.readingTotal + ' (<strong>' + m.readingBand.toFixed(1) + '</strong>)</td><td><strong>Band ' + m.overallBand.toFixed(1) + '</strong></td></tr>';
        }).join('') + '</tbody></table>'
      : '<p class="muted-note" style="margin-top:8px;">尚未参加过整套限时模考。完成首次模考后，系统将用真实模考 Band 校准七维 Elo → 预估 Band 映射。</p>';

    $('stage').innerHTML =
      '<div class="room-center"><section class="room-sheet exam-briefing-card">' +
        '<h2>' + (isSat ? '周六固定模考日 · 雅思听读严格限时模考' : '雅思听读严格限时整套模考') + '</h2>' +
        '<p class="room-lead">还原考场节奏：全程无提示、无中途解析、到时自动交卷。交卷后自动按雅思 40 题评分表折算 Band，并校准你的七维 Elo → Band 映射。</p>' +
        '<div class="exam-mode-grid">' +
          '<div class="exam-mode-card">' +
            '<h3>标准整套模考（周六推荐）</h3>' +
            '<p class="muted-note">听力 20 题（严格限时 25 分钟）→ 阅读 20 题（严格限时 40 分钟），共 40 题。</p>' +
            '<button type="button" class="primary-btn" id="startFullMockBtn">开始标准整套模考（65 分钟）</button>' +
          '</div>' +
          '<div class="exam-mode-card">' +
            '<h3>半程速测模考（平日校准）</h3>' +
            '<p class="muted-note">听力 10 题（严格限时 12 分钟）→ 阅读 10 题（严格限时 20 分钟），共 20 题。</p>' +
            '<button type="button" class="ghost-btn" id="startHalfMockBtn">开始半程速测模考（32 分钟）</button>' +
          '</div>' +
        '</div>' +
        '<div class="report-detail-box" style="margin-top:16px;">' +
          '<strong>当前 Elo 校准状态：</strong>' +
          (cal.sampleCount > 0
            ? ('已由 ' + cal.sampleCount + ' 次限时模考校准（听力偏置 ' + (cal.listeningOffset >= 0 ? '+' : '') + cal.listeningOffset + ' · 阅读偏置 ' + (cal.readingOffset >= 0 ? '+' : '') + cal.readingOffset + '）')
            : '未校准（采用理论 Elo 曲线，建议本周六完成首次模考校准）') +
          historyHtml +
        '</div>' +
      '</section></div>';

    if ($('startFullMockBtn')) $('startFullMockBtn').addEventListener('click', function () { Sound.SFX.click(); startNewMockExam('full'); });
    if ($('startHalfMockBtn')) $('startHalfMockBtn').addEventListener('click', function () { Sound.SFX.click(); startNewMockExam('half'); });
  }

  function startNewMockExam(examType) {
    const isHalf = examType === 'half';
    const cleanType = isHalf ? 'half' : 'full';
    if (isMockAbandonedToday(cleanType)) {
      UI.showToast('今日已放弃过模考，为防刷题探卷，今日全部规格模考已锁定，将于明日重新开放！');
      return { ok: false, blockedByAbandon: true };
    }
    const lCount = isHalf ? 10 : 20;
    const rCount = isHalf ? 10 : 20;
    const lQs = buildListeningPool(lCount);
    const rQs = buildReadingPool(rCount);
    const questions = lQs.concat(rQs).map(stripQuestionAnswers).filter(Boolean);
    const lDur = isHalf ? 12 * 60 : 25 * 60;
    const rDur = isHalf ? 20 * 60 : 40 * 60;
    const now = Date.now();
    // Clean up any stale orphan mock exam scopes (preserving any active timed_reading checkpoint)
    if (global.SpireAnnotator && global.SpireAnnotator.clearScopesByPrefix) {
      const ck = loadExamStoreRaw();
      const keepEx = (ck.activeTimedReading && ck.activeTimedReading.seedId) ? ['exam:' + ck.activeTimedReading.seedId + ':'] : [];
      global.SpireAnnotator.clearScopesByPrefix('exam:mock_', keepEx);
    }

    activeExam = {
      kind: 'mock',
      date: todayLocalDate(),
      seedId: 'mock_' + now.toString(36),
      examType: cleanType,
      section: 'listening', // 'listening' -> 'reading'
      listeningCount: lQs.length,
      readingCount: rQs.length,
      listeningDurationSec: lDur,
      readingDurationSec: rDur,
      listeningSecLeft: lDur,
      readingSecLeft: rDur,
      startedAt: now,
      deadlineAt: now + lDur * 1000,
      totalElapsedSec: 0,
      currentIndex: 0,
      questions: questions,
      answers: {},       // { [uid]: string | number }
      timeByUid: {},     // { [uid]: ms }
      playCount: {},     // { [uid]: number }
      qEnteredAt: now
    };
    saveExamCheckpoint(activeExam);
    renderActiveExamStage();
    startExamTicker();
    return { ok: true, exam: activeExam };
  }

  function startNewTimedReading(fromDaily) {
    const rQs = buildReadingPool(12).map(stripQuestionAnswers).filter(Boolean);
    const rDur = 20 * 60; // Strictly 20 minutes per passage
    const now = Date.now();
    // Clean up any stale orphan timed_reading scopes (preserving any active mock checkpoint)
    if (global.SpireAnnotator && global.SpireAnnotator.clearScopesByPrefix) {
      const ck = loadExamStoreRaw();
      const keepEx = (ck.activeMock && ck.activeMock.seedId) ? ['exam:' + ck.activeMock.seedId + ':'] : [];
      global.SpireAnnotator.clearScopesByPrefix('exam:tr_', keepEx);
    }
    activeExam = {
      kind: 'timed_reading',
      date: todayLocalDate(),
      seedId: 'tr_' + now.toString(36),
      fromDaily: Boolean(fromDaily),
      section: 'reading',
      listeningCount: 0,
      readingCount: rQs.length,
      listeningDurationSec: 0,
      readingDurationSec: rDur,
      listeningSecLeft: 0,
      readingSecLeft: rDur,
      startedAt: now,
      deadlineAt: now + rDur * 1000,
      totalElapsedSec: 0,
      currentIndex: 0,
      questions: rQs,
      answers: {},
      timeByUid: {},
      playCount: {},
      qEnteredAt: now
    };
    saveExamCheckpoint(activeExam);
    renderActiveExamStage();
    startExamTicker();
    return { ok: true, exam: activeExam };
  }

  function flushCurrentQuestionTime() {
    if (!activeExam || !activeExam.questions || !activeExam.qEnteredAt) return;
    const q = activeExam.questions[activeExam.currentIndex];
    if (!q) return;
    const delta = Math.max(0, Math.min(180000, Date.now() - activeExam.qEnteredAt));
    activeExam.timeByUid[q.uid] = (activeExam.timeByUid[q.uid] || 0) + delta;
    activeExam.qEnteredAt = Date.now();
  }

  function tickExamOnce(nowMsOverride) {
    if (!activeExam) { stopExamTimer(); return { active: false }; }
    if (!nowMsOverride && state.view !== 'mock' && state.view !== 'timed_reading') {
      stopExamTimer();
      return { active: false };
    }
    const now = Number(nowMsOverride) > 0 ? Number(nowMsOverride) : Date.now();
    activeExam.totalElapsedSec = Math.max(activeExam.totalElapsedSec + 1, Math.floor((now - (activeExam.startedAt || now)) / 1000));
    const rem = getRemainingSec(activeExam, now);
    if (activeExam.kind === 'mock' && activeExam.section === 'listening') {
      activeExam.listeningSecLeft = rem;
      if ($('examClockVal')) $('examClockVal').textContent = formatMmSs(rem);
      if (rem <= 0) {
        // Deduct listening sleep/background overflow from Reading section deadline!
        const overflowMs = Math.max(0, now - (activeExam.deadlineAt || now));
        transitionMockToReading(true, overflowMs, now);
        return { active: Boolean(activeExam), transitioned: true, overflowMs: overflowMs };
      }
    } else {
      activeExam.readingSecLeft = rem;
      if ($('examClockVal')) $('examClockVal').textContent = formatMmSs(rem);
      if (rem <= 0) {
        submitActiveExam(true);
        return { active: false, submitted: true };
      }
    }
    if (activeExam.totalElapsedSec % 10 === 0) saveExamCheckpoint(activeExam);
    return { active: true, remainingSec: rem };
  }

  function startExamTicker() {
    stopExamTimer();
    examTimerId = setInterval(function () { tickExamOnce(); }, 1000);
  }

  function transitionMockToReading(autoByTimer, overflowMs, nowMsOverride) {
    if (!activeExam || activeExam.kind !== 'mock') return;
    flushCurrentQuestionTime();
    Sound.stopSpeech();
    const now = Number(nowMsOverride) > 0 ? Number(nowMsOverride) : Date.now();
    const rDur = activeExam.readingDurationSec || (activeExam.examType === 'half' ? 20 * 60 : 40 * 60);
    const over = Math.max(0, Number(overflowMs) || 0);
    activeExam.section = 'reading';
    activeExam.currentIndex = activeExam.listeningCount;
    activeExam.deadlineAt = now + rDur * 1000 - over;
    const remR = getRemainingSec(activeExam, now);
    activeExam.readingSecLeft = remR;
    activeExam.qEnteredAt = now;
    if (remR <= 0) {
      submitActiveExam(true);
      return;
    }
    saveExamCheckpoint(activeExam);
    UI.showToast(autoByTimer ? (over > 5000 ? '听力时间已过，已自动切入阅读限时考场并扣减超时！' : '听力时间到！自动切入阅读限时考场') : '听力已交卷，进入阅读限时考场');
    renderActiveExamStage();
  }

  function getActiveSectionSlice() {
    if (!activeExam) return { start: 0, end: 0 };
    if (activeExam.kind === 'mock') {
      return activeExam.section === 'listening'
        ? { start: 0, end: activeExam.listeningCount }
        : { start: activeExam.listeningCount, end: activeExam.questions.length };
    }
    return { start: 0, end: activeExam.questions.length };
  }

  function renderActiveExamStage() {
    if (!activeExam) return;
    const q = activeExam.questions[activeExam.currentIndex];
    if (!q) return;
    const slice = getActiveSectionSlice();
    const secLabel = activeExam.kind === 'timed_reading'
      ? '阅读整篇严格限时（20 分钟/篇）'
      : (activeExam.section === 'listening' ? '模考 · 第一部分：雅思听力' : '模考 · 第二部分：雅思阅读');
    const secLeft = getRemainingSec(activeExam);

    const navHtml = [];
    let answeredInSec = 0;
    for (let i = slice.start; i < slice.end; i++) {
      const item = activeExam.questions[i];
      const val = activeExam.answers[item.uid];
      const hasAns = val !== undefined && String(val).trim() !== '';
      if (hasAns) answeredInSec++;
      const cls = 'exam-q-pill' + (i === activeExam.currentIndex ? ' active' : '') + (hasAns ? ' answered' : '');
      navHtml.push('<button type="button" class="' + cls + '" data-exam-jump="' + i + '">' + (i - slice.start + 1) + '</button>');
    }

    const qNumInSec = activeExam.currentIndex - slice.start + 1;
    const secTotal = slice.end - slice.start;
    const curVal = activeExam.answers[q.uid];

    const submitSectionBtn = (activeExam.kind === 'mock' && activeExam.section === 'listening')
      ? '<button type="button" class="primary-btn" id="examNextSectionBtn">提交听力，进入阅读 →</button>'
      : '<button type="button" class="primary-btn" id="examFinishBtn">交卷并生成评分报告</button>';

    $('stage').innerHTML =
      '<div class="focus-stage-shell">' +
        '<header class="focus-topbar exam-topbar">' +
          '<div class="focus-topbar-left">' +
            '<strong class="focus-seg-name">' + Engine.escapeHtml(secLabel) + '</strong>' +
            '<span class="muted-note">第 ' + qNumInSec + '/' + secTotal + ' 题 · 本部分已答 ' + answeredInSec + '/' + secTotal + ' 题（严格限时，无提示）</span>' +
          '</div>' +
          '<div class="focus-topbar-right">' +
            '<span class="exam-clock-badge' + (secLeft <= 120 ? ' urgent' : '') + '">剩余 <strong id="examClockVal">' + formatMmSs(secLeft) + '</strong></span>' +
            submitSectionBtn +
            '<button type="button" class="ghost-btn danger-btn" id="examAbortBtn">放弃本场</button>' +
          '</div>' +
          '<div class="exam-nav-strip" role="navigation" aria-label="题号导航">' + navHtml.join('') + '</div>' +
        '</header>' +
        '<section class="encounter-desk">' +
          renderExamQuestionBody(q, curVal) +
          '<div class="exam-foot-nav">' +
            '<button type="button" class="ghost-btn" id="examPrevQBtn"' + (activeExam.currentIndex <= slice.start ? ' disabled' : '') + '>← 上一题</button>' +
            '<span class="muted-note">' + Engine.escapeHtml(q.sourceTag || '') + '</span>' +
            '<button type="button" class="primary-btn" id="examNextQBtn"' + (activeExam.currentIndex >= slice.end - 1 ? ' disabled' : '') + '>下一题 →</button>' +
          '</div>' +
        '</section>' +
      '</div>';

    bindActiveExamEvents(q, slice);
    if (global.SpireAnnotator && global.SpireAnnotator.mountIn) global.SpireAnnotator.mountIn($('stage'));
  }

  function renderExamQuestionBody(q, curVal) {
    const head = '<div class="encounter-head"><h2>' + Engine.escapeHtml(q.promptTitle) + '</h2><span class="encounter-sub">' + Engine.escapeHtml((Engine.ROOM_META[q.mode] && Engine.ROOM_META[q.mode].label) || q.mode) + '</span></div>';
    const examScopeKey = 'exam:' + (activeExam && activeExam.seedId ? activeExam.seedId : 'cur') + ':' + (q.parentId || q.itemId || q.uid);

    if (q.mode === 'listening_dictation') {
      const plays = activeExam.playCount[q.uid] || 0;
      return head +
        '<div class="audio-console">' +
          '<button type="button" class="primary-btn" id="examPlayAudioBtn"' + (plays >= 2 ? ' disabled' : '') + '>▶ 播放考场音频（已听 ' + plays + '/2 次）</button>' +
          '<span class="muted-note">字数要求：' + Engine.escapeHtml(q.wordLimit) + '</span>' +
        '</div>' +
        '<p class="dictation-prompt">' + Engine.escapeHtml(q.sentenceBefore) + '<span class="blank-slot">' + (curVal ? Engine.escapeHtml(curVal) : '________') + '</span>' + Engine.escapeHtml(q.sentenceAfter) + '</p>' +
        '<input type="text" id="examTextInput" class="text-input" value="' + Engine.escapeHtml(curVal || '') + '" placeholder="输入听到的答案词（自动保存）" autocomplete="off" spellcheck="false">';
    }

    if (q.mode === 'listening_distractor') {
      const plays = activeExam.playCount[q.uid] || 0;
      const opts = (q.options || []).map(function (opt, idx) {
        return '<button type="button" class="option-card' + (Number(curVal) === idx ? ' exam-picked' : '') + '" data-exam-opt="' + idx + '"><span class="opt-key">' + (idx + 1) + '</span><span>' + Engine.escapeHtml(opt) + '</span></button>';
      }).join('');
      return head +
        '<div class="audio-console"><button type="button" class="primary-btn" id="examPlayAudioBtn"' + (plays >= 2 ? ' disabled' : '') + '>▶ 播放考场对话（已听 ' + plays + '/2 次）</button><span class="muted-note">严格盲听，交卷后开放原文精听</span></div>' +
        '<p class="question-stem">' + Engine.escapeHtml(q.question) + '</p>' +
        '<div class="option-grid">' + opts + '</div>';
    }

    if (q.mode === 'listening_map') {
      const plays = activeExam.playCount[q.uid] || 0;
      const roadsSvg = (q.roads || []).map(function (rd) { return '<line class="tmap-road" x1="' + rd.x1 + '" y1="' + rd.y1 + '" x2="' + rd.x2 + '" y2="' + rd.y2 + '"/>'; }).join('');
      const lmSvg = (q.landmarks || []).map(function (lm) { return '<rect class="tmap-landmark ' + lm.kind + '" x="' + (lm.x - lm.w / 2) + '" y="' + (lm.y - lm.h / 2) + '" width="' + lm.w + '" height="' + lm.h + '" rx="6"/><text class="tmap-label" x="' + lm.x + '" y="' + lm.y + '">' + Engine.escapeHtml(lm.label) + '</text>'; }).join('');
      const pinsSvg = (q.pins || []).map(function (pin) {
        return '<g class="tmap-pin' + (curVal === pin.id ? ' pin-correct' : '') + '" data-exam-pin="' + Engine.escapeHtml(pin.id) + '" tabindex="0" role="button"><circle cx="' + pin.x + '" cy="' + pin.y + '" r="17"/><text x="' + pin.x + '" y="' + pin.y + '">' + Engine.escapeHtml(pin.id) + '</text></g>';
      }).join('');
      return head +
        '<div class="map-room-grid">' +
          '<svg class="tactical-map-svg" viewBox="0 0 560 320">' + roadsSvg + lmSvg + pinsSvg + '</svg>' +
          '<div><div class="audio-console"><button type="button" class="primary-btn" id="examPlayAudioBtn"' + (plays >= 2 ? ' disabled' : '') + '>▶ 播放方位指引（已听 ' + plays + '/2 次）</button></div>' +
          '<p class="question-stem">点击左侧地图上 <strong>' + Engine.escapeHtml(q.target) + '</strong> 对应坐标（当前已选：<strong>' + Engine.escapeHtml(curVal || '未选') + '</strong>）。</p></div>' +
        '</div>';
    }

    if (q.mode === 'reading_tfng') {
      const sents = (q.sentences || []).map(function (s) { return '<div class="passage-sentence is-selectable" data-ann-block="s-' + s.idx + '"><span class="sent-num">[' + s.idx + ']</span><span class="ann-text">' + Engine.escapeHtml(s.text) + '</span></div>'; }).join('');
      return head +
        '<div class="reading-ann-root" data-ann-scope="' + Engine.escapeHtml(examScopeKey) + '">' +
          '<div class="verdict-grid">' +
            '<article class="passage-box"><h3 class="passage-title">' + Engine.escapeHtml(q.title) + '</h3>' + sents + '</article>' +
            '<div class="claim-box"><div class="claim-card" data-ann-block="claim-' + q.subIndex + '"><p class="claim-text ann-text">' + Engine.escapeHtml(q.statement) + '</p></div>' +
              '<div class="stamp-row">' +
                ['TRUE', 'FALSE', 'NOT GIVEN'].map(function (v) {
                  return '<button type="button" class="stamp-btn' + (curVal === v ? ' exam-picked' : '') + '" data-exam-str="' + v + '">' + v + '</button>';
                }).join('') +
              '</div></div></div>' +
        '</div>';
    }

    if (q.mode === 'reading_summary') {
      const tk = q.task || {};
      const paras = (q.paragraphs || []).map(function (p) { return '<div class="para-block" data-ann-block="p-' + Engine.escapeHtml(p.label) + '"><span class="para-tag">[' + Engine.escapeHtml(p.label) + ']</span><span class="ann-text">' + Engine.escapeHtml(p.text) + '</span></div>'; }).join('');
      let right = '';
      if (q.subtype === 'para_match') {
        const opts = (tk.options || []).map(function (o, idx) {
          return '<button type="button" class="option-card' + (Number(curVal) === idx ? ' exam-picked' : '') + '" data-exam-opt="' + idx + '"><span class="opt-key">' + (idx + 1) + '</span><span>' + Engine.escapeHtml(o) + '</span></button>';
        }).join('');
        right = '<div class="claim-card" data-ann-block="pm-' + q.subIndex + '"><p class="claim-text ann-text">' + Engine.escapeHtml(tk.statement) + '</p></div><div class="option-grid">' + opts + '</div>';
      } else if (q.inputMode === 'wordbank') {
        const wbs = (tk.wordBank || []).map(function (w, idx) {
          return '<button type="button" class="wordbank-chip' + (curVal === w ? ' exam-picked' : '') + '" data-exam-str="' + Engine.escapeHtml(w) + '"><span class="opt-key">' + (idx + 1) + '</span><span>' + Engine.escapeHtml(w) + '</span></button>';
        }).join('');
        right = '<div class="summary-card"><p class="summary-body"><span data-ann-block="sb-' + q.subIndex + '"><span class="ann-text">' + Engine.escapeHtml(tk.summaryBefore) + '</span></span><span class="blank-slot">' + Engine.escapeHtml(curVal || '________') + '</span><span data-ann-block="sa-' + q.subIndex + '"><span class="ann-text">' + Engine.escapeHtml(tk.summaryAfter) + '</span></span></p></div><div class="wordbank-grid">' + wbs + '</div>';
      } else {
        right = '<div class="summary-card"><p class="summary-body"><span data-ann-block="sb-' + q.subIndex + '"><span class="ann-text">' + Engine.escapeHtml(tk.summaryBefore) + '</span></span><span class="blank-slot">' + Engine.escapeHtml(curVal || '________') + '</span><span data-ann-block="sa-' + q.subIndex + '"><span class="ann-text">' + Engine.escapeHtml(tk.summaryAfter) + '</span></span></p></div>' +
          '<input type="text" id="examTextInput" class="text-input" value="' + Engine.escapeHtml(curVal || '') + '" placeholder="输入原文原词（' + Engine.escapeHtml(tk.wordLimit || 'ONE WORD') + '）" autocomplete="off" spellcheck="false">';
      }
      return head + '<div class="reading-ann-root" data-ann-scope="' + Engine.escapeHtml(examScopeKey) + '"><div class="verdict-grid"><article class="passage-box"><h3 class="passage-title">' + Engine.escapeHtml(q.title) + '</h3>' + paras + '</article><div class="claim-box">' + right + '</div></div></div>';
    }

    if (q.mode === 'reading_heading') {
      const opts = (q.options || []).map(function (o, idx) {
        return '<button type="button" class="option-card' + (Number(curVal) === idx ? ' exam-picked' : '') + '" data-exam-opt="' + idx + '"><span class="opt-key">' + (idx + 1) + '</span><span>' + Engine.escapeHtml(o) + '</span></button>';
      }).join('');
      return head + '<div class="reading-ann-root" data-ann-scope="' + Engine.escapeHtml(examScopeKey) + '"><div class="heading-passage" data-ann-block="h-0"><span class="ann-text">' + Engine.escapeHtml(q.paragraph) + '</span></div></div><p class="question-stem">选出最准确概括本段主旨的标题：</p><div class="option-grid">' + opts + '</div>';
    }

    // reading_synonym
    const opts = (q.options || []).map(function (o, idx) {
      return '<button type="button" class="option-card' + (Number(curVal) === idx ? ' exam-picked' : '') + '" data-exam-opt="' + idx + '"><span class="opt-key">' + (idx + 1) + '</span><span>' + Engine.escapeHtml(o) + '</span></button>';
    }).join('');
    return head + '<p class="question-stem">选出与题干核心词 <strong>「' + Engine.escapeHtml(q.stemWord) + '」</strong> 最精准对应的雅思同义替换：</p><div class="option-grid">' + opts + '</div>';
  }

  function playExamQuestionAudio(q) {
    if (!q || !activeExam) return;
    const plays = activeExam.playCount[q.uid] || 0;
    if (plays >= 2) { UI.showToast('考场规则：每题音频最多播报 2 次'); return; }
    activeExam.playCount[q.uid] = plays + 1;
    saveExamCheckpoint(activeExam);
    const btn = $('examPlayAudioBtn');
    if (btn) {
      btn.textContent = '▶ 播放考场音频（已听 ' + activeExam.playCount[q.uid] + '/2 次）';
      if (activeExam.playCount[q.uid] >= 2) btn.disabled = true;
    }
    // Hydrate audio spoken/lines from authoritative SpireData at playback time (transcripts are stripped from localStorage!)
    const fullQ = resolveOfficialAnswerKey(q);
    const useClip = Boolean(fullQ.audioId && typeof fullQ.startSec === 'number' && typeof fullQ.endSec === 'number' && Sound.hasAudioClip(fullQ.audioId));
    if (useClip) {
      Sound.speakClip(fullQ.audioId, fullQ.startSec, fullQ.endSec, { rate: 1.0, lines: fullQ.lines || null });
    } else if (fullQ.mode === 'listening_distractor' && Array.isArray(fullQ.lines) && fullQ.lines.length) {
      Sound.speakDialogue(fullQ.lines, { rate: 1.0 });
    } else if (fullQ.spoken) {
      Sound.speakText(fullQ.spoken, { rate: 1.0 });
    }
  }

  function bindActiveExamEvents(q, slice) {
    document.querySelectorAll('[data-exam-jump]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (global.SpireAnnotator && global.SpireAnnotator.closeOverlays) global.SpireAnnotator.closeOverlays();
        flushCurrentQuestionTime();
        Sound.stopSpeech();
        activeExam.currentIndex = Number(btn.getAttribute('data-exam-jump'));
        saveExamCheckpoint(activeExam);
        renderActiveExamStage();
      });
    });

    if ($('examPrevQBtn')) $('examPrevQBtn').addEventListener('click', function () {
      if (activeExam.currentIndex <= slice.start) return;
      if (global.SpireAnnotator && global.SpireAnnotator.closeOverlays) global.SpireAnnotator.closeOverlays();
      flushCurrentQuestionTime(); Sound.stopSpeech();
      activeExam.currentIndex -= 1; saveExamCheckpoint(activeExam); renderActiveExamStage();
    });
    if ($('examNextQBtn')) $('examNextQBtn').addEventListener('click', function () {
      if (activeExam.currentIndex >= slice.end - 1) return;
      if (global.SpireAnnotator && global.SpireAnnotator.closeOverlays) global.SpireAnnotator.closeOverlays();
      flushCurrentQuestionTime(); Sound.stopSpeech();
      activeExam.currentIndex += 1; saveExamCheckpoint(activeExam); renderActiveExamStage();
    });
    if ($('examPlayAudioBtn')) $('examPlayAudioBtn').addEventListener('click', function () { playExamQuestionAudio(q); });

    const txt = $('examTextInput');
    if (txt) {
      txt.focus();
      txt.addEventListener('input', function () {
        activeExam.answers[q.uid] = txt.value;
        saveExamCheckpoint(activeExam);
      });
    }
    document.querySelectorAll('[data-exam-opt]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        Sound.SFX.click();
        activeExam.answers[q.uid] = Number(btn.getAttribute('data-exam-opt'));
        saveExamCheckpoint(activeExam);
        renderActiveExamStage();
      });
    });
    document.querySelectorAll('[data-exam-str]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        Sound.SFX.click();
        activeExam.answers[q.uid] = btn.getAttribute('data-exam-str');
        saveExamCheckpoint(activeExam);
        renderActiveExamStage();
      });
    });
    document.querySelectorAll('[data-exam-pin]').forEach(function (pin) {
      const pick = function () {
        Sound.SFX.click();
        activeExam.answers[q.uid] = pin.getAttribute('data-exam-pin');
        saveExamCheckpoint(activeExam);
        renderActiveExamStage();
      };
      pin.addEventListener('click', pick);
      pin.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
    });

    if ($('examNextSectionBtn')) $('examNextSectionBtn').addEventListener('click', function () {
      if (window.confirm('提交听力部分后将立即进入阅读限时考场，不能再返回修改听力答案。确定提交？')) {
        transitionMockToReading(false);
      }
    });
    if ($('examFinishBtn')) $('examFinishBtn').addEventListener('click', function () {
      if (window.confirm('确定交卷并生成严格限时评分与诊断报告？')) {
        submitActiveExam(false);
      }
    });
    if ($('examAbortBtn')) $('examAbortBtn').addEventListener('click', function () {
      const warnText = activeExam && activeExam.kind === 'mock'
        ? '确定放弃本场模考？放弃后今日全部规格模考均将锁定至明日零点，当前未交卷进度将被清除。'
        : '确定放弃本场限时测验？当前未交卷进度将被清除。';
      if (window.confirm(warnText)) {
        const curKind = activeExam ? activeExam.kind : null;
        const curType = activeExam ? activeExam.examType : 'full';
        const curSeedId = activeExam ? activeExam.seedId : '';
        if (global.SpireAnnotator && global.SpireAnnotator.closeOverlays) global.SpireAnnotator.closeOverlays();
        if (curSeedId && global.SpireAnnotator && global.SpireAnnotator.clearScopesByPrefix) {
          global.SpireAnnotator.clearScopesByPrefix('exam:' + curSeedId + ':');
        }
        stopExamTimer(); Sound.stopSpeech();
        activeExam = null;
        if (curKind === 'mock') recordMockAbandon(curType);
        else saveExamCheckpoint(null, curKind);
        UI.renderTitle();
      }
    });
  }

  /* ==================== Grading, Elo Calibration & Post-Exam Mistake Review ==================== */
  function evaluateExamQuestion(q, userVal) {
    const empty = userVal === undefined || String(userVal).trim() === '';
    if (empty) return { ok: false, userDisplay: '(未作答)' };

    if (q.mode === 'listening_dictation') {
      return { ok: Engine.checkDictationAnswer(String(userVal), q.answers), userDisplay: String(userVal).trim() };
    }
    if (q.mode === 'listening_distractor' || q.mode === 'reading_heading' || q.mode === 'reading_synonym') {
      const idx = Number(userVal);
      return { ok: idx === q.correctIndex, userDisplay: (q.options && q.options[idx]) || String(userVal) };
    }
    if (q.mode === 'listening_map') {
      return { ok: String(userVal) === String(q.correctPin), userDisplay: '坐标 ' + String(userVal) };
    }
    if (q.mode === 'reading_tfng') {
      return { ok: String(userVal) === String(q.verdict), userDisplay: String(userVal) };
    }
    if (q.mode === 'reading_summary') {
      const tk = q.task || {};
      if (q.subtype === 'para_match') {
        const idx = Number(userVal);
        return { ok: idx === tk.correctIndex, userDisplay: (tk.options && tk.options[idx]) || String(userVal) };
      }
      if (q.inputMode === 'wordbank') {
        return { ok: String(userVal).trim().toLowerCase() === String(tk.displayAnswer || '').trim().toLowerCase(), userDisplay: String(userVal) };
      }
      return { ok: Engine.checkDictationAnswer(String(userVal), tk.answers || [tk.displayAnswer]), userDisplay: String(userVal).trim() };
    }
    return { ok: false, userDisplay: String(userVal) };
  }

  function submitActiveExam(autoByTimer) {
    if (!activeExam) return null;
    flushCurrentQuestionTime();
    if (global.SpireAnnotator && global.SpireAnnotator.closeOverlays) global.SpireAnnotator.closeOverlays();
    stopExamTimer();
    Sound.stopSpeech();

    const exam = activeExam;
    activeExam = null;
    saveExamCheckpoint(null, exam.kind);
    if (exam.seedId && global.SpireAnnotator && global.SpireAnnotator.clearScopesByPrefix) {
      global.SpireAnnotator.clearScopesByPrefix('exam:' + exam.seedId + ':');
    }

    const dummyRun = Engine.createQuickPracticeRun(exam.kind === 'mock' ? 'listening_dictation' : 'reading_tfng');
    const modeStats = {};
    const missedItems = [];
    let lCorrect = 0, lTotal = 0, rCorrect = 0, rTotal = 0;
    let answeredCount = 0;
    // Always use actual submission local date (NEVER stale exam.date!) so cross-midnight submission never overwrites today's plan!
    const submitDate = todayLocalDate();
    // Stale checkpoint reopened >= 2 days later records diagnostics ONLY (no check-in / no today bonus XP!)
    const isStaleMultiDay = Boolean(exam.date && diffDateKeys(exam.date, submitDate) >= 2);

    exam.questions.forEach(function (strippedQ) {
      // Re-hydrate official answer key from authoritative SpireData at grading time (never trusted from localStorage!)
      const q = resolveOfficialAnswerKey(strippedQ);
      const rawAns = exam.answers[q.uid];
      const hasAns = rawAns !== undefined && String(rawAns).trim() !== '';
      if (hasAns) answeredCount++;

      const ev = evaluateExamQuestion(q, rawAns);
      const timeMs = Math.max(1000, Math.round(exam.timeByUid[q.uid] || 15000));
      if (!modeStats[q.mode]) modeStats[q.mode] = { mode: q.mode, total: 0, correct: 0, totalMs: 0 };
      modeStats[q.mode].total += 1;
      modeStats[q.mode].totalMs += timeMs;
      if (ev.ok) modeStats[q.mode].correct += 1;

      if (q.skill === 'listening') { lTotal++; if (ev.ok) lCorrect++; }
      else { rTotal++; if (ev.ok) rCorrect++; }

      const att = Engine.recordAttempt(dummyRun, {
        mode: q.mode, skill: q.skill, itemKey: q.itemId, band: q.band,
        sourceTag: q.sourceTag, correct: ev.ok, timeMs: timeMs,
        usedHint: false, userAnswer: ev.userDisplay, correctAnswer: q.displayAnswer
      });
      if (q.paraphrase && q.paraphrase.stem && q.paraphrase.match) {
        Engine.recordParaphrase(q.paraphrase.stem, q.paraphrase.match, q.topic);
      }
      if (ev.ok) {
        // Advance SRS & Nemesis when a previously missed card is answered right under strict exam conditions!
        if (global.SpireSRS && typeof global.SpireSRS.getCard === 'function' && global.SpireSRS.getCard(q.mode + ':' + q.itemId, submitDate)) {
          const targetSec = Engine.getTargetSec(q.mode);
          global.SpireSRS.recordReview(q.mode + ':' + q.itemId, {
            kind: 'mistake', mode: q.mode, itemId: q.itemId, parentId: q.parentId, subIndex: q.subIndex,
            correct: true, timeMs: timeMs, targetSec: targetSec, fastClean: timeMs <= targetSec * 700, date: submitDate
          });
        }
      } else {
        Engine.recordMistake({
          mode: q.mode, itemId: q.itemId, parentId: q.parentId, subIndex: q.subIndex,
          label: q.promptTitle, trap: (Engine.ROOM_META[q.mode] && Engine.ROOM_META[q.mode].label) || q.mode,
          correctAnswer: q.displayAnswer, userAnswer: ev.userDisplay, paraphrase: q.paraphrase
        });
        missedItems.push({ q: q, userDisplay: ev.userDisplay, attemptId: att.attemptId, selectedTag: '' });
      }
    });

    const totalQuestions = Math.max(1, exam.questions.length);
    const answerRate = answeredCount / totalQuestions;
    const meetsAnswerThreshold = answerRate >= 0.8;

    // Compute weakest reading type for timed_reading & adaptive task flow
    const readingModes = ['reading_tfng', 'reading_heading', 'reading_summary', 'reading_synonym'];
    let weakestReadingMode = '';
    let lowestAcc = 101;
    readingModes.forEach(function (m) {
      const st = modeStats[m];
      if (!st || !st.total) return;
      const acc = Math.round((st.correct / st.total) * 100);
      if (acc < lowestAcc) { lowestAcc = acc; weakestReadingMode = m; }
    });

    let calRes = null;
    let checkinRes = null;
    let readingWritebackRes = null;
    let lockedByLowSubmit = false;
    if (exam.kind === 'mock') {
      const mockAccOk = ((lCorrect + rCorrect) / totalQuestions) >= 0.25;
      if (!meetsAnswerThreshold && !isStaleMultiDay) {
        // Blank / low-answer mock submission locks today's mock re-entry just like abandon (prevents peeking at answers & restarting!)
        recordMockAbandon(exam.examType, submitDate);
        lockedByLowSubmit = true;
      }
      if (meetsAnswerThreshold && mockAccOk) {
        calRes = Engine.recordMockCalibration({
          examType: exam.examType,
          date: submitDate,
          listeningCorrect: lCorrect, listeningTotal: Math.max(1, lTotal),
          readingCorrect: rCorrect, readingTotal: Math.max(1, rTotal),
          durationSec: exam.totalElapsedSec
        });
        if (!isStaleMultiDay) {
          if (global.SpireDiscipline && global.SpireDiscipline.completeMockCheckin) {
            checkinRes = global.SpireDiscipline.completeMockCheckin({
              date: submitDate,
              total: totalQuestions,
              answered: answeredCount,
              correct: lCorrect + rCorrect,
              focusSec: exam.totalElapsedSec
            });
            const mockGrant = checkinRes && checkinRes.ok ? ((checkinRes.bonusXp || 0) + (checkinRes.restoredHeldXp || 0)) : 0;
            if (mockGrant > 0) UI.awardCultivation(mockGrant, false);
          }
          // Unified same-day idempotency key across half & full mock so user cannot stack both base XPs on the same day!
          const baseRf = (global.SpireDiscipline && global.SpireDiscipline.evaluateReward)
            ? global.SpireDiscipline.evaluateReward({ itemKey: 'mock_base:' + submitDate, date: submitDate, commit: true })
            : { factor: 1 };
          const baseXp = Math.round((exam.examType === 'full' ? 50 : 30) * baseRf.factor);
          if (baseXp > 0) UI.awardCultivation(baseXp, false);
        }
      }
    } else {
      Engine.recordTimedReadingSession({
        date: submitDate,
        title: '阅读整篇限时 20 分钟',
        correct: rCorrect, total: Math.max(1, rTotal),
        elapsedSec: exam.totalElapsedSec,
        weakestMode: weakestReadingMode,
        modeBreakdown: modeStats
      });
      // Only consume today's timed_reading reward slot & write back when NOT stale AND >=80% answered AND >=40% accuracy!
      const readingPassed = !isStaleMultiDay && meetsAnswerThreshold && (rCorrect / Math.max(1, rTotal)) >= 0.4;
      let trXp = 0;
      if (readingPassed) {
        const trRf = (global.SpireDiscipline && global.SpireDiscipline.evaluateReward)
          ? global.SpireDiscipline.evaluateReward({ itemKey: 'timed_reading:' + submitDate, date: submitDate, commit: true })
          : { factor: 1 };
        trXp = Math.round(Math.max(10, rCorrect * 4) * trRf.factor);
        if (trXp > 0) UI.awardCultivation(trXp, false);
      }
      // Write back directly to today's Daily Reading segment (or min10) when thresholds & segment order are satisfied!
      if (readingPassed && global.SpireDiscipline && global.SpireDiscipline.completeReadingPassageProgress) {
        readingWritebackRes = global.SpireDiscipline.completeReadingPassageProgress({
          date: submitDate,
          total: totalQuestions,
          answered: answeredCount,
          correct: rCorrect,
          focusSec: exam.totalElapsedSec,
          earnedXp: trXp
        });
        const wbGrant = readingWritebackRes && readingWritebackRes.ok ? ((readingWritebackRes.bonusXp || 0) + (readingWritebackRes.restoredHeldXp || 0)) : 0;
        if (wbGrant > 0) UI.awardCultivation(wbGrant, false);
      }
    }

    Sound.SFX.victory();
    examResult = {
      kind: exam.kind,
      examType: exam.examType,
      fromDaily: Boolean(exam.fromDaily),
      autoByTimer: Boolean(autoByTimer),
      staleCheckpoint: isStaleMultiDay,
      lockedByLowSubmit: lockedByLowSubmit,
      answeredCount: answeredCount,
      totalQuestions: totalQuestions,
      answerRate: answerRate,
      meetsAnswerThreshold: meetsAnswerThreshold,
      lCorrect: lCorrect, lTotal: lTotal,
      rCorrect: rCorrect, rTotal: rTotal,
      elapsedSec: exam.totalElapsedSec,
      modeStats: modeStats,
      weakestReadingMode: weakestReadingMode,
      calibration: calRes,
      checkinRes: checkinRes,
      readingWritebackRes: readingWritebackRes,
      missedItems: missedItems
    };
    renderExamResultView();
    return examResult;
  }

  function renderExamResultView() {
    if (!examResult) return;
    const r = examResult;
    const isMock = r.kind === 'mock';
    const modeRows = Object.keys(r.modeStats).map(function (m) {
      const s = r.modeStats[m];
      const acc = Math.round((s.correct / Math.max(1, s.total)) * 100);
      const avgS = (s.totalMs / Math.max(1, s.total) / 1000).toFixed(1);
      const label = (Engine.ROOM_META[m] && Engine.ROOM_META[m].label) || m;
      const isWeak = m === r.weakestReadingMode && acc < 100;
      return '<tr><td>' + Engine.escapeHtml(label) + (isWeak ? ' <strong>(最弱项)</strong>' : '') + '</td><td>' + s.correct + ' / ' + s.total + '</td><td><strong>' + acc + '%</strong></td><td>' + avgS + 's/题</td></tr>';
    }).join('');

    const coreCauses = Engine.getCoreErrorCauses();
    const untaggedCount = r.missedItems.filter(function (x) { return !x.selectedTag; }).length;
    const missedHtml = r.missedItems.length
      ? '<div class="exam-missed-list">' + r.missedItems.map(function (mi, idx) {
          const isListen = mi.q.skill === 'listening';
          const tagBtns = coreCauses.map(function (c) {
            const act = mi.selectedTag === c.id;
            return '<button type="button" class="error-tag-chip' + (act ? ' active' : '') + '" data-exam-err-idx="' + idx + '" data-exam-err-tag="' + c.id + '">' + (act ? '✓ ' : '') + Engine.escapeHtml(c.label) + '</button>';
          }).join('');
          return '<div class="exam-missed-card">' +
            '<div class="exam-missed-head"><strong>' + Engine.escapeHtml(mi.q.promptTitle) + '</strong>' +
              (isListen ? '<button type="button" class="ghost-btn vocab-mini-btn" data-exam-listen-idx="' + idx + '">🎧 精听原声对照</button>' : '') +
            '</div>' +
            '<div class="muted-note">你的答案：' + Engine.escapeHtml(mi.userDisplay) + ' · 正确答案：<strong>' + Engine.escapeHtml(mi.q.displayAnswer) + '</strong></div>' +
            '<div class="muted-note" style="margin-top:4px;">' + Engine.escapeHtml(mi.q.explanation) + '</div>' +
            '<div class="error-tag-chips" style="margin-top:8px;">' + tagBtns + '</div>' +
          '</div>';
        }).join('') + '</div>'
      : '<p class="muted-note">本场全部答对，零错题！</p>';

    const ansRatePct = Math.round((r.answerRate != null ? r.answerRate : 1) * 100);
    const lRawBand = Engine.rawScoreToIeltsBand(r.lCorrect, Math.max(1, r.lTotal), 'listening');
    const rRawBand = Engine.rawScoreToIeltsBand(r.rCorrect, Math.max(1, r.rTotal), 'reading');
    const ovRawBand = Math.round(((lRawBand + rRawBand) / 2) * 2) / 2;

    const summaryStatsHtml = isMock
      ? '<div class="summary-stats">' +
          '<div><div class="sum-stat-label">听力模考成绩</div><div class="sum-stat-val">Band ' + lRawBand.toFixed(1) + ' (' + r.lCorrect + '/' + r.lTotal + ')</div></div>' +
          '<div><div class="sum-stat-label">阅读模考成绩</div><div class="sum-stat-val">Band ' + rRawBand.toFixed(1) + ' (' + r.rCorrect + '/' + r.rTotal + ')</div></div>' +
          '<div><div class="sum-stat-label">听读模考均分</div><div class="sum-stat-val">Band ' + ovRawBand.toFixed(1) + '</div></div>' +
          '<div><div class="sum-stat-label">有效作答率 / 耗时</div><div class="sum-stat-val">' + ansRatePct + '% · ' + formatMmSs(r.elapsedSec) + '</div></div>' +
        '</div>' +
        (r.staleCheckpoint
          ? '<div class="daily-encourage-note">本卷为数日前未交卷的旧模考存档，成绩已记入诊断与校准记录，不计入今日打卡与修为奖金。</div>'
          : (r.meetsAnswerThreshold && r.calibration
              ? '<div class="daily-encourage-note">已用本次模考真实成绩自动校准七维 Elo → Band 映射（累计校准 ' + r.calibration.calibration.sampleCount + ' 次），可点下方进入诊断页查看校准后的 Elo 与预估 Band。</div>'
              : '<div class="daily-encourage-note">' + (!r.meetsAnswerThreshold ? ('本场有效作答率 ' + ansRatePct + '%（低于 80% 打卡与校准门槛），未计入模考打卡与 Elo 校准；为防探卷重开，今日模考入口已锁定至明日零点，请先认真复盘错题！') : '本场模考有效正确率低于 25%，暂未计入打卡与校准，请先认真复盘错题再战！') + '</div>'))
      : '<div class="summary-stats">' +
          '<div><div class="sum-stat-label">整篇阅读正确率</div><div class="sum-stat-val">' + Math.round((r.rCorrect / Math.max(1, r.rTotal)) * 100) + '% (' + r.rCorrect + '/' + r.rTotal + ')</div></div>' +
          '<div><div class="sum-stat-label">总耗时 / 20:00 限时</div><div class="sum-stat-val">' + formatMmSs(r.elapsedSec) + ' / 20:00</div></div>' +
          '<div><div class="sum-stat-label">识别最弱题型</div><div class="sum-stat-val">' + Engine.escapeHtml((Engine.ROOM_META[r.weakestReadingMode] && Engine.ROOM_META[r.weakestReadingMode].short) || '均衡') + '</div></div>' +
        '</div>' +
        (r.staleCheckpoint
          ? '<div class="daily-encourage-note">本卷为数日前未交卷的旧限时阅读存档，成绩与题型弱项已记入诊断，不计入今日打卡与修为奖金。</div>'
          : (r.readingWritebackRes && r.readingWritebackRes.readingCompleted
              ? '<div class="daily-encourage-note">✓ 已自动同步完成「今日修行」阅读任务段，无需重复刷阅读题！明日任务流也将优先安排【' + Engine.escapeHtml((Engine.ROOM_META[r.weakestReadingMode] && Engine.ROOM_META[r.weakestReadingMode].label) || '薄弱阅读题型') + '】。</div>'
              : '<div class="daily-encourage-note">' + (r.readingWritebackRes && r.readingWritebackRes.error ? Engine.escapeHtml(r.readingWritebackRes.error) : (r.meetsAnswerThreshold ? ((r.rCorrect / Math.max(1, r.rTotal)) < 0.4 ? '本场整篇阅读正确率低于 40%，暂未回写今日阅读段；成绩已记入诊断，先复盘错题再战！' : ('系统已记录各阅读题型正确率与耗时，明日任务流将自动优先安排【' + Engine.escapeHtml((Engine.ROOM_META[r.weakestReadingMode] && Engine.ROOM_META[r.weakestReadingMode].label) || '薄弱阅读题型') + '】。')) : ('本场有效作答率 ' + ansRatePct + '%（低于 80% 门槛），未回写今日阅读段进度。'))) + '</div>'));

    const continueDailyBtnHtml = (!isMock && r.readingWritebackRes && r.readingWritebackRes.readingCompleted && UI.openDailyFlow)
      ? '<button type="button" class="primary-btn" id="examContinueDailyBtn"' + (untaggedCount > 0 ? ' disabled' : '') + '>继续今日下一段修行 →</button>'
      : '';

    $('stage').innerHTML =
      '<div class="room-center"><section class="room-sheet daily-report-card">' +
        '<h2>' + (isMock ? '整套模考评分与 Elo 校准报告' : '阅读整篇 20 分钟限时结算报告') + (r.autoByTimer ? '（到时自动交卷）' : '') + '</h2>' +
        summaryStatsHtml +
        '<h3 style="margin:18px 0 8px;">各题型正确率与平均耗时</h3>' +
        '<table class="codex-table"><thead><tr><th>题型</th><th>答对/题数</th><th>正确率</th><th>平均耗时</th></tr></thead><tbody>' + modeRows + '</tbody></table>' +
        '<h3 style="margin:18px 0 6px;">本场错题复盘（必须标注错因以驱动明日配比，剩余未标 ' + untaggedCount + ' 题）</h3>' +
        missedHtml +
        '<div class="title-actions" style="margin-top:18px;">' +
          continueDailyBtnHtml +
          '<button type="button" class="' + (continueDailyBtnHtml ? 'ghost-btn' : 'primary-btn') + '" id="examOpenDiagBtn"' + (untaggedCount > 0 ? ' disabled' : '') + '>' + (untaggedCount > 0 ? ('请先标注全部 ' + untaggedCount + ' 道错题错因') : '查看校准后七维诊断报告') + '</button>' +
          '<button type="button" class="ghost-btn" id="examResultHomeBtn"' + (untaggedCount > 0 ? ' disabled' : '') + '>返回首页</button>' +
        '</div>' +
      '</section></div>';

    if ($('examContinueDailyBtn') && UI.openDailyFlow) {
      $('examContinueDailyBtn').addEventListener('click', function () {
        Sound.SFX.click();
        UI.openDailyFlow(null, false, true);
      });
    }

    document.querySelectorAll('[data-exam-err-idx]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const idx = Number(btn.getAttribute('data-exam-err-idx'));
        const tagId = btn.getAttribute('data-exam-err-tag');
        const mi = r.missedItems[idx];
        if (!mi) return;
        Engine.tagAttemptError(mi.attemptId, tagId);
        mi.selectedTag = tagId;
        Sound.SFX.click();
        renderExamResultView();
      });
    });
    document.querySelectorAll('[data-exam-listen-idx]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const mi = r.missedItems[Number(btn.getAttribute('data-exam-listen-idx'))];
        if (mi && mi.q) openIntensiveListening(mi.q, mi.q.subIndex || 0);
      });
    });
    if ($('examOpenDiagBtn')) $('examOpenDiagBtn').addEventListener('click', function () {
      UI.renderTitle();
      if (UI.openCodexDialog) UI.openCodexDialog('analytics');
    });
    if ($('examResultHomeBtn')) $('examResultHomeBtn').addEventListener('click', function () { UI.renderTitle(); });
  }

  /* ==================== Intensive Listening Loop Dialog (精听闭环) ==================== */
  function stopIntensiveLoop() {
    if (intensiveState.loopTimer) { clearTimeout(intensiveState.loopTimer); intensiveState.loopTimer = null; }
    intensiveState.loop = false;
    Sound.stopSpeech();
  }

  function highlightTranscriptText(text, answerWord, turnWord) {
    let html = Engine.escapeHtml(text || '');
    const highlightToken = function (tok, cls) {
      const clean = String(tok || '').trim();
      if (!clean || clean.length < 2) return;
      const escReg = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      html = html.replace(new RegExp('(' + escReg + ')', 'ig'), '<mark class="' + cls + '">$1</mark>');
    };
    highlightToken(answerWord, 'hl-answer');
    highlightToken(turnWord, 'hl-turn');
    return html;
  }

  function playIntensiveNow() {
    const item = intensiveState.item;
    if (!item) return;
    const rate = intensiveState.rate || 1.0;
    const onDone = function () {
      if (intensiveState.loop && $('intensiveListenDialog') && $('intensiveListenDialog').open) {
        intensiveState.loopTimer = setTimeout(function () { playIntensiveNow(); }, 650);
      }
    };
    const hasClip = Boolean(item.audioId && typeof item.startSec === 'number' && typeof item.endSec === 'number' && Sound.hasAudioClip(item.audioId));
    if (hasClip) {
      Sound.speakClip(item.audioId, item.startSec, item.endSec, { rate: rate, lines: item.lines || null, onComplete: onDone });
    } else if (Array.isArray(item.lines) && item.lines.length) {
      Sound.speakDialogue(item.lines, { rate: rate, onComplete: onDone });
    } else {
      const spoken = item.spoken || (item.missions && item.missions[intensiveState.subIndex] && item.missions[intensiveState.subIndex].spoken) || '';
      if (spoken) Sound.speakText(spoken, { rate: rate, onEnd: onDone });
    }
  }

  function openIntensiveListening(item, subIndex) {
    if (!item) return;
    stopIntensiveLoop();
    intensiveState.item = item;
    intensiveState.subIndex = Number(subIndex) || 0;
    intensiveState.rate = 1.0;
    intensiveState.loop = false;

    // Auto-archive paraphrase into 同义替换本 upon entering intensive listening loop!
    let paraSavedText = '';
    if (item.paraphrase && item.paraphrase.stem && item.paraphrase.match) {
      Engine.recordParaphrase(item.paraphrase.stem, item.paraphrase.match, item.topic || '听力精听');
      paraSavedText = item.paraphrase.stem + ' ↔ ' + item.paraphrase.match;
    }

    const dlg = $('intensiveListenDialog');
    const body = $('intensiveListenBody');
    if (!dlg || !body) return;

    const hasTimeSpan = typeof item.startSec === 'number' && typeof item.endSec === 'number';
    const hasRealClip = Boolean(item.audioId && hasTimeSpan && Sound.hasAudioClip(item.audioId));
    const isMapItem = Boolean(item.mode === 'listening_map' || Array.isArray(item.missions));
    const timeBadge = hasTimeSpan
      ? ('定位时间点：' + formatMmSs(item.startSec) + ' – ' + formatMmSs(item.endSec) + (hasRealClip ? '（剑雅原声 MP3 已就绪）' : '（公网版使用精听语音回放）'))
      : (isMapItem ? '方位原文精听与关键词复盘（地图题无时间戳切片）' : '精听逐句回放与原文对照');
    if ($('intensiveListenTitle')) {
      $('intensiveListenTitle').textContent = hasTimeSpan ? '听力精听闭环 · 原声时间点与原文对照' : '听力精听闭环 · 原文精听与关键词复盘';
    }

    let transcriptHtml = '';
    if (Array.isArray(item.lines) && item.lines.length) {
      transcriptHtml = '<div class="dialogue-feed">' + item.lines.map(function (ln) {
        return '<div class="dialogue-line' + (ln.isTurnSignal ? ' turn-alert' : '') + '"><span class="speaker-name">' + Engine.escapeHtml(ln.speaker) + '</span><span>' + highlightTranscriptText(ln.text, item.displayAnswer, item.turnSignalWord) + '</span></div>';
      }).join('') + '</div>';
    } else {
      const spoken = item.spoken || (item.missions && item.missions[intensiveState.subIndex] && item.missions[intensiveState.subIndex].spoken) || '';
      transcriptHtml = '<div class="output-prompt-box">' + highlightTranscriptText(spoken, item.displayAnswer, item.turnSignalWord) + '</div>';
    }

    const openLibBtn = (hasRealClip && UI.openLibraryDialog)
      ? '<button type="button" class="ghost-btn" id="intOpenLibTrackBtn">在藏经阁打开完整音轨 ↗</button>'
      : '';

    body.innerHTML =
      '<div class="intensive-meta-line"><strong>' + Engine.escapeHtml((item.sourceTag ? (item.sourceTag + ' · ') : '') + (item.topic || item.title || '听力精听')) + '</strong><span class="muted-note">' + Engine.escapeHtml(timeBadge) + '</span></div>' +
      '<div class="audio-console" style="margin-top:10px;">' +
        '<button type="button" class="primary-btn" id="intPlayBtn">▶ 精听原句</button>' +
        '<div class="segmented">' +
          '<button type="button" class="seg-tab" data-int-rate="0.78">0.78×</button>' +
          '<button type="button" class="seg-tab active" data-int-rate="1">1.0×</button>' +
          '<button type="button" class="seg-tab" data-int-rate="1.15">1.15×</button>' +
        '</div>' +
        '<label class="switch-row" style="margin:0;"><input type="checkbox" id="intLoopCheck"><span>单句循环精听</span></label>' +
        openLibBtn +
      '</div>' +
      '<h3 style="margin:14px 0 8px;">精听原文对照（已标出答案与转折词）</h3>' +
      transcriptHtml +
      (paraSavedText ? '<div class="paraphrase-strip" style="margin-top:10px;">✓ 同义替换已自动收录进「同义替换本」：<strong>' + Engine.escapeHtml(paraSavedText) + '</strong></div>' : '') +
      (item.analysis ? '<div class="analysis-rows" style="margin-top:10px;">' +
        (item.analysis.locate ? '<div class="analysis-row"><strong>【原文定位】</strong>' + Engine.escapeHtml(item.analysis.locate) + '</div>' : '') +
        (item.analysis.paraphrase ? '<div class="analysis-row"><strong>【同义替换】</strong>' + Engine.escapeHtml(item.analysis.paraphrase) + '</div>' : '') +
        (item.analysis.trap ? '<div class="analysis-row"><strong>【避坑点拨】</strong>' + Engine.escapeHtml(item.analysis.trap) + '</div>' : '') +
      '</div>' : '');

    if ($('intPlayBtn')) $('intPlayBtn').addEventListener('click', function () { playIntensiveNow(); });
    body.querySelectorAll('[data-int-rate]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        intensiveState.rate = Number(btn.getAttribute('data-int-rate')) || 1.0;
        body.querySelectorAll('[data-int-rate]').forEach(function (b) { b.classList.toggle('active', b === btn); });
        playIntensiveNow();
      });
    });
    if ($('intLoopCheck')) $('intLoopCheck').addEventListener('change', function (e) {
      intensiveState.loop = e.target.checked;
      if (intensiveState.loop) playIntensiveNow();
      else if (intensiveState.loopTimer) { clearTimeout(intensiveState.loopTimer); intensiveState.loopTimer = null; }
    });
    if ($('intOpenLibTrackBtn')) $('intOpenLibTrackBtn').addEventListener('click', function () {
      stopIntensiveLoop();
      dlg.close();
      UI.openLibraryDialog({ book: item.bookNum || 21, tab: 'audio', audioId: item.audioId, seekSec: item.startSec || 0 });
    });

    if (!dlg.open) {
      if (UI.pushModalHistory) UI.pushModalHistory('intensiveListenDialog');
      dlg.showModal();
    }
    setTimeout(function () { playIntensiveNow(); }, 180);
  }

  function bindGlobalExamEvents() {
    const dlg = $('intensiveListenDialog');
    if (dlg) {
      dlg.addEventListener('close', function () { stopIntensiveLoop(); });
    }
  }

  global.SpireExamView = {
    EXAM_STORE_KEY: EXAM_STORE_KEY,
    openMockExam: openMockExam,
    openTimedReading: openTimedReading,
    startNewMockExam: startNewMockExam,
    startNewTimedReading: startNewTimedReading,
    tickExamOnce: tickExamOnce,
    submitActiveExam: submitActiveExam,
    loadExamCheckpoint: loadExamCheckpoint,
    getRemainingSec: getRemainingSec,
    isMockAbandonedToday: isMockAbandonedToday,
    recordMockAbandon: recordMockAbandon,
    openIntensiveListening: openIntensiveListening,
    bindGlobalExamEvents: bindGlobalExamEvents,
    stopExamTimer: stopExamTimer
  };
  UI.openMockExam = openMockExam;
  UI.openTimedReading = openTimedReading;
  UI.openIntensiveListening = openIntensiveListening;
  UI.bindGlobalExamEvents = bindGlobalExamEvents;
})(window);
