(function (global) {
  'use strict';

  const META_KEY = 'synonym_spire_meta_v3';
  const RUN_KEY = 'synonym_spire_run_v3';
  let attemptSeq = 0;

  const TARGET_TIME_SEC = {
    listening_dictation: 25,
    listening_distractor: 30,
    listening_map: 30,
    reading_tfng: 45,
    reading_synonym: 40,
    reading_heading: 55,
    reading_summary: 50
  };

  const SUBSKILL_META = [
    { mode: 'listening_dictation',  short: '听力填空', label: '听力填空', skill: 'listening' },
    { mode: 'listening_distractor', short: '听力干扰', label: '听力干扰', skill: 'listening' },
    { mode: 'listening_map',        short: '听力地图', label: '听力地图', skill: 'listening' },
    { mode: 'reading_tfng',         short: '判真',     label: '阅读 T/F/NG', skill: 'reading' },
    { mode: 'reading_synonym',      short: '同义',     label: '同义替换', skill: 'reading' },
    { mode: 'reading_heading',      short: '主旨',     label: '段落主旨', skill: 'reading' },
    { mode: 'reading_summary',      short: '摘要',     label: '摘要填空', skill: 'reading' }
  ];

  /* Practice Mode Taxonomy (preserves DB enum 'roguelike' | 'focus' for natural A/B analysis) */
  const PLAY_MODES = {
    roguelike: {
      id: 'roguelike',
      label: '5 关闯关模式',
      short: '5 关闯关',
      desc: '5 关快节奏斩妖闯关，答对退敌、答错扣血，约 5 分钟一局'
    },
    focus: {
      id: 'focus',
      label: '自由选题直练',
      short: '自由直练',
      desc: '自选 7 大雅思题型 1 秒开练，零血量压力，专注刷题涨修为'
    }
  };

  /* 6 Mandatory Core Error-Attribution Causes (Phase 2) + Legacy Aliases for Full Backward Compatibility */
  const CORE_ERROR_CAUSES = [
    {
      id: 'missed_audio',
      label: '没听清',
      short: '没听清',
      skill: 'listening',
      targetModes: ['listening_dictation', 'listening_distractor'],
      aliases: ['speed_blur', 'miss_turn'],
      advice: '强化 1.0× 原声精听与连读辨音，重点用「精听闭环」逐句听写盲听漏掉的弱读词和转折信号。'
    },
    {
      id: 'spelling_err',
      label: '拼写错',
      short: '拼写错',
      skill: 'listening',
      targetModes: ['listening_dictation', 'reading_summary'],
      aliases: ['spell_plural', 'vocab_unknown'],
      advice: '高频易错词已自动提高 SM-2 复习频率；落笔前强制检查单复数 -s、双写字母与词性后缀。'
    },
    {
      id: 'synonym_miss',
      label: '同义替换没识别',
      short: '同义没识别',
      skill: 'both',
      targetModes: ['reading_synonym', 'reading_tfng', 'listening_distractor'],
      aliases: ['synonym_gap'],
      advice: '重点复习「同义替换本」新增词对，做阅读/听力前先预测题干实词的 2 组常见同义改写。'
    },
    {
      id: 'locate_err',
      label: '定位错',
      short: '定位错',
      skill: 'both',
      targetModes: ['reading_summary', 'listening_map', 'reading_tfng'],
      aliases: ['locate_miss', 'direction_lost'],
      advice: '先扫专有名词、年代、数字等强定位锚点；地图题先定指南针 N 与起始入口再同步跟走方位。'
    },
    {
      id: 'distractor_trap',
      label: '被干扰项骗',
      short: '被干扰骗',
      skill: 'both',
      targetModes: ['listening_distractor', 'reading_tfng', 'reading_heading'],
      aliases: ['trap_bait', 'detail_trap', 'over_infer_ng'],
      advice: '警惕录音首报项改口（but / actually / instead）与阅读原词重现陷阱；无比较依据果断判 NOT GIVEN。'
    },
    {
      id: 'time_out',
      label: '时间不够',
      short: '时间不够',
      skill: 'both',
      targetModes: ['reading_heading', 'reading_tfng', 'reading_summary'],
      aliases: ['time_rush'],
      advice: '严格按 20 分钟/篇的整篇限时节奏训练“先读题圈锚点 → 跳读定位 → 不逐词精译”，超时题果断先标再回头。'
    }
  ];

  /* 1-Second Metacognitive Error-Attribution Taxonomy (includes 6 core causes + legacy IDs) */
  const ERROR_TAGS = [
    { id: 'missed_audio',    label: '没听清',             skill: 'listening', modes: ['listening_dictation', 'listening_distractor', 'listening_map'], advice: CORE_ERROR_CAUSES[0].advice },
    { id: 'spelling_err',    label: '拼写错',             skill: 'both',      modes: ['listening_dictation', 'reading_summary'], advice: CORE_ERROR_CAUSES[1].advice },
    { id: 'synonym_miss',    label: '同义替换没识别',      skill: 'both',      modes: ['listening_dictation', 'listening_distractor', 'listening_map', 'reading_tfng', 'reading_synonym', 'reading_heading', 'reading_summary'], advice: CORE_ERROR_CAUSES[2].advice },
    { id: 'locate_err',      label: '定位错',             skill: 'both',      modes: ['listening_map', 'reading_tfng', 'reading_heading', 'reading_summary'], advice: CORE_ERROR_CAUSES[3].advice },
    { id: 'distractor_trap', label: '被干扰项骗',          skill: 'both',      modes: ['listening_dictation', 'listening_distractor', 'listening_map', 'reading_tfng', 'reading_synonym', 'reading_heading', 'reading_summary'], advice: CORE_ERROR_CAUSES[4].advice },
    { id: 'time_out',        label: '时间不够',           skill: 'both',      modes: ['listening_dictation', 'listening_distractor', 'listening_map', 'reading_tfng', 'reading_synonym', 'reading_heading', 'reading_summary'], advice: CORE_ERROR_CAUSES[5].advice },
    { id: 'miss_turn',      label: '漏听转折/改口',       skill: 'listening', modes: ['listening_dictation', 'listening_distractor'], advice: '训练转折信号词（but / however / actually / instead）的听觉反射，听到首项切忌急于落笔。' },
    { id: 'spell_plural',   label: '拼写/单复数/双写',    skill: 'listening', modes: ['listening_dictation', 'reading_summary'], advice: '每日通过「听词筑基」复盘高频拼写，落笔前强制检查空前冠词（决定复数 -s）与双写字母。' },
    { id: 'speed_blur',     label: '语速连读没跟上',       skill: 'listening', modes: ['listening_dictation', 'listening_distractor', 'listening_map'], advice: '用 1.0× 真题原声切片盲听 + 0.78× 对比精听，只抓重读实词，不逐词心译。' },
    { id: 'trap_bait',      label: '误选原词干扰项',       skill: 'both',      modes: ['listening_distractor', 'reading_heading', 'reading_summary'], advice: '雅思“原词重现”大概率是干扰项，优先匹配语义同义改写（Paraphrase）。' },
    { id: 'direction_lost', label: '方位左右/参照物迷失',  skill: 'listening', modes: ['listening_map'], advice: '听前先锁定指南针 N 与起始入口，按“面向行进方向定左右”同步跟踪路径。' },
    { id: 'over_infer_ng',  label: '脑补过度判错 F/NG',   skill: 'reading',   modes: ['reading_tfng'], advice: '严守“有明确反义事实才判 FALSE，缺比较或动机即判 NOT GIVEN”，禁止常识外推。' },
    { id: 'synonym_gap',    label: '不认识同义替换',       skill: 'both',      modes: ['reading_tfng', 'reading_synonym', 'reading_heading', 'reading_summary', 'listening_distractor'], advice: '集中复盘「同义真经」高频替换链，养成见题干动词/名词即预激活 2 组学术同义短语的习惯。' },
    { id: 'locate_miss',    label: '定位句找偏/漏扫',      skill: 'reading',   modes: ['reading_tfng', 'reading_heading', 'reading_summary'], advice: '先圈专有名词、年代、数字等显性锚点做快速扫读，找到定位句后再精读上下两句。' },
    { id: 'detail_trap',    label: '以偏概全/细节干扰',    skill: 'reading',   modes: ['reading_heading', 'reading_summary'], advice: '段落主旨先抓段首句与 however/consequently 后的核心转折，剔除局部细节选项。' },
    { id: 'time_rush',      label: '超时/审题太急漏限定词', skill: 'both',      modes: ['listening_dictation', 'listening_distractor', 'listening_map', 'reading_tfng', 'reading_synonym', 'reading_heading', 'reading_summary'], advice: '审题先圈限定词（always / only / no more than / ONE WORD），宁稳扫 4 秒勿盲目抢答。' },
    { id: 'vocab_unknown',  label: '核心生词不认识',       skill: 'both',      modes: ['listening_dictation', 'listening_distractor', 'reading_tfng', 'reading_synonym', 'reading_heading', 'reading_summary'], advice: '用「听词筑基」错词本集中补齐高频核心词，同步在精讲卡片积累同根词族。' }
  ];

  function getCoreErrorCauses() {
    return CORE_ERROR_CAUSES.slice();
  }

  function mapToCoreErrorCause(tagId) {
    if (!tagId) return null;
    for (let i = 0; i < CORE_ERROR_CAUSES.length; i++) {
      const c = CORE_ERROR_CAUSES[i];
      if (c.id === tagId || c.aliases.includes(tagId)) return c;
    }
    return null;
  }

  function getErrorTagsForMode(mode) {
    // Always expose the 6 mandatory core error causes for uniform attribution & tomorrow-mix adaptation
    return CORE_ERROR_CAUSES.map(function (c) {
      return { id: c.id, label: c.label, skill: c.skill, advice: c.advice };
    });
  }

  function getErrorTagById(tagId) {
    return ERROR_TAGS.find(function (t) { return t.id === tagId; }) || null;
  }

  function defaultSubElo() {
    const out = {};
    SUBSKILL_META.forEach(function (s) { out[s.mode] = 1200; });
    return out;
  }

  function defaultMeta() {
    return {
      totalRuns: 0,
      victories: 0,
      bestFloor: 0,
      cultivationXp: 0,
      playMode: 'roguelike',
      listeningCorrect: 0,
      listeningTotal: 0,
      readingCorrect: 0,
      readingTotal: 0,
      sealedCount: 0,
      reviewSeq: 0,
      elo: { listening: 1200, reading: 1200 },
      subElo: defaultSubElo(),
      bandCalibration: { listeningOffset: 0, readingOffset: 0, sampleCount: 0, lastCalibratedAt: '' },
      mockHistory: [],
      timedReadingHistory: [],
      itemRatings: {},
      attemptLog: [],
      pendingErrorTags: [],
      recentItemIds: [],
      nemesisPool: [],
      paraphraseArchive: []
    };
  }

  let storageErrorHandler = null;
  let lastStorageWarnAt = 0;

  function setStorageErrorHandler(fn) {
    storageErrorHandler = typeof fn === 'function' ? fn : null;
  }

  function notifyStorageError(reason) {
    const now = Date.now();
    if (storageErrorHandler && (now - lastStorageWarnAt > 8000)) {
      lastStorageWarnAt = now;
      try { storageErrorHandler(reason); } catch (e) {}
    }
  }

  function formatLocalDateKey(dateObj) {
    const d = dateObj instanceof Date && !isNaN(dateObj.getTime()) ? dateObj : new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function backupCorruptStorage(key, rawValue) {
    if (!key || typeof rawValue !== 'string' || !rawValue.trim()) return false;
    try {
      const backupKey = String(key) + '_corrupt_backup';
      const payload = JSON.stringify({
        backedUpAt: new Date().toISOString(),
        sourceKey: String(key),
        raw: rawValue.slice(0, 200000)
      });
      localStorage.setItem(backupKey, payload);
      notifyStorageError('检测到存档数据异常（' + key + '），已将原始数据备份至 ' + backupKey + ' 后安全恢复默认值。');
      return true;
    } catch (e) {
      notifyStorageError('检测到存档数据异常（' + key + '），尝试备份原始数据受限，已安全恢复默认值。');
      return false;
    }
  }

  function clampNum(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function isValidItemSnapshot(mode, snap) {
    if (!snap || typeof snap !== 'object' || Array.isArray(snap)) return false;
    if (mode === 'listening_dictation') {
      return typeof snap.spoken === 'string' && snap.spoken.trim().length > 0 &&
        Array.isArray(snap.answers) && snap.answers.some(function (a) { return typeof a === 'string' && a.trim().length > 0; }) &&
        typeof snap.displayAnswer === 'string' && snap.displayAnswer.trim().length > 0;
    }
    if (mode === 'listening_distractor') {
      return typeof snap.question === 'string' && snap.question.trim().length > 0 &&
        Array.isArray(snap.lines) && snap.lines.length > 0 &&
        snap.lines.every(function (l) { return l && typeof l.text === 'string' && l.text.trim().length > 0; }) &&
        Array.isArray(snap.options) && snap.options.length >= 2 &&
        snap.options.every(function (o) { return typeof o === 'string' && o.trim().length > 0; }) &&
        Number.isInteger(snap.correctIndex) && snap.correctIndex >= 0 && snap.correctIndex < snap.options.length;
    }
    if (mode === 'reading_heading') {
      return typeof snap.paragraph === 'string' && snap.paragraph.trim().length > 0 &&
        Array.isArray(snap.options) && snap.options.length >= 2 &&
        snap.options.every(function (o) { return typeof o === 'string' && o.trim().length > 0; }) &&
        Number.isInteger(snap.correctIndex) && snap.correctIndex >= 0 && snap.correctIndex < snap.options.length;
    }
    if (mode === 'reading_tfng') {
      return Array.isArray(snap.sentences) && snap.sentences.length > 0 &&
        snap.sentences.every(function (s) { return s && typeof s.text === 'string' && s.text.trim().length > 0; }) &&
        Array.isArray(snap.claims) && snap.claims.length > 0 &&
        snap.claims.every(function (c) {
          return c && typeof c.statement === 'string' && c.statement.trim().length > 0 &&
            ['TRUE', 'FALSE', 'NOT GIVEN'].includes(c.verdict);
        });
    }
    if (mode === 'reading_synonym') {
      return Array.isArray(snap.pairs) && snap.pairs.length >= 3 &&
        snap.pairs.every(function (p) { return p && typeof p.stem === 'string' && p.stem.trim().length > 0 && typeof p.match === 'string' && p.match.trim().length > 0; });
    }
    if (mode === 'reading_summary') {
      if (!Array.isArray(snap.paragraphs) || !snap.paragraphs.length || !Array.isArray(snap.tasks) || !snap.tasks.length) return false;
      const isPara = snap.subtype === 'para_match';
      const isWb = !isPara && snap.inputMode === 'wordbank';
      return snap.tasks.every(function (t) {
        if (!t || typeof t !== 'object') return false;
        if (isPara) {
          return Array.isArray(t.options) && t.options.length >= 2 &&
            Number.isInteger(t.correctIndex) && t.correctIndex >= 0 && t.correctIndex < t.options.length;
        }
        if (isWb) return Array.isArray(t.wordBank) && t.wordBank.length > 0 && typeof t.displayAnswer === 'string' && t.displayAnswer.trim().length > 0;
        return (typeof t.displayAnswer === 'string' && t.displayAnswer.trim().length > 0) || (Array.isArray(t.answers) && t.answers.length > 0);
      });
    }
    if (mode === 'listening_map') {
      return Array.isArray(snap.missions) && snap.missions.length > 0 && Array.isArray(snap.pins) && snap.pins.length > 0;
    }
    return false;
  }

  function sanitizeNemesisPool(list) {
    if (!Array.isArray(list)) return [];
    const validModes = ['listening_dictation', 'listening_distractor', 'listening_map', 'reading_tfng', 'reading_synonym', 'reading_heading', 'reading_summary'];
    const out = [];
    const seenKeys = new Set();
    for (let i = 0; i < list.length && out.length < 60; i++) {
      const m = list[i];
      if (!m || typeof m !== 'object' || Array.isArray(m)) continue;
      if (typeof m.key !== 'string' || !m.key.trim() || !validModes.includes(m.mode)) continue;
      if (seenKeys.has(m.key)) continue;
      const itemId = typeof m.itemId === 'string' && m.itemId.trim() ? m.itemId.trim() : m.key.slice(m.mode.length + 1);
      if (!itemId) continue;
      let cleanSnap = null;
      if (m.snapshot != null) {
        if (isValidItemSnapshot(m.mode, m.snapshot)) {
          cleanSnap = m.snapshot;
        } else {
          // Drop corrupted AI snapshot; if this mistake has no static bank counterpart, drop the broken entry completely
          const lookupId = (typeof m.parentId === 'string' && m.parentId) ? m.parentId : itemId.split('#')[0];
          const inBank = getBankByMode(m.mode).some(function (b) { return b.id === lookupId; });
          if (!inBank) continue;
        }
      }
      seenKeys.add(m.key);
      out.push({
        key: m.key,
        mode: m.mode,
        itemId: itemId,
        parentId: (typeof m.parentId === 'string' && m.parentId.trim()) ? m.parentId.trim() : itemId.split('#')[0],
        subIndex: Math.round(clampNum(m.subIndex, 0, 99, 0)),
        label: typeof m.label === 'string' && m.label.trim() ? m.label.slice(0, 80) : '错题心魔',
        trap: typeof m.trap === 'string' ? m.trap.slice(0, 80) : '',
        correctAnswer: typeof m.correctAnswer === 'string' ? m.correctAnswer.slice(0, 120) : '',
        lastUserAnswer: typeof m.lastUserAnswer === 'string' ? m.lastUserAnswer.slice(0, 120) : '',
        paraphrase: (m.paraphrase && typeof m.paraphrase === 'object' && typeof m.paraphrase.stem === 'string' && typeof m.paraphrase.match === 'string')
          ? { stem: m.paraphrase.stem, match: m.paraphrase.match }
          : null,
        snapshot: cleanSnap,
        hitsRemaining: Math.round(clampNum(m.hitsRemaining, 1, 5, 3)),
        dueAfterSeq: Math.round(clampNum(m.dueAfterSeq, 0, 10000000, 0)),
        lastMissedAt: typeof m.lastMissedAt === 'string' ? m.lastMissedAt.slice(0, 20) : ''
      });
    }
    return out;
  }

  function sanitizeMeta(parsed) {
    const base = defaultMeta();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return base;
    base.totalRuns = Math.round(clampNum(parsed.totalRuns, 0, 100000, 0));
    base.victories = Math.round(clampNum(parsed.victories, 0, 100000, 0));
    base.bestFloor = Math.round(clampNum(parsed.bestFloor, 0, 99, 0));
    base.cultivationXp = Math.round(clampNum(parsed.cultivationXp, 0, 10000000, 0));
    base.playMode = parsed.playMode === 'focus' ? 'focus' : 'roguelike';
    base.listeningCorrect = Math.round(clampNum(parsed.listeningCorrect, 0, 1000000, 0));
    base.listeningTotal = Math.max(base.listeningCorrect, Math.round(clampNum(parsed.listeningTotal, 0, 1000000, 0)));
    base.readingCorrect = Math.round(clampNum(parsed.readingCorrect, 0, 1000000, 0));
    base.readingTotal = Math.max(base.readingCorrect, Math.round(clampNum(parsed.readingTotal, 0, 1000000, 0)));
    base.sealedCount = Math.round(clampNum(parsed.sealedCount, 0, 100000, 0));
    base.reviewSeq = Math.round(clampNum(parsed.reviewSeq, 0, 10000000, 0));

    if (parsed.elo && typeof parsed.elo === 'object') {
      base.elo.listening = Math.round(clampNum(parsed.elo.listening, 400, 2600, 1200));
      base.elo.reading = Math.round(clampNum(parsed.elo.reading, 400, 2600, 1200));
    }
    if (parsed.subElo && typeof parsed.subElo === 'object') {
      SUBSKILL_META.forEach(function (s) {
        base.subElo[s.mode] = Math.round(clampNum(parsed.subElo[s.mode], 400, 2600, 1200));
      });
    }
    if (parsed.bandCalibration && typeof parsed.bandCalibration === 'object') {
      base.bandCalibration = {
        listeningOffset: Number(clampNum(parsed.bandCalibration.listeningOffset, -1.5, 1.5, 0).toFixed(2)),
        readingOffset: Number(clampNum(parsed.bandCalibration.readingOffset, -1.5, 1.5, 0).toFixed(2)),
        sampleCount: Math.round(clampNum(parsed.bandCalibration.sampleCount, 0, 999, 0)),
        lastCalibratedAt: typeof parsed.bandCalibration.lastCalibratedAt === 'string' ? parsed.bandCalibration.lastCalibratedAt.slice(0, 24) : ''
      };
    }
    if (Array.isArray(parsed.mockHistory)) {
      base.mockHistory = parsed.mockHistory.filter(function (m) {
        return m && typeof m === 'object' && typeof m.date === 'string';
      }).slice(0, 30).map(function (m) {
        return {
          id: String(m.id || ''),
          date: String(m.date || '').slice(0, 20),
          examType: m.examType === 'half' ? 'half' : 'full',
          listeningCorrect: Math.round(clampNum(m.listeningCorrect, 0, 40, 0)),
          listeningTotal: Math.round(clampNum(m.listeningTotal, 1, 40, 10)),
          listeningBand: Number(clampNum(m.listeningBand, 0.0, 9.0, 0.0).toFixed(1)),
          readingCorrect: Math.round(clampNum(m.readingCorrect, 0, 40, 0)),
          readingTotal: Math.round(clampNum(m.readingTotal, 1, 40, 10)),
          readingBand: Number(clampNum(m.readingBand, 0.0, 9.0, 0.0).toFixed(1)),
          overallBand: Number(clampNum(m.overallBand, 0.0, 9.0, 0.0).toFixed(1)),
          durationSec: Math.round(clampNum(m.durationSec, 0, 14400, 0))
        };
      });
    }
    if (Array.isArray(parsed.timedReadingHistory)) {
      base.timedReadingHistory = parsed.timedReadingHistory.filter(function (r) {
        return r && typeof r === 'object' && typeof r.date === 'string';
      }).slice(0, 30).map(function (r) {
        return {
          date: String(r.date || '').slice(0, 20),
          title: String(r.title || '阅读限时整篇').slice(0, 60),
          correct: Math.round(clampNum(r.correct, 0, 40, 0)),
          total: Math.round(clampNum(r.total, 1, 40, 10)),
          elapsedSec: Math.round(clampNum(r.elapsedSec, 0, 3600, 0)),
          weakestMode: typeof r.weakestMode === 'string' ? r.weakestMode.slice(0, 32) : '',
          modeBreakdown: (r.modeBreakdown && typeof r.modeBreakdown === 'object') ? r.modeBreakdown : {}
        };
      });
    }
    if (parsed.itemRatings && typeof parsed.itemRatings === 'object' && !Array.isArray(parsed.itemRatings)) {
      const cleanRatings = {};
      Object.keys(parsed.itemRatings).forEach(function (k) {
        const rec = parsed.itemRatings[k];
        if (rec && typeof rec === 'object' && Number.isFinite(Number(rec.rating))) {
          cleanRatings[k] = {
            rating: Math.round(clampNum(rec.rating, 400, 2600, 1200)),
            attempts: Math.round(clampNum(rec.attempts, 0, 100000, 0)),
            correct: Math.round(clampNum(rec.correct, 0, 100000, 0)),
            avgTimeMs: Math.round(clampNum(rec.avgTimeMs, 0, 600000, 0))
          };
        }
      });
      base.itemRatings = cleanRatings;
    }
    const cleanStr = function (v, maxLen) { return typeof v === 'string' ? v.replace(/[<>]/g, '').slice(0, maxLen) : ''; };
    const validLogModes = ['listening_dictation', 'listening_distractor', 'listening_map', 'reading_tfng', 'reading_synonym', 'reading_heading', 'reading_summary'];
    base.attemptLog = Array.isArray(parsed.attemptLog)
      ? parsed.attemptLog.filter(function (x) {
          return x && typeof x === 'object' && !Array.isArray(x) && typeof x.mode === 'string' && validLogModes.includes(x.mode);
        }).slice(0, 400).map(function (x) {
          return {
            attemptId: cleanStr(x.attemptId, 80),
            ts: cleanStr(x.ts, 40),
            runId: cleanStr(x.runId, 64),
            floor: Math.round(clampNum(x.floor, 0, 99, 0)),
            playMode: x.playMode === 'focus' ? 'focus' : 'roguelike',
            mode: x.mode,
            skill: x.skill === 'listening' ? 'listening' : 'reading',
            itemId: cleanStr(x.itemId, 80),
            sourceTag: cleanStr(x.sourceTag, 80),
            correct: Boolean(x.correct),
            timeMs: Math.round(clampNum(x.timeMs, 0, 600000, 0)),
            targetSec: Math.round(clampNum(x.targetSec, 5, 300, getTargetSec(x.mode))),
            overtime: Boolean(x.overtime),
            overtimeShield: Math.round(clampNum(x.overtimeShield, 0, 200, 0)),
            usedHint: Boolean(x.usedHint),
            errorTag: (typeof x.errorTag === 'string' && getErrorTagById(x.errorTag)) ? x.errorTag : '',
            userAnswer: cleanStr(x.userAnswer, 80),
            correctAnswer: cleanStr(x.correctAnswer, 80),
            playerEloBefore: Math.round(clampNum(x.playerEloBefore, 400, 2600, 1200)),
            playerEloAfter: Math.round(clampNum(x.playerEloAfter, 400, 2600, 1200)),
            subEloBefore: Math.round(clampNum(x.subEloBefore, 400, 2600, 1200)),
            subEloAfter: Math.round(clampNum(x.subEloAfter, 400, 2600, 1200)),
            itemEloBefore: Math.round(clampNum(x.itemEloBefore, 400, 2600, 1200)),
            itemEloAfter: Math.round(clampNum(x.itemEloAfter, 400, 2600, 1200))
          };
        })
      : [];
    if (Array.isArray(parsed.pendingErrorTags)) {
      const seenPending = new Set();
      base.pendingErrorTags = parsed.pendingErrorTags.filter(function (x) {
        if (!x || typeof x !== 'object' || typeof x.attemptId !== 'string' || !x.attemptId.trim()) return false;
        if (seenPending.has(x.attemptId)) return false;
        seenPending.add(x.attemptId);
        return true;
      }).slice(0, 100).map(function (x) {
        return {
          attemptId: cleanStr(String(x.attemptId), 80),
          mode: cleanStr(String(x.mode || 'listening_dictation'), 32),
          itemId: cleanStr(String(x.itemId || ''), 80),
          label: cleanStr(String(x.label || x.itemId || '未标注错题'), 80),
          userAnswer: cleanStr(String(x.userAnswer || ''), 80),
          correctAnswer: cleanStr(String(x.correctAnswer || ''), 80),
          ts: cleanStr(String(x.ts || ''), 40)
        };
      });
    }
    base.recentItemIds = Array.isArray(parsed.recentItemIds)
      ? parsed.recentItemIds.filter(function (x) { return typeof x === 'string' && x; }).slice(0, 40)
      : [];
    base.nemesisPool = sanitizeNemesisPool(parsed.nemesisPool);
    base.paraphraseArchive = Array.isArray(parsed.paraphraseArchive)
      ? parsed.paraphraseArchive.filter(function (p) { return p && typeof p === 'object' && typeof p.stem === 'string' && typeof p.match === 'string'; }).slice(0, 80)
      : [];
    return base;
  }

  function loadMeta() {
    const keys = [META_KEY, 'synonym_spire_meta_v2', 'synonym_spire_meta_v1'];
    for (let i = 0; i < keys.length; i++) {
      let raw = null;
      try { raw = localStorage.getItem(keys[i]); } catch (e) { return defaultMeta(); }
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const clean = sanitizeMeta(parsed);
          if (i > 0) saveMeta(clean); // Migrate recovered v2/v1 archive cleanly to v3
          return clean;
        }
        backupCorruptStorage(keys[i], raw);
      } catch (e) {
        // Back up corrupted archive to an independent key BEFORE falling back / overwriting
        backupCorruptStorage(keys[i], raw);
      }
    }
    return defaultMeta();
  }

  function getPlayMode() {
    return loadMeta().playMode === 'focus' ? 'focus' : 'roguelike';
  }

  function setPlayMode(mode, run) {
    const clean = mode === 'focus' ? 'focus' : 'roguelike';
    const meta = loadMeta();
    meta.playMode = clean;
    saveMeta(meta);
    if (run) {
      run.playMode = clean;
      saveRun(run);
    }
    return clean;
  }

  /* Speed-Training Combat Coupling: JinDan Realm (id >= 4) or Boss Fights activate live overtime enemy shield */
  function isPacePressureActive(metaOverride, enemy) {
    if (enemy && enemy.isBoss) return true;
    const meta = metaOverride || loadMeta();
    const rInfo = getRealmInfo(meta.cultivationXp);
    return Boolean(rInfo && rInfo.realm && rInfo.realm.id >= 4);
  }

  function calcOvertimeShieldGain(tickIndex, isBoss) {
    const t = Number(tickIndex) || 0;
    if (t <= 0 || t > 3) return 0;
    if (t === 1) return isBoss ? 8 : 6;
    return isBoss ? 5 : 4;
  }

  function saveMeta(meta) {
    try {
      localStorage.setItem(META_KEY, JSON.stringify(meta));
      return { ok: true };
    } catch (e) {
      // Auto-compact verbose attemptLog on QuotaExceededError (newest-first, keep latest 100) and retry once
      try {
        const compacted = Object.assign({}, meta);
        if (Array.isArray(compacted.attemptLog) && compacted.attemptLog.length > 100) {
          compacted.attemptLog = compacted.attemptLog.slice(0, 100);
        }
        localStorage.setItem(META_KEY, JSON.stringify(compacted));
        notifyStorageError('存储空间接近上限，已自动精简较早的明细日志（保留最新 100 条，修为、Elo 与错题本不受影响）。');
        return { ok: true, compacted: true };
      } catch (e2) {
        notifyStorageError('浏览器本地存储写入失败（可能空间不足或处于隐私模式），建议先导出学习记录备份。');
        return { ok: false, error: (e2 && e2.message) || 'storage_write_failed' };
      }
    }
  }

  function canReachFinalFloor(map, nodeById, startIds, finalFloorIdx) {
    const queue = startIds.slice();
    const seen = new Set(queue);
    while (queue.length) {
      const id = queue.shift();
      const info = nodeById[id];
      if (!info) continue;
      if (info.rowIdx === finalFloorIdx) return true;
      const nexts = info.node.nextIds || [];
      for (let i = 0; i < nexts.length; i++) {
        if (!seen.has(nexts[i]) && nodeById[nexts[i]]) {
          seen.add(nexts[i]);
          queue.push(nexts[i]);
        }
      }
    }
    return false;
  }

  function validateRunStructure(run) {
    if (!run || typeof run !== 'object' || Array.isArray(run)) return null;
    if (run.status !== 'map') return null;
    if (!Array.isArray(run.map) || !run.map.length) return null;

    // 1. Validate every floor/node and index nodes by ID
    const nodeById = {};
    for (let r = 0; r < run.map.length; r++) {
      const row = run.map[r];
      if (!Array.isArray(row) || !row.length) return null;
      for (let c = 0; c < row.length; c++) {
        const n = row[c];
        if (!n || typeof n !== 'object' || typeof n.id !== 'string' || !n.id.trim()) return null;
        if (typeof n.type !== 'string' || !ROOM_META[n.type] || !Array.isArray(n.nextIds)) return null;
        if (nodeById[n.id]) return null; // duplicate node ID
        n.floor = r + 1;
        nodeById[n.id] = { node: n, rowIdx: r };
      }
    }

    // 2. Validate directed edges strictly point to the next floor and no non-final node is a dead end
    const lastRowIdx = run.map.length - 1;
    for (let r = 0; r < run.map.length; r++) {
      const row = run.map[r];
      for (let c = 0; c < row.length; c++) {
        const n = row[c];
        if (r === lastRowIdx) {
          n.nextIds = [];
        } else {
          const cleanNext = Array.from(new Set(n.nextIds.filter(function (nid) {
            return typeof nid === 'string' && nodeById[nid] && nodeById[nid].rowIdx === r + 1;
          })));
          if (!cleanNext.length) return null; // broken graph: dead end before boss
          n.nextIds = cleanNext;
        }
      }
    }

    // 3. Verify reachability from Floor 1 to final Boss floor
    const floor0Ids = run.map[0].map(function (n) { return n.id; });
    if (!canReachFinalFloor(run.map, nodeById, floor0Ids, lastRowIdx)) return null;

    // 4. Verify currentNodeId & heal any legacy pre-fix Boss softlock (where currentNodeId was saved as Boss)
    if (run.currentNodeId != null) {
      if (typeof run.currentNodeId !== 'string' || !nodeById[run.currentNodeId]) return null;
      const curInfo = nodeById[run.currentNodeId];
      if (curInfo.rowIdx === lastRowIdx) {
        // Recover legacy softlocked save where entering Boss wrote currentNodeId=f5_boss before beating it
        const prevRow = lastRowIdx > 0 ? run.map[lastRowIdx - 1] : null;
        const parentNode = prevRow && prevRow.find(function (p) { return p.nextIds.includes(run.currentNodeId); });
        if (!parentNode) return null;
        run.currentNodeId = parentNode.id;
        run.floor = parentNode.floor;
      } else if (!canReachFinalFloor(run.map, nodeById, curInfo.node.nextIds, lastRowIdx)) {
        return null;
      }
    }

    const rawHp = Number(run.hp);
    if (!Number.isFinite(rawHp) || rawHp <= 0 || run.pendingDefeat) return null; // Defeated run cannot resurrect on reload
    run.maxHp = Math.round(clampNum(run.maxHp, 20, 999, 68));
    run.hp = Math.round(clampNum(rawHp, 1, run.maxHp, 1));
    run.floor = run.currentNodeId && nodeById[run.currentNodeId]
      ? nodeById[run.currentNodeId].node.floor
      : 0;
    run.totalFloors = run.map.length;
    run.activeNodeId = null;
    if (run.lockedNodeId != null) {
      const validNext = run.currentNodeId ? nodeById[run.currentNodeId].node.nextIds : floor0Ids;
      if (typeof run.lockedNodeId !== 'string' || !nodeById[run.lockedNodeId] || !validNext.includes(run.lockedNodeId) || nodeById[run.lockedNodeId].node.resolved) {
        run.lockedNodeId = null;
      }
    } else {
      run.lockedNodeId = null;
    }
    // Sanitize persisted mid-combat enemyState on nodes
    Object.keys(nodeById).forEach(function (nid) {
      const nd = nodeById[nid].node;
      if (nd.enemyState && typeof nd.enemyState === 'object') {
        const emax = Math.round(clampNum(nd.enemyState.maxHp, 10, 999, 46));
        const ehp = Math.round(clampNum(nd.enemyState.hp, 0, emax, emax));
        if (ehp <= 0) {
          // Enemy was already defeated before reload; clamp to 1 HP with battle XP already capped so player finishes cleanly without re-farming
          nd.enemyState.maxHp = emax;
          nd.enemyState.hp = 1;
          nd.battleXpEarned = 999;
        } else {
          nd.enemyState.maxHp = emax;
          nd.enemyState.hp = ehp;
          nd.enemyState.shield = Math.round(clampNum(nd.enemyState.shield, 0, 200, 0));
        }
      }
      if (nd.battleXpEarned != null) nd.battleXpEarned = Math.round(clampNum(nd.battleXpEarned, 0, 999, 0));
    });
    run.shield = Math.round(clampNum(run.shield, 0, 999, 0));
    run.combo = Math.round(clampNum(run.combo, 0, 999, 0));
    run.maxCombo = Math.round(clampNum(run.maxCombo, 0, 999, 0));
    run.listeningBonus = Math.round(clampNum(run.listeningBonus, 0, 100, 4));
    run.readingBonus = Math.round(clampNum(run.readingBonus, 0, 100, 4));
    run.visitedIds = Array.isArray(run.visitedIds)
      ? run.visitedIds.filter(function (x) { return typeof x === 'string' && Boolean(nodeById[x]); })
      : [];
    const legacyUsed = Array.isArray(run.usedItemIds) ? run.usedItemIds.filter(function (x) { return typeof x === 'string'; }) : [];
    const curUsed = Array.isArray(run.usedIds) ? run.usedIds.filter(function (x) { return typeof x === 'string'; }) : [];
    run.usedIds = Array.from(new Set(curUsed.concat(legacyUsed)));
    delete run.usedItemIds;
    run.relics = Array.isArray(run.relics) ? run.relics : [];
    run.potions = Array.isArray(run.potions) ? run.potions : [];
    run.deck = Array.isArray(run.deck) ? run.deck : [];
    const rs = (run.runStats && typeof run.runStats === 'object') ? run.runStats : {};
    run.runStats = {
      listeningCorrect: Math.round(clampNum(rs.listeningCorrect, 0, 100000, 0)),
      listeningTotal: Math.round(clampNum(rs.listeningTotal, 0, 100000, 0)),
      readingCorrect: Math.round(clampNum(rs.readingCorrect, 0, 100000, 0)),
      readingTotal: Math.round(clampNum(rs.readingTotal, 0, 100000, 0)),
      damageDealt: Math.round(clampNum(rs.damageDealt, 0, 1000000, 0)),
      crits: Math.round(clampNum(rs.crits, 0, 100000, 0)),
      cardsPlayed: Math.round(clampNum(rs.cardsPlayed, 0, 100000, 0)),
      roomsCleared: Math.round(clampNum(rs.roomsCleared, 0, 99, 0)),
      nemesisDefeated: Math.round(clampNum(rs.nemesisDefeated, 0, 100000, 0)),
      xpGained: Math.round(clampNum(rs.xpGained, 0, 1000000, 0))
    };
    return run;
  }

  function loadRun() {
    let raw = null;
    try {
      raw = localStorage.getItem(RUN_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return validateRunStructure(parsed);
    } catch (e) {
      if (raw) backupCorruptStorage(RUN_KEY, raw);
      return null;
    }
  }

  function evictSavedRun() {
    try {
      localStorage.removeItem(RUN_KEY);
      return true;
    } catch (e) {
      try {
        localStorage.setItem(RUN_KEY, '{"status":"ended"}');
        return true;
      } catch (e2) {
        return false;
      }
    }
  }

  function saveRun(run) {
    if (run && run.isQuickPractice) return { ok: true };
    if (!run) {
      const cleared = evictSavedRun();
      if (!cleared) notifyStorageError('清理已结束的闯关存档失败，请检查浏览器存储权限。');
      return cleared ? { ok: true } : { ok: false, error: 'run_clear_failed' };
    }
    const serialized = JSON.stringify(run);
    try {
      localStorage.setItem(RUN_KEY, serialized);
      return { ok: true };
    } catch (e) {
      // Free space by compacting older attemptLog entries and retry once
      try {
        const meta = loadMeta();
        if (Array.isArray(meta.attemptLog) && meta.attemptLog.length > 60) {
          meta.attemptLog = meta.attemptLog.slice(0, 60);
          localStorage.setItem(META_KEY, JSON.stringify(meta));
        }
        localStorage.setItem(RUN_KEY, serialized);
        notifyStorageError('存储空间紧张，已精简较早明细日志以保存闯关进度。');
        return { ok: true, compacted: true };
      } catch (e2) {
        // Evict stale saved run so reloading can never resurrect an ended run or replay unclaimed rewards
        const evicted = evictSavedRun();
        notifyStorageError('闯关存档写入失败（空间不足），已自动清除旧存档以防回档异常，建议先导出数据备份。');
        return { ok: false, evictedStaleRun: evicted, error: (e2 && e2.message) || 'run_save_failed' };
      }
    }
  }

  /* ==================== Cultivation Realm Helpers ==================== */
  function getRealmInfo(xp) {
    const realms = global.SpireData.REALMS;
    const val = Math.max(0, Number(xp) || 0);
    let current = realms[0];
    for (let i = realms.length - 1; i >= 0; i--) {
      if (val >= realms[i].minXp) {
        current = realms[i];
        break;
      }
    }
    const isMax = current.id === realms.length - 1;
    const span = Math.max(1, current.nextXp - current.minXp);
    const inStage = Math.max(0, val - current.minXp);
    const pct = isMax ? 100 : Math.min(100, Math.round((inStage / span) * 100));
    const nextRealm = isMax ? null : realms[current.id + 1];
    return {
      xp: val,
      realm: current,
      nextRealm: nextRealm,
      inStage: inStage,
      needInStage: span,
      pct: pct,
      isMax: isMax
    };
  }

  function gainCultivation(run, amount) {
    const gain = Math.max(0, Math.round(Number(amount) || 0));
    if (!gain) return { gain: 0, brokeThrough: false, realm: getRealmInfo(loadMeta().cultivationXp).realm };

    const meta = loadMeta();
    const before = getRealmInfo(meta.cultivationXp).realm;
    meta.cultivationXp = (meta.cultivationXp || 0) + gain;
    const saveRes = saveMeta(meta);
    if (!saveRes || !saveRes.ok) {
      return { gain: 0, saveFailed: true, brokeThrough: false, realm: before, info: getRealmInfo(before.minXp) };
    }

    if (run && run.runStats) {
      run.runStats.xpGained = (run.runStats.xpGained || 0) + gain;
    }

    const afterInfo = getRealmInfo(meta.cultivationXp);
    const brokeThrough = afterInfo.realm.id > before.id;
    if (brokeThrough && run) {
      const hpDiff = Math.max(3, afterInfo.realm.hpBonus - before.hpBonus);
      const atkDiff = Math.max(1, afterInfo.realm.atkBonus - before.atkBonus);
      run.maxHp += hpDiff;
      run.hp = Math.min(run.maxHp, run.hp + 10);
      run.listeningBonus += Math.ceil(atkDiff / 2);
      run.readingBonus += Math.floor(atkDiff / 2);
      saveRun(run);
    }
    return { gain: gain, brokeThrough: brokeThrough, realm: afterInfo.realm, info: afterInfo };
  }

  function shuffle(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i]; copy[i] = copy[j]; copy[j] = tmp;
    }
    return copy;
  }

  function pickRandom(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function escapeHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* ==================== Bidirectional Elo & Mock-Calibrated Band Mapping ==================== */
  function bandToElo(band) {
    const b = Number(band) || 6.0;
    return Math.round(1200 + (b - 5.5) * 200);
  }

  function rawScoreToIeltsBand(correct, total, skill) {
    const tot = Math.max(1, Number(total) || 1);
    const c = Math.max(0, Math.min(tot, Number(correct) || 0));
    if (c === 0) return 0.0;
    const scaled40 = Math.round((c / tot) * 40);
    // Official IELTS Listening & Academic Reading raw-40 conversion tables including realistic low bands
    const table = skill === 'reading'
      ? [[39, 9.0], [37, 8.5], [35, 8.0], [33, 7.5], [30, 7.0], [27, 6.5], [23, 6.0], [19, 5.5], [15, 5.0], [13, 4.5], [10, 4.0], [8, 3.5], [6, 3.0], [4, 2.5], [2, 2.0], [1, 1.0]]
      : [[39, 9.0], [37, 8.5], [35, 8.0], [32, 7.5], [30, 7.0], [26, 6.5], [23, 6.0], [18, 5.5], [16, 5.0], [13, 4.5], [10, 4.0], [8, 3.5], [6, 3.0], [4, 2.5], [2, 2.0], [1, 1.0]];
    for (let i = 0; i < table.length; i++) {
      if (scaled40 >= table[i][0]) return table[i][1];
    }
    return 1.0;
  }

  function getCalibrationOffset(skill, metaOverride) {
    const m = metaOverride || loadMeta();
    const cal = m && m.bandCalibration;
    if (!cal || !cal.sampleCount) return 0;
    if (skill === 'listening') return Number(cal.listeningOffset) || 0;
    if (skill === 'reading') return Number(cal.readingOffset) || 0;
    return ((Number(cal.listeningOffset) || 0) + (Number(cal.readingOffset) || 0)) / 2;
  }

  function eloToBand(elo, skill, metaOverride) {
    const offset = skill ? getCalibrationOffset(skill, metaOverride) : 0;
    const raw = 5.5 + ((Number(elo) || 1200) - 1200) / 200 + offset;
    const clamped = Math.max(1.0, Math.min(9.0, raw));
    return (Math.round(clamped * 2) / 2).toFixed(1);
  }

  function getTargetSec(mode) {
    return TARGET_TIME_SEC[mode] || 35;
  }

  function getItemElo(meta, itemKey, fallbackBand) {
    const rec = meta && meta.itemRatings ? meta.itemRatings[itemKey] : null;
    if (rec && typeof rec.rating === 'number') return rec.rating;
    return bandToElo(fallbackBand || 6.0);
  }

  // Require >= 5 real questions before reporting a Band; apply calibration offset ONCE cleanly (zero double-counting)
  function estimateBand(correct, total, eloOverride, skill, metaOverride) {
    const n = Number(total) || 0;
    if (n < 5) return '待测(' + n + '/5)';
    const c = Math.max(0, Math.min(n, Number(correct) || 0));
    if (c === 0) return '1.0';
    // Bayesian prior anchored at 55% (Band ~6.0) with pseudo-count 4 so small samples never spike
    const smoothed = (c + 2.2) / (n + 4);
    let accBand = 3.0;
    if (smoothed >= 0.90) accBand = 8.0;
    else if (smoothed >= 0.83) accBand = 7.5;
    else if (smoothed >= 0.75) accBand = 7.0;
    else if (smoothed >= 0.66) accBand = 6.5;
    else if (smoothed >= 0.56) accBand = 6.0;
    else if (smoothed >= 0.45) accBand = 5.5;
    else if (smoothed >= 0.35) accBand = 5.0;
    else if (smoothed >= 0.25) accBand = 4.5;
    else if (smoothed >= 0.18) accBand = 4.0;
    else if (smoothed >= 0.10) accBand = 3.5;
    if (typeof eloOverride === 'number') {
      const offset = skill ? getCalibrationOffset(skill, metaOverride) : 0;
      const rawEloBand = 5.5 + (eloOverride - 1200) / 200;
      // Blend uncalibrated signals first, then add residual mock calibration offset ONCE (prevents double-counting)
      const uncalibrated = accBand * 0.45 + rawEloBand * 0.55;
      const calibrated = Math.max(1.0, Math.min(9.0, uncalibrated + offset * 0.55));
      return (Math.round(calibrated * 2) / 2).toFixed(1);
    }
    return accBand.toFixed(1);
  }

  // Calibrate Elo -> Band mapping using real strictly timed Full/Half Mock Exam results (recomputed against current raw Elo to prevent double-counting)
  function recordMockCalibration(result) {
    const r = result || {};
    const meta = loadMeta();
    const lTot = Math.max(1, Math.round(Number(r.listeningTotal) || 10));
    const lCor = Math.max(0, Math.min(lTot, Math.round(Number(r.listeningCorrect) || 0)));
    const rTot = Math.max(1, Math.round(Number(r.readingTotal) || 10));
    const rCor = Math.max(0, Math.min(rTot, Math.round(Number(r.readingCorrect) || 0)));

    const lBand = rawScoreToIeltsBand(lCor, lTot, 'listening');
    const rBand = rawScoreToIeltsBand(rCor, rTot, 'reading');
    const overallBand = Math.round(((lBand + rBand) / 2) * 2) / 2;

    const entry = {
      id: 'mock_' + Date.now().toString(36),
      date: r.date || formatLocalDateKey(new Date()),
      examType: r.examType === 'half' ? 'half' : 'full',
      listeningCorrect: lCor,
      listeningTotal: lTot,
      listeningBand: lBand,
      readingCorrect: rCor,
      readingTotal: rTot,
      readingBand: rBand,
      overallBand: overallBand,
      durationSec: Math.max(0, Math.round(Number(r.durationSec) || 0))
    };
    if (!Array.isArray(meta.mockHistory)) meta.mockHistory = [];
    meta.mockHistory.unshift(entry);
    if (meta.mockHistory.length > 30) meta.mockHistory.length = 30;

    // Recompute residual offset directly from recency-weighted recent mock bands minus CURRENT uncalibrated Elo band
    // so as Elo catches up across exams, residual offset naturally decays toward 0 instead of double-counting!
    const recent = meta.mockHistory.slice(0, 5);
    let wSum = 0, wL = 0, wR = 0;
    recent.forEach(function (mh, idx) {
      const w = Math.pow(0.65, idx);
      wSum += w;
      wL += mh.listeningBand * w;
      wR += mh.readingBand * w;
    });
    const avgMockL = wSum > 0 ? (wL / wSum) : lBand;
    const avgMockR = wSum > 0 ? (wR / wSum) : rBand;
    const rawLEloBand = 5.5 + ((Number(meta.elo.listening) || 1200) - 1200) / 200;
    const rawREloBand = 5.5 + ((Number(meta.elo.reading) || 1200) - 1200) / 200;
    const damp = recent.length === 1 ? 0.75 : 0.85;

    const cal = {
      listeningOffset: Number(clampNum((avgMockL - rawLEloBand) * damp, -1.5, 1.5, 0).toFixed(2)),
      readingOffset: Number(clampNum((avgMockR - rawREloBand) * damp, -1.5, 1.5, 0).toFixed(2)),
      sampleCount: Math.max(recent.length, ((meta.bandCalibration && meta.bandCalibration.sampleCount) || 0) + 1),
      lastCalibratedAt: formatLocalDateKey(new Date())
    };
    meta.bandCalibration = cal;
    const saveRes = saveMeta(meta);
    return { ok: saveRes.ok, entry: entry, calibration: cal };
  }

  function recordTimedReadingSession(session) {
    const s = session || {};
    const meta = loadMeta();
    const entry = {
      date: s.date || formatLocalDateKey(new Date()),
      title: String(s.title || '阅读限时整篇').slice(0, 60),
      correct: Math.max(0, Math.round(Number(s.correct) || 0)),
      total: Math.max(1, Math.round(Number(s.total) || 1)),
      elapsedSec: Math.max(0, Math.round(Number(s.elapsedSec) || 0)),
      weakestMode: String(s.weakestMode || '').slice(0, 32),
      modeBreakdown: (s.modeBreakdown && typeof s.modeBreakdown === 'object') ? s.modeBreakdown : {}
    };
    if (!Array.isArray(meta.timedReadingHistory)) meta.timedReadingHistory = [];
    meta.timedReadingHistory.unshift(entry);
    if (meta.timedReadingHistory.length > 30) meta.timedReadingHistory.length = 30;
    const saveRes = saveMeta(meta);
    return { ok: saveRes.ok, entry: entry };
  }

  /* Record a single answered question:
     - Updates listening/reading totals (1 trial per question/set)
     - Updates Player Elo <-> Item Elo bidirectionally
     - Appends structured per-question attempt log (with responseTimeMs) */
  function recordAttempt(run, info) {
    const meta = loadMeta();
    const skill = info.skill || (String(info.mode || '').startsWith('listening') ? 'listening' : 'reading');
    const correct = Boolean(info.correct);
    const timeMs = Math.max(0, Math.round(Number(info.timeMs) || 0));
    const targetSec = getTargetSec(info.mode);
    const overtime = timeMs > targetSec * 1000;
    const usedHint = Boolean(info.usedHint);
    const itemKey = String(info.mode || 'unknown') + ':' + String(info.itemKey || info.itemId || 'anon');

    if (skill === 'listening') {
      meta.listeningTotal += 1;
      if (run && run.runStats) run.runStats.listeningTotal += 1;
      if (correct) {
        meta.listeningCorrect += 1;
        if (run && run.runStats) run.runStats.listeningCorrect += 1;
      }
    } else {
      meta.readingTotal += 1;
      if (run && run.runStats) run.runStats.readingTotal += 1;
      if (correct) {
        meta.readingCorrect += 1;
        if (run && run.runStats) run.runStats.readingCorrect += 1;
      }
    }

    const playerBefore = Number(meta.elo[skill]) || 1200;
    const itemRec = meta.itemRatings[itemKey] || {
      rating: bandToElo(info.band || 6.0),
      attempts: 0,
      correct: 0,
      avgTimeMs: 0
    };
    const itemBefore = itemRec.rating;

    const expected = 1 / (1 + Math.pow(10, (itemBefore - playerBefore) / 400));
    const score = correct ? ((overtime || usedHint) ? 0.85 : 1.0) : 0.0;
    const totalSkillAttempts = skill === 'listening' ? meta.listeningTotal : meta.readingTotal;
    const kPlayer = totalSkillAttempts <= 15 ? 36 : 24;
    const kItem = 16;

    const playerAfter = Math.max(850, Math.min(1950, Math.round(playerBefore + kPlayer * (score - expected))));
    const itemAfter = Math.max(850, Math.min(1950, Math.round(itemBefore + kItem * (expected - score))));

    meta.elo[skill] = playerAfter;
    const modeKey = String(info.mode || '');
    const subBefore = Number(meta.subElo && meta.subElo[modeKey]) || 1200;
    const subExpected = 1 / (1 + Math.pow(10, (itemBefore - subBefore) / 400));
    const subAfter = Math.max(850, Math.min(1950, Math.round(subBefore + 28 * (score - subExpected))));
    if (modeKey) {
      if (!meta.subElo) meta.subElo = defaultSubElo();
      meta.subElo[modeKey] = subAfter;
    }

    const prevAttempts = itemRec.attempts || 0;
    itemRec.rating = itemAfter;
    itemRec.attempts = prevAttempts + 1;
    itemRec.correct = (itemRec.correct || 0) + (correct ? 1 : 0);
    itemRec.avgTimeMs = Math.round(((itemRec.avgTimeMs || 0) * prevAttempts + timeMs) / itemRec.attempts);
    meta.itemRatings[itemKey] = itemRec;

    const attemptId = 'att_' + Date.now().toString(36) + '_' + (++attemptSeq) + '_' + Math.floor(Math.random() * 1000);
    const activePlayMode = (info.playMode === 'focus' || (run && run.playMode === 'focus') || meta.playMode === 'focus') ? 'focus' : 'roguelike';
    const overtimeShield = Math.max(0, Math.round(Number(info.overtimeShield) || 0));

    const logEntry = {
      attemptId: attemptId,
      ts: new Date().toISOString(),
      runId: run ? run.id : '',
      floor: run ? run.floor : 0,
      playMode: activePlayMode,
      mode: modeKey,
      skill: skill,
      itemId: String(info.itemKey || info.itemId || ''),
      sourceTag: info.sourceTag || '',
      correct: correct,
      timeMs: timeMs,
      targetSec: targetSec,
      overtime: overtime,
      overtimeShield: overtimeShield,
      usedHint: usedHint,
      errorTag: '',
      userAnswer: String(info.userAnswer || '').slice(0, 80),
      correctAnswer: String(info.correctAnswer || '').slice(0, 80),
      playerEloBefore: playerBefore,
      playerEloAfter: playerAfter,
      subEloBefore: subBefore,
      subEloAfter: subAfter,
      itemEloBefore: itemBefore,
      itemEloAfter: itemAfter
    };
    meta.attemptLog.unshift(logEntry);
    if (meta.attemptLog.length > 400) meta.attemptLog.length = 400;

    // Persist untagged wrong attempt into pending error-cause queue so refresh/navigation cannot bypass attribution
    if (!correct && !info.skipPendingTag) {
      if (!Array.isArray(meta.pendingErrorTags)) meta.pendingErrorTags = [];
      if (meta.pendingErrorTags.length >= 100) {
        // Reject new enqueue when full instead of silently dropping oldest untagged record!
        notifyStorageError('待补标错因队列已满 100 条上限，已暂拒新错因入队，请先前往首页完成错因标注！');
      } else {
        meta.pendingErrorTags.unshift({
          attemptId: attemptId,
          mode: modeKey,
          itemId: String(info.itemKey || info.itemId || ''),
          label: String(info.sourceTag || info.itemKey || modeKey).slice(0, 80),
          userAnswer: String(info.userAnswer || '').slice(0, 80),
          correctAnswer: String(info.correctAnswer || '').slice(0, 80),
          ts: logEntry.ts
        });
      }
    }

    saveMeta(meta);
    if (global.SpireTelemetry && typeof global.SpireTelemetry.recordAttemptEvent === 'function') {
      try { global.SpireTelemetry.recordAttemptEvent(logEntry); } catch (e) {}
    }
    const playerDelta = playerAfter - playerBefore;
    const bandAfter = skill === 'listening'
      ? estimateBand(meta.listeningCorrect, meta.listeningTotal, meta.elo.listening, 'listening', meta)
      : estimateBand(meta.readingCorrect, meta.readingTotal, meta.elo.reading, 'reading', meta);
    return {
      attemptId: attemptId,
      playMode: activePlayMode,
      skill: skill,
      mode: modeKey,
      playerBefore: playerBefore,
      playerAfter: playerAfter,
      delta: playerDelta,
      playerDelta: playerDelta,
      bandAfter: bandAfter,
      subBefore: subBefore,
      subAfter: subAfter,
      subDelta: subAfter - subBefore,
      itemBefore: itemBefore,
      itemAfter: itemAfter,
      timeMs: timeMs,
      targetSec: targetSec,
      overtime: overtime,
      overtimeShield: overtimeShield
    };
  }

  function addPendingErrorTag(entry) {
    if (!entry || !entry.attemptId) return false;
    const meta = loadMeta();
    if (!Array.isArray(meta.pendingErrorTags)) meta.pendingErrorTags = [];
    if (meta.pendingErrorTags.some(function (x) { return x.attemptId === entry.attemptId; })) return true;
    if (meta.pendingErrorTags.length >= 100) {
      notifyStorageError('待补标错因队列已满 100 条上限，已暂拒新错因入队，请先前往首页完成错因标注！');
      return false;
    }
    meta.pendingErrorTags.unshift({
      attemptId: String(entry.attemptId).slice(0, 80),
      mode: String(entry.mode || 'listening_dictation').slice(0, 32),
      itemId: String(entry.itemId || '').slice(0, 80),
      label: String(entry.label || entry.itemId || '未标注错题').slice(0, 80),
      userAnswer: String(entry.userAnswer || '').slice(0, 80),
      correctAnswer: String(entry.correctAnswer || '').slice(0, 80),
      ts: entry.ts || new Date().toISOString()
    });
    return saveMeta(meta).ok;
  }

  function removePendingErrorTag(attemptId) {
    if (!attemptId) return false;
    const meta = loadMeta();
    const idx = (meta.pendingErrorTags || []).findIndex(function (p) { return p.attemptId === attemptId; });
    if (idx < 0) return false;
    meta.pendingErrorTags.splice(idx, 1);
    return saveMeta(meta).ok;
  }

  function isItemMastered(itemKey) {
    if (!itemKey) return false;
    const meta = loadMeta();
    const rec = meta.itemRatings && meta.itemRatings[itemKey];
    if (!rec) return false;
    return (rec.attempts || 0) >= 3 && (rec.correct || 0) === (rec.attempts || 0);
  }

  function getPendingErrorTags() {
    return (loadMeta().pendingErrorTags || []).slice();
  }

  function tagAttemptError(attemptId, tagId) {
    if (!attemptId) return null;
    const tag = getErrorTagById(tagId);
    const meta = loadMeta();
    const target = (meta.attemptLog || []).find(function (r) { return r.attemptId === attemptId; });
    const pendingIdx = (meta.pendingErrorTags || []).findIndex(function (p) { return p.attemptId === attemptId; });
    const pendingEntry = pendingIdx >= 0 ? meta.pendingErrorTags[pendingIdx] : null;
    if (!target && !pendingEntry) return null;

    if (target) target.errorTag = tag ? tag.id : '';
    if (tag && pendingIdx >= 0) meta.pendingErrorTags.splice(pendingIdx, 1);
    saveMeta(meta);

    const srsMode = (target && target.mode) || (pendingEntry && pendingEntry.mode) || '';
    const srsItemId = (target && target.itemId) || (pendingEntry && pendingEntry.itemId) || '';
    if (tag && global.SpireSRS && typeof global.SpireSRS.updateCardErrorType === 'function' && srsItemId) {
      const core = mapToCoreErrorCause(tag.id);
      const cardId = String(srsItemId).startsWith('vocab:') ? srsItemId : (srsMode + ':' + srsItemId);
      global.SpireSRS.updateCardErrorType(cardId, core ? core.id : tag.id);
    }
    if (tag && target && global.SpireTelemetry && typeof global.SpireTelemetry.recordErrorTagEvent === 'function') {
      try { global.SpireTelemetry.recordErrorTagEvent(attemptId, tag.id); } catch (e) {}
    }
    return tag;
  }

  function advanceReviewSeq() {
    const meta = loadMeta();
    meta.reviewSeq = (meta.reviewSeq || 0) + 1;
    saveMeta(meta);
    return meta.reviewSeq;
  }

  function getAnalyticsSummary() {
    const meta = loadMeta();
    const logs = meta.attemptLog || [];
    const lLogs = logs.filter(function (x) { return x.skill === 'listening'; });
    const rLogs = logs.filter(function (x) { return x.skill === 'reading'; });
    const avgSec = function (arr) {
      if (!arr.length) return 0;
      const sum = arr.reduce(function (acc, x) { return acc + (Number(x.timeMs) || 0); }, 0);
      return Number((sum / arr.length / 1000).toFixed(1));
    };
    const isEntryOvertime = function (x) {
      const tSec = (Number(x.timeMs) || 0) / 1000;
      const target = Number(x.targetSec) || getTargetSec(x.mode);
      return Boolean(x.overtime || tSec > target);
    };
    const overtimeCount = logs.filter(isEntryOvertime).length;

    const subskills = SUBSKILL_META.map(function (sm) {
      const mLogs = logs.filter(function (x) { return x.mode === sm.mode; });
      const attempts = mLogs.length;
      const correct = mLogs.filter(function (x) { return x.correct; }).length;
      const ot = mLogs.filter(function (x) { return x.overtime; }).length;
      const targetSec = getTargetSec(sm.mode);
      const aSec = avgSec(mLogs);
      const subEloVal = Number(meta.subElo && meta.subElo[sm.mode]) || 1200;
      const subBand = attempts > 0 ? eloToBand(subEloVal, sm.skill, meta) : '样本不足';
      return {
        mode: sm.mode,
        short: sm.short,
        label: sm.label,
        skill: sm.skill,
        elo: subEloVal,
        band: subBand,
        attempts: attempts,
        correct: correct,
        accuracy: attempts ? Math.round((correct / attempts) * 100) : null,
        avgSec: aSec,
        targetSec: targetSec,
        avgRatio: attempts ? Number((aSec / targetSec).toFixed(2)) : null,
        overtimeCount: ot
      };
    });

    const quadrants = { fastAccurate: 0, slowAccurate: 0, fastWrong: 0, slowWrong: 0, points: [] };
    logs.slice(0, 120).forEach(function (r, idx) {
      const tSec = (Number(r.timeMs) || 0) / 1000;
      const target = Number(r.targetSec) || getTargetSec(r.mode);
      const ratio = Number((tSec / Math.max(1, target)).toFixed(2));
      const isOver = Boolean(r.overtime || ratio > 1.0);
      let qKey = 'fastAccurate';
      if (r.correct && !isOver) { quadrants.fastAccurate++; qKey = 'fastAccurate'; }
      else if (r.correct && isOver) { quadrants.slowAccurate++; qKey = 'slowAccurate'; }
      else if (!r.correct && !isOver) { quadrants.fastWrong++; qKey = 'fastWrong'; }
      else { quadrants.slowWrong++; qKey = 'slowWrong'; }

      const sm = SUBSKILL_META.find(function (m) { return m.mode === r.mode; });
      quadrants.points.push({
        idx: idx,
        mode: r.mode,
        short: sm ? sm.short : r.mode,
        skill: r.skill,
        sourceTag: r.sourceTag || r.itemId,
        correct: Boolean(r.correct),
        overtime: isOver,
        usedHint: Boolean(r.usedHint),
        timeSec: Number(tSec.toFixed(1)),
        targetSec: target,
        ratio: ratio,
        quadrant: qKey
      });
    });

    // Generate concise automated diagnostic prescription
    let diagnosis = '尚无足够作答记录：完成 3–5 题听读试炼后，此处将自动识别最弱子能力与速度-准确率失分象限。';
    if (logs.length >= 1) {
      const attempted = subskills.filter(function (s) { return s.attempts > 0; });
      attempted.sort(function (a, b) { return (a.elo - b.elo) || ((a.accuracy || 0) - (b.accuracy || 0)); });
      const weakest = attempted[0];
      const strongest = attempted[attempted.length - 1];
      const qCounts = [
        { k: 'fastWrong', n: quadrants.fastWrong, tip: '失分集中在【快而马虎】区：建议提交前放慢 4–5 秒，重点核查单复数 -s、题干限定词（always/only）与转折后信息。' },
        { k: 'slowWrong', n: quadrants.slowWrong, tip: '瓶颈位于【又慢又错】区：建议优先用「听词筑基」夯实高频拼写，并在阅读中严格执行“先扫定位词、再判同义替换”。' },
        { k: 'slowAccurate', n: quadrants.slowAccurate, tip: '表现偏向【准但太慢】区：理解力已达标，下一步请严格对照右上角计时条练速读扫词与一次盲听直出。' }
      ].sort(function (a, b) { return b.n - a.n; });

      const parts = [];
      if (weakest) {
        parts.push('当前最需补强子项：【' + weakest.label + '】（子 Elo ' + weakest.elo + '，正确率 ' + weakest.accuracy + '%，均时 ' + weakest.avgSec + 's/' + weakest.targetSec + 's）');
      }
      if (strongest && strongest !== weakest && strongest.attempts >= 1) {
        parts.push('优势维度：【' + strongest.label + '】（子 Elo ' + strongest.elo + '）');
      }
      if (qCounts[0].n > 0) parts.push(qCounts[0].tip);
      else parts.push('目前作答均落入【又快又准】理想象限，可尝试更高分数段或开启 AI 实时推演冲刺 7.0+！');
      diagnosis = parts.join('；');
    }

    // A/B Cognitive Load Comparison (roguelike vs focus)
    const calcModeCohort = function (pm) {
      const arr = logs.filter(function (x) {
        const entryPm = x.playMode === 'focus' ? 'focus' : 'roguelike';
        return entryPm === pm;
      });
      const n = arr.length;
      const okN = arr.filter(function (x) { return x.correct; }).length;
      const otN = arr.filter(isEntryOvertime).length;
      return {
        playMode: pm,
        label: PLAY_MODES[pm].label,
        count: n,
        correct: okN,
        accuracy: n ? Math.round((okN / n) * 100) : null,
        avgSec: avgSec(arr),
        overtimeRate: n ? Math.round((otN / n) * 100) : 0
      };
    };
    const abComparison = {
      roguelike: calcModeCohort('roguelike'),
      focus: calcModeCohort('focus')
    };

    // Metacognitive Error-Attribution Report (30-question milestone + instant preview)
    const wrongLogs = logs.filter(function (x) { return !x.correct; });
    const taggedLogs = logs.filter(function (x) { return Boolean(x.errorTag && getErrorTagById(x.errorTag)); });
    const tagCounts = {};
    taggedLogs.forEach(function (x) {
      tagCounts[x.errorTag] = (tagCounts[x.errorTag] || 0) + 1;
    });
    const ranking = Object.keys(tagCounts).map(function (tid) {
      const def = getErrorTagById(tid);
      const cnt = tagCounts[tid];
      return {
        id: tid,
        label: def ? def.label : tid,
        skill: def ? def.skill : 'both',
        count: cnt,
        sharePct: taggedLogs.length ? Math.round((cnt / taggedLogs.length) * 100) : 0,
        advice: def ? def.advice : ''
      };
    }).sort(function (a, b) { return b.count - a.count; });

    const milestoneTarget = 30;
    const reportUnlocked = logs.length >= milestoneTarget || taggedLogs.length >= 8;
    let errorSummaryText = '答错后点击 1 秒「错因标签」完成元认知自检，累计 30 题（或标注 8 道错题）即可解锁完整个人雅思听读弱点诊断报告。';
    if (ranking.length) {
      const top = ranking[0];
      const second = ranking[1];
      errorSummaryText = '头号失分根因：【' + top.label + '】（占已标注错题 ' + top.sharePct + '%，' + top.count + ' 次）' +
        (second ? ('；次要根因：【' + second.label + '】（' + second.sharePct + '%）') : '') +
        '。靶向建议：' + top.advice;
    }
    const errorReport = {
      milestoneTarget: milestoneTarget,
      totalAttempts: logs.length,
      progressPct: Math.min(100, Math.round((logs.length / milestoneTarget) * 100)),
      totalWrong: wrongLogs.length,
      taggedCount: taggedLogs.length,
      unlocked: reportUnlocked,
      ranking: ranking,
      summaryText: errorSummaryText
    };

    const coreCounts = {};
    const coreDecayed = {};
    const nowMs = Date.now();
    CORE_ERROR_CAUSES.forEach(function (c) { coreCounts[c.id] = 0; coreDecayed[c.id] = 0; });
    taggedLogs.forEach(function (x) {
      const mapped = mapToCoreErrorCause(x.errorTag);
      if (!mapped) return;
      coreCounts[mapped.id] = (coreCounts[mapped.id] || 0) + 1;
      const parsedTs = x.ts ? Date.parse(x.ts) : NaN;
      const ageDays = Number.isFinite(parsedTs) ? Math.max(0, (nowMs - parsedTs) / 86400000) : 0;
      const decay = Math.pow(0.88, Math.min(30, ageDays));
      coreDecayed[mapped.id] = (coreDecayed[mapped.id] || 0) + decay;
    });
    const totalDecayed = Object.keys(coreDecayed).reduce(function (s, k) { return s + (coreDecayed[k] || 0); }, 0);
    const coreCauseRanking = CORE_ERROR_CAUSES.map(function (c) {
      const cnt = coreCounts[c.id] || 0;
      const dw = Number((coreDecayed[c.id] || 0).toFixed(3));
      return {
        id: c.id,
        label: c.label,
        short: c.short,
        skill: c.skill,
        targetModes: c.targetModes.slice(),
        count: cnt,
        decayedWeight: dw,
        sharePct: totalDecayed > 0 ? Math.round((dw / totalDecayed) * 100) : 0,
        advice: c.advice
      };
    }).filter(function (x) { return x.count > 0; }).sort(function (a, b) {
      return (b.decayedWeight - a.decayedWeight) || (b.count - a.count);
    });

    const adaptivePlan = computeAdaptiveMixFromData(subskills, coreCauseRanking, meta.timedReadingHistory || []);
    const hasLSample = (meta.listeningTotal || 0) > 0 || ((meta.bandCalibration && meta.bandCalibration.sampleCount) || 0) > 0;
    const hasRSample = (meta.readingTotal || 0) > 0 || ((meta.bandCalibration && meta.bandCalibration.sampleCount) || 0) > 0;

    return {
      totalAttempts: logs.length,
      playMode: meta.playMode || 'roguelike',
      listeningElo: meta.elo.listening,
      readingElo: meta.elo.reading,
      listeningBand: estimateBand(meta.listeningCorrect, meta.listeningTotal, meta.elo.listening, 'listening', meta),
      readingBand: estimateBand(meta.readingCorrect, meta.readingTotal, meta.elo.reading, 'reading', meta),
      listeningCalibratedBand: hasLSample ? eloToBand(meta.elo.listening, 'listening', meta) : '样本不足',
      readingCalibratedBand: hasRSample ? eloToBand(meta.elo.reading, 'reading', meta) : '样本不足',
      bandCalibration: meta.bandCalibration || { listeningOffset: 0, readingOffset: 0, sampleCount: 0, lastCalibratedAt: '' },
      mockHistory: meta.mockHistory || [],
      timedReadingHistory: meta.timedReadingHistory || [],
      listeningAvgSec: avgSec(lLogs),
      readingAvgSec: avgSec(rLogs),
      overtimeRate: logs.length ? Math.round((overtimeCount / logs.length) * 100) : 0,
      calibratedItems: Object.keys(meta.itemRatings || {}).length,
      subskills: subskills,
      quadrants: quadrants,
      abComparison: abComparison,
      errorReport: errorReport,
      coreCauseRanking: coreCauseRanking,
      pendingErrorTags: (meta.pendingErrorTags || []).slice(),
      adaptivePlan: adaptivePlan,
      diagnosis: diagnosis,
      recentLogs: logs.slice(0, 40)
    };
  }

  function computeAdaptiveMixFromData(subskills, coreCauseRanking, timedReadingHistory) {
    const lSubs = (subskills || []).filter(function (s) { return s.skill === 'listening'; });
    const rSubs = (subskills || []).filter(function (s) { return s.skill === 'reading'; });
    const sortWeak = function (arr) {
      return arr.slice().sort(function (a, b) {
        const scoreA = (a.elo || 1200) + (a.attempts > 0 ? ((a.accuracy || 0) - 65) * 3 : 20);
        const scoreB = (b.elo || 1200) + (b.attempts > 0 ? ((b.accuracy || 0) - 65) * 3 : 20);
        return scoreA - scoreB;
      });
    };
    const lSorted = sortWeak(lSubs);
    const rSorted = sortWeak(rSubs);

    const lWeights = { listening_dictation: 1, listening_distractor: 1, listening_map: 1 };
    const rWeights = { reading_tfng: 1, reading_synonym: 1, reading_heading: 1, reading_summary: 1 };

    // 1. Boost weakest listening & weakest reading mode (incl. latest 20-min timed reading weakest type!)
    const weakestL = lSorted.find(function (x) { return x.attempts > 0; }) || lSorted[0];
    const latestTimedWeak = (timedReadingHistory && timedReadingHistory[0] && timedReadingHistory[0].weakestMode && rWeights[timedReadingHistory[0].weakestMode] != null)
      ? timedReadingHistory[0].weakestMode : '';
    const weakestR = (latestTimedWeak && rSubs.find(function (x) { return x.mode === latestTimedWeak; }))
      || rSorted.find(function (x) { return x.attempts > 0; }) || rSorted[0];

    if (weakestL && weakestL.attempts > 0) lWeights[weakestL.mode] += 1.5;
    if (weakestR && (weakestR.attempts > 0 || latestTimedWeak)) rWeights[weakestR.mode] += 1.5;

    // 2. Boost modes proportionally by time-decayed error cause share (not fixed rank constants!)
    const topCause = (coreCauseRanking && coreCauseRanking[0]) || null;
    (coreCauseRanking || []).slice(0, 3).forEach(function (cause) {
      if (!cause) return;
      const boost = Math.max(0.4, Math.min(3.0, ((cause.sharePct || 0) / 100) * 3.2));
      (cause.targetModes || []).forEach(function (m) {
        if (lWeights[m] != null) lWeights[m] = Number((lWeights[m] + boost).toFixed(2));
        if (rWeights[m] != null) rWeights[m] = Number((rWeights[m] + boost).toFixed(2));
      });
    });

    const buildPriorityOrder = function (weightsObj) {
      return Object.keys(weightsObj).sort(function (a, b) { return weightsObj[b] - weightsObj[a]; });
    };
    const lOrder = buildPriorityOrder(lWeights);
    const rOrder = buildPriorityOrder(rWeights);

    const reasons = [];
    if (topCause) reasons.push('近期头号错因「' + topCause.label + '」（加权占比 ' + topCause.sharePct + '%）');
    if (weakestL && weakestL.attempts > 0) reasons.push('听力弱项「' + weakestL.label + '」');
    if (weakestR && (weakestR.attempts > 0 || latestTimedWeak)) reasons.push('阅读弱项「' + weakestR.label + '」');

    const topLName = (ROOM_META[lOrder[0]] && ROOM_META[lOrder[0]].label) || lOrder[0];
    const topRName = (ROOM_META[rOrder[0]] && ROOM_META[rOrder[0]].label) || rOrder[0];
    const summaryText = reasons.length
      ? ('依据' + reasons.join(' + ') + '，已自动提高【' + topLName + '】与【' + topRName + '】在明日/今日任务流中的权重配比。')
      : '完成首批做题并标注错因后，系统将自动根据你的近期错因分布与最弱题型调整明日任务流权重配比。';

    return {
      hasSignal: reasons.length > 0,
      topCause: topCause,
      weakestListening: weakestL ? weakestL.mode : 'listening_dictation',
      weakestReading: weakestR ? weakestR.mode : 'reading_tfng',
      listeningWeights: lWeights,
      readingWeights: rWeights,
      listeningOrder: lOrder,
      readingOrder: rOrder,
      summaryText: summaryText
    };
  }

  function computeAdaptiveMix() {
    return getAnalyticsSummary().adaptivePlan;
  }

  function escapeMdHtml(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function escapeMdCell(val) {
    return escapeMdHtml(val)
      .replace(/\\/g, '\\\\')
      .replace(/\|/g, '\\|')
      .replace(/`/g, '\\`')
      .replace(/\r?\n/g, ' ')
      .trim();
  }

  function exportWeaknessReportMarkdown() {
    const meta = loadMeta();
    const rInfo = getRealmInfo(meta.cultivationXp);
    const s = getAnalyticsSummary();
    const lines = [
      '# 词境飞升 · 个人雅思听读弱点诊断报告',
      '',
      '- 生成日期：' + formatLocalDateKey(new Date()),
      '- 当前境界：**' + escapeMdCell(rInfo.realm.name) + '**（累计 ' + rInfo.xp + ' 修为 · 总作答 ' + s.totalAttempts + ' 题）',
      '- 综合能力：听力 Elo **' + s.listeningElo + '**（' + escapeMdCell(s.listeningBand) + '，均时 ' + s.listeningAvgSec + 's） / 阅读 Elo **' + s.readingElo + '**（' + escapeMdCell(s.readingBand) + '，均时 ' + s.readingAvgSec + 's）',
      '- 超时作答占比：**' + s.overtimeRate + '%**（又快又准 ' + s.quadrants.fastAccurate + ' / 准但太慢 ' + s.quadrants.slowAccurate + ' / 快而马虎 ' + s.quadrants.fastWrong + ' / 又慢又错 ' + s.quadrants.slowWrong + '）',
      '',
      '## 一、七维子能力画像',
      '| 维度 | 子 Elo | 正确率 | 均时 / 目标 | 作答数 |',
      '| :--- | :---: | :---: | :---: | :---: |'
    ];
    s.subskills.forEach(function (sub) {
      lines.push('| ' + escapeMdCell(sub.label) + ' | ' + sub.elo + ' | ' + (sub.attempts ? (sub.accuracy + '%') : '待测') + ' | ' + (sub.attempts ? (sub.avgSec + 's / ' + sub.targetSec + 's') : ('- / ' + sub.targetSec + 's')) + ' | ' + sub.attempts + ' |');
    });
    lines.push('', '## 二、认知负荷 A/B 模式对照', '| 模式 | 样本量 | 正确率 | 均时 | 超时率 |', '| :--- | :---: | :---: | :---: | :---: |');
    [s.abComparison.roguelike, s.abComparison.focus].forEach(function (c) {
      lines.push('| ' + escapeMdCell(c.label) + ' | ' + c.count + ' | ' + (c.count ? (c.accuracy + '%') : '-') + ' | ' + (c.count ? (c.avgSec + 's') : '-') + ' | ' + (c.count ? (c.overtimeRate + '%') : '-') + ' |');
    });
    lines.push('', '## 三、元认知错因归因与靶向处方');
    lines.push('> ' + escapeMdHtml(s.errorReport.summaryText || '').replace(/\r?\n/g, ' '), '');
    if (s.errorReport.ranking.length) {
      lines.push('| 错因标签 | 次数 | 占比 | 靶向改进建议 |', '| :--- | :---: | :---: | :--- |');
      s.errorReport.ranking.forEach(function (rk) {
        lines.push('| ' + escapeMdCell(rk.label) + ' | ' + rk.count + ' | ' + rk.sharePct + '% | ' + escapeMdCell(rk.advice) + ' |');
      });
    }
    lines.push('', '> 智能综合诊断：' + escapeMdHtml(s.diagnosis || '').replace(/\r?\n/g, ' '));
    return lines.join('\n');
  }

  function exportAttemptLogJson() {
    const meta = loadMeta();
    const s = getAnalyticsSummary();
    return JSON.stringify({
      exportedAt: new Date().toISOString(),
      realm: getRealmInfo(meta.cultivationXp).realm.name,
      playMode: meta.playMode || 'roguelike',
      elo: meta.elo,
      subElo: meta.subElo,
      abComparison: s.abComparison,
      errorReport: s.errorReport,
      itemRatings: meta.itemRatings,
      attemptLog: meta.attemptLog
    }, null, 2);
  }

  function exportAttemptLogCsv() {
    const meta = loadMeta();
    const esc = function (v) {
      let s = String(v == null ? '' : v);
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    };
    const header = ['timestamp', 'attemptId', 'runId', 'floor', 'playMode', 'mode', 'skill', 'itemId', 'sourceTag', 'correct', 'timeMs', 'targetSec', 'overtime', 'overtimeShield', 'usedHint', 'errorTag', 'playerEloBefore', 'playerEloAfter', 'subEloAfter', 'itemEloBefore', 'itemEloAfter', 'userAnswer', 'correctAnswer'];
    const rows = [header.join(',')];
    (meta.attemptLog || []).forEach(function (r) {
      rows.push([
        r.ts, r.attemptId || '', r.runId, r.floor, r.playMode || 'roguelike', r.mode, r.skill, r.itemId, r.sourceTag,
        r.correct ? 1 : 0, r.timeMs, r.targetSec, r.overtime ? 1 : 0, r.overtimeShield || 0, r.usedHint ? 1 : 0, r.errorTag || '',
        r.playerEloBefore, r.playerEloAfter, typeof r.subEloAfter === 'number' ? r.subEloAfter : '',
        r.itemEloBefore, r.itemEloAfter,
        r.userAnswer, r.correctAnswer
      ].map(esc).join(','));
    });
    return '\uFEFF' + rows.join('\r\n');
  }

  function normalizeSpelling(str) {
    return String(str || '').toLowerCase().replace(/[£$€,\.\-\?!'"’‘]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function checkDictationAnswer(userInput, acceptedAnswers) {
    const clean = normalizeSpelling(userInput);
    if (!clean) return false;
    return (acceptedAnswers || []).some(function (ans) { return normalizeSpelling(ans) === clean; });
  }

  function buildSpellingDiff(userInput, correctAnswer) {
    const u = String(userInput || '').trim();
    const c = String(correctAnswer || '').trim();
    if (!u) return '<span class="diff-miss">(未作答)</span> → <span class="diff-ok">' + escapeHtml(c) + '</span>';
    const maxLen = Math.max(u.length, c.length);
    let uHtml = '';
    for (let i = 0; i < maxLen; i++) {
      const uc = u[i] || '';
      const cc = c[i] || '';
      if (uc.toLowerCase() === cc.toLowerCase() && uc) uHtml += '<span class="diff-ok">' + escapeHtml(uc) + '</span>';
      else if (uc) uHtml += '<span class="diff-bad">' + escapeHtml(uc) + '</span>';
      else uHtml += '<span class="diff-miss">_</span>';
    }
    return uHtml + ' <span class="diff-arrow">→</span> <strong class="diff-target">' + escapeHtml(c) + '</strong>';
  }

  function hasDoubleLetter(word) { return /([a-zA-Z])\1/.test(String(word || '')); }

  function buildDoubleLetterMask(word) {
    const chars = String(word || '').split('');
    return chars.map(function (ch, idx) {
      if (ch === ' ') return ' ';
      const prev = chars[idx - 1] && chars[idx - 1].toLowerCase() === ch.toLowerCase();
      const next = chars[idx + 1] && chars[idx + 1].toLowerCase() === ch.toLowerCase();
      if (prev || next) return ch.toUpperCase();
      if (idx === 0) return ch;
      return '·';
    }).join('');
  }

  let uidSeq = 1;
  function makeCardInstance(cardId, upgraded) {
    return { uid: 'c_' + Date.now().toString(36) + '_' + (uidSeq++), id: cardId, upgraded: Boolean(upgraded) };
  }

  function getCardDef(inst) {
    const base = global.SpireData.CARDS[inst.id];
    if (!base) return null;
    return {
      uid: inst.uid, id: base.id, upgraded: Boolean(inst.upgraded),
      name: inst.upgraded ? base.upName : base.name, en: base.en,
      cost: base.cost, type: base.type, rarity: base.rarity,
      skillTag: base.skillTag, art: base.art,
      desc: inst.upgraded ? base.upDesc : base.desc,
      effect: inst.upgraded ? base.upEffect : base.effect
    };
  }

  function draftRewardCards(count, guaranteeRare) {
    const allIds = Object.keys(global.SpireData.CARDS).filter(function (id) { return global.SpireData.CARDS[id].rarity !== 'starter'; });
    const rareIds = allIds.filter(function (id) { const r = global.SpireData.CARDS[id].rarity; return r === 'rare' || r === 'legendary'; });
    const picked = [];
    if (guaranteeRare && rareIds.length) picked.push(pickRandom(rareIds));
    const shuffled = shuffle(allIds);
    for (let i = 0; i < shuffled.length && picked.length < count; i++) {
      if (!picked.includes(shuffled[i])) picked.push(shuffled[i]);
    }
    return picked.map(function (id) { return makeCardInstance(id, false); });
  }

  const ROOM_META = {
    listening_dictation: { label: '听力填空', short: '听力填空', skill: 'listening', desc: '听力 Part 1/4 拼写、单复数与数字陷阱训练', color: '#2589bd' },
    listening_distractor: { label: '听力干扰', short: '听力干扰', skill: 'listening', desc: '听力 Part 2/3 转折改口与干扰项辨析', color: '#2589bd' },
    listening_map: { label: '听力地图', short: '听力地图', skill: 'listening', desc: '听力 Part 2 空间方位与路线定位', color: '#2589bd' },
    reading_tfng: { label: '阅读 T/F/NG', short: 'T/F/NG', skill: 'reading', desc: '阅读判断真假与原文定位举证', color: '#148f77' },
    reading_synonym: { label: '同义替换', short: '同义替换', skill: 'reading', desc: '快速配对剑雅高频同义改写表达', color: '#148f77' },
    reading_heading: { label: '段落主旨', short: '段落主旨', skill: 'reading', desc: '阅读段落大意速配（List of Headings）', color: '#148f77' },
    reading_summary: { label: '摘要填空', short: '摘要填空', skill: 'reading', desc: '阅读摘要填空与段落信息匹配', color: '#148f77' },
    elite: { label: '错题复仇战', short: '错题复仇', skill: 'mixed', desc: '优先重练已到期的旧错题，连续间隔答对 3 次彻底斩除', color: '#d64933' },
    rest: { label: '灵泉休整', short: '灵泉休整', skill: 'neutral', desc: '打坐恢复气血并获得额外修为，备战终极关', color: '#148f77' },
    boss: { label: '渡劫首领战', short: '终极关', skill: 'mixed', desc: '听力 + 阅读双阶段终极挑战，通关即飞升', color: '#d64933' }
  };

  /* Crisp 5-Stage Fast Climb (~5 minutes per run, zero shop/card/event filler) */
  function generateSpireMap() {
    const rows = [];
    const templates = [
      ['listening_dictation', 'reading_tfng', 'reading_summary'],
      ['listening_distractor', 'reading_synonym', 'listening_map'],
      ['reading_heading', 'elite'],
      ['rest']
    ];

    for (let r = 0; r < templates.length; r++) {
      const floor = r + 1;
      const types = r === 1 ? shuffle(templates[r]) : templates[r].slice();
      rows.push(types.map(function (type, col) {
        return { id: 'f' + floor + '_c' + col, floor: floor, col: col, colCount: types.length, type: type, nextIds: [] };
      }));
    }

    rows.push([{ id: 'f5_boss', floor: 5, col: 0, colCount: 1, type: 'boss', bossId: pickRandom(global.SpireData.BOSSES).id, nextIds: [] }]);

    for (let r = 0; r < rows.length - 1; r++) {
      const cur = rows[r];
      const nxt = rows[r + 1];
      const incomingCount = {};
      nxt.forEach(function (n) { incomingCount[n.id] = 0; });

      cur.forEach(function (node, i) {
        if (nxt.length === 1) { node.nextIds.push(nxt[0].id); incomingCount[nxt[0].id]++; return; }
        const ratio = cur.length === 1 ? 0.5 : i / (cur.length - 1);
        const targetIdx = Math.round(ratio * (nxt.length - 1));
        const candidates = [targetIdx];
        if (targetIdx - 1 >= 0) candidates.push(targetIdx - 1);
        if (targetIdx + 1 < nxt.length) candidates.push(targetIdx + 1);
        Array.from(new Set(candidates)).sort(function (a, b) { return a - b; }).forEach(function (ci) {
          node.nextIds.push(nxt[ci].id); incomingCount[nxt[ci].id]++;
        });
      });

      nxt.forEach(function (n, j) {
        if (incomingCount[n.id] === 0) {
          const parentIdx = Math.min(cur.length - 1, Math.round((j / Math.max(1, nxt.length - 1)) * (cur.length - 1)));
          if (!cur[parentIdx].nextIds.includes(n.id)) cur[parentIdx].nextIds.push(n.id);
        }
      });
    }
    return rows;
  }

  function createQuickPracticeRun(mode) {
    const meta = loadMeta();
    const realm = getRealmInfo(meta.cultivationXp).realm;
    const atkHalf = Math.floor(realm.atkBonus / 2);
    return {
      id: 'practice_' + Date.now(),
      isQuickPractice: true,
      playMode: 'focus',
      practiceMode: mode || 'listening_dictation',
      archetypeId: 'practice',
      archetypeName: '词境学子',
      hp: 999,
      maxHp: 999,
      shield: 0,
      gold: 0,
      floor: 0,
      totalFloors: 0,
      combo: 0,
      maxCombo: 0,
      listeningBonus: 4 + (realm.atkBonus - atkHalf),
      readingBonus: 4 + atkHalf,
      relics: [],
      potions: [],
      deck: [],
      map: [],
      currentNodeId: null,
      visitedIds: [],
      usedIds: [],
      preferLatest: true,
      runStats: {
        listeningCorrect: 0, listeningTotal: 0,
        readingCorrect: 0, readingTotal: 0,
        damageDealt: 0, crits: 0, cardsPlayed: 0,
        roomsCleared: 0, nemesisDefeated: 0, xpGained: 0
      },
      status: 'practice'
    };
  }

  function createNewRun(archetypeId) {
    const meta = loadMeta();
    meta.totalRuns++;
    // New run advances reviewSeq so previously missed items become due for true cross-session spaced review
    meta.reviewSeq = (meta.reviewSeq || 0) + 2;
    saveMeta(meta);

    const realm = getRealmInfo(meta.cultivationXp).realm;
    const startHp = 68 + realm.hpBonus;
    const atkHalf = Math.floor(realm.atkBonus / 2);

    const run = {
      id: 'run_' + Date.now(),
      isQuickPractice: false,
      playMode: 'roguelike',
      archetypeId: archetypeId || 'balanced',
      archetypeName: '词境修行者',
      hp: startHp,
      maxHp: startHp,
      shield: 0,
      gold: 0,
      floor: 0,
      totalFloors: 5,
      combo: 0,
      maxCombo: 0,
      listeningBonus: 4 + (realm.atkBonus - atkHalf),
      readingBonus: 4 + atkHalf,
      relics: [],
      potions: [],
      deck: [],
      map: generateSpireMap(),
      currentNodeId: null,
      lockedNodeId: null,
      visitedIds: [],
      usedIds: [],
      preferLatest: true,
      runStats: {
        listeningCorrect: 0, listeningTotal: 0,
        readingCorrect: 0, readingTotal: 0,
        damageDealt: 0, crits: 0, cardsPlayed: 0,
        roomsCleared: 0, nemesisDefeated: 0, xpGained: 0
      },
      status: 'map'
    };
    saveRun(run);
    return run;
  }

  function getNodeById(run, nodeId) {
    for (let r = 0; r < run.map.length; r++) {
      for (let c = 0; c < run.map[r].length; c++) {
        if (run.map[r][c].id === nodeId) return run.map[r][c];
      }
    }
    return null;
  }

  function getSelectableNodeIds(run) {
    if (!run || run.status !== 'map') return [];
    if (run.hp <= 0 || run.pendingDefeat) return [];
    if (run.lockedNodeId) {
      const locked = getNodeById(run, run.lockedNodeId);
      if (locked && !locked.resolved) return [locked.id];
    }
    if (!run.currentNodeId) return run.map[0].map(function (n) { return n.id; });
    const cur = getNodeById(run, run.currentNodeId);
    return cur ? cur.nextIds.slice() : [];
  }

  function completeNode(run, node) {
    if (!run || !node || run.isQuickPractice) return { ok: true };
    node.resolved = true;
    delete node.enemyState;
    run.currentNodeId = node.id;
    run.activeNodeId = null;
    run.lockedNodeId = null;
    run.floor = Math.max(Number(run.floor) || 0, Number(node.floor) || 0);
    if (!Array.isArray(run.visitedIds)) run.visitedIds = [];
    if (!run.visitedIds.includes(node.id)) run.visitedIds.push(node.id);
    const meta = loadMeta();
    if (run.floor > meta.bestFloor) { meta.bestFloor = run.floor; saveMeta(meta); }
    return saveRun(run);
  }

  function hasRelic(run, relicId) { return Boolean(run && Array.isArray(run.relics) && run.relics.includes(relicId)); }

  function addRelic(run, relicId) {
    if (!run.relics.includes(relicId) && global.SpireData.RELICS[relicId]) { run.relics.push(relicId); return true; }
    return false;
  }

  function getUnownedRelics(run) { return Object.keys(global.SpireData.RELICS).filter(function (id) { return !run.relics.includes(id); }); }

  function addPotion(run, potionId) {
    if (run.potions.length >= 4) return false;
    if (global.SpireData.POTIONS[potionId]) { run.potions.push(potionId); return true; }
    return false;
  }

  function addParaphraseToMeta(meta, stem, match, topic) {
    if (!meta || !stem || !match) return false;
    const s = String(stem);
    const m = String(match);
    const exists = meta.paraphraseArchive.some(function (p) {
      return p.stem.toLowerCase() === s.toLowerCase() && p.match.toLowerCase() === m.toLowerCase();
    });
    if (!exists) {
      meta.paraphraseArchive.unshift({ stem: s, match: m, topic: String(topic || '听阅高频'), date: formatLocalDateKey(new Date()) });
      if (meta.paraphraseArchive.length > 80) {
        meta.paraphraseArchive.length = 80;
        notifyStorageError('同义替换本已满 80 条上限，已自动移除最早收录的旧词对（建议先在「错题与报告」复制 Markdown 备份）。');
      }
      return true;
    }
    return false;
  }

  function recordParaphrase(stem, match, topic) {
    if (!stem || !match) return;
    const meta = loadMeta();
    if (addParaphraseToMeta(meta, stem, match, topic)) {
      saveMeta(meta);
    }
  }

  /* ==================== Spaced-Repetition Nemesis System (心魔录) ==================== */
  function getBankByMode(mode) {
    const data = global.SpireData;
    if (mode === 'listening_dictation') return data.DICTATION_BANK || [];
    if (mode === 'listening_distractor') return data.DISTRACTOR_BANK || [];
    if (mode === 'listening_map') return data.MAP_BANK || [];
    if (mode === 'reading_tfng') return data.TFNG_BANK || [];
    if (mode === 'reading_synonym') return data.SYNONYM_BANK || [];
    if (mode === 'reading_heading') return data.HEADING_BANK || [];
    if (mode === 'reading_summary') return data.SUMMARY_BANK || [];
    return [];
  }

  function resolveNemesisItem(nem) {
    if (!nem) return null;
    if (nem.snapshot && typeof nem.snapshot === 'object') {
      if (!isValidItemSnapshot(nem.mode, nem.snapshot)) return null;
      let snapSub = Math.round(clampNum(nem.subIndex, 0, 99, 0));
      if (nem.mode === 'reading_tfng' && Array.isArray(nem.snapshot.claims) && snapSub >= nem.snapshot.claims.length) snapSub = 0;
      if (nem.mode === 'reading_summary' && Array.isArray(nem.snapshot.tasks) && snapSub >= nem.snapshot.tasks.length) snapSub = 0;
      return Object.assign({}, nem.snapshot, {
        isNemesisRevenge: true,
        nemesisKey: nem.key,
        initialSubIndex: snapSub
      });
    }
    const bank = getBankByMode(nem.mode);
    const lookupId = nem.parentId || String(nem.itemId || '').split('#')[0];
    const found = bank.find(function (b) { return b.id === lookupId; });
    if (!found) return null;
    let subIdx = typeof nem.subIndex === 'number' ? nem.subIndex : 0;
    if (nem.mode === 'reading_tfng' && Array.isArray(found.claims) && subIdx >= found.claims.length) subIdx = 0;
    if (nem.mode === 'listening_map' && Array.isArray(found.missions) && subIdx >= found.missions.length) subIdx = 0;
    if (nem.mode === 'reading_summary' && Array.isArray(found.tasks) && subIdx >= found.tasks.length) subIdx = 0;
    return Object.assign({}, found, {
      isNemesisRevenge: true,
      nemesisKey: nem.key,
      initialSubIndex: subIdx
    });
  }

  function recordMistake(entry) {
    const meta = loadMeta();
    const itemId = String(entry.itemId || '');
    const key = entry.mode + ':' + itemId;
    const dueAfterSeq = (meta.reviewSeq || 0) + 1; // Spaced: eligible in next room, never immediately back-to-back

    // Keep compact snapshot for AI-generated items so they can be replayed cleanly
    let snapshot = null;
    if (entry.itemSnapshot && entry.itemSnapshot.isAiGenerated) {
      try { snapshot = JSON.parse(JSON.stringify(entry.itemSnapshot)); } catch (e) { snapshot = null; }
    }

    const existing = meta.nemesisPool.find(function (m) { return m.key === key; });
    if (existing) {
      existing.hitsRemaining = 3;
      existing.lastUserAnswer = entry.userAnswer || '';
      existing.lastMissedAt = formatLocalDateKey(new Date());
      existing.dueAfterSeq = dueAfterSeq;
      if (typeof entry.subIndex === 'number') existing.subIndex = entry.subIndex;
      if (entry.parentId) existing.parentId = entry.parentId;
      if (snapshot) existing.snapshot = snapshot;
    } else {
      meta.nemesisPool.unshift({
        key: key,
        mode: entry.mode,
        itemId: itemId,
        parentId: entry.parentId || itemId.split('#')[0],
        subIndex: typeof entry.subIndex === 'number' ? entry.subIndex : 0,
        label: entry.label || '错题心魔',
        trap: entry.trap || '',
        correctAnswer: entry.correctAnswer || '',
        lastUserAnswer: entry.userAnswer || '',
        paraphrase: entry.paraphrase || null,
        snapshot: snapshot,
        hitsRemaining: 3,
        dueAfterSeq: dueAfterSeq,
        lastMissedAt: formatLocalDateKey(new Date())
      });
      if (meta.nemesisPool.length > 60) meta.nemesisPool.length = 60;
    }
    if (entry.paraphrase && entry.paraphrase.stem && entry.paraphrase.match) {
      addParaphraseToMeta(meta, entry.paraphrase.stem, entry.paraphrase.match, entry.trap || '心魔替换');
    }
    saveMeta(meta);
    if (global.SpireSRS && typeof global.SpireSRS.recordReview === 'function') {
      global.SpireSRS.recordReview(key, {
        kind: 'mistake',
        mode: entry.mode,
        itemId: itemId,
        parentId: entry.parentId || itemId.split('#')[0],
        subIndex: typeof entry.subIndex === 'number' ? entry.subIndex : 0,
        label: entry.label || entry.trap || itemId,
        correct: false,
        errorType: entry.errorType || (entry.mode === 'listening_dictation' ? 'spelling_err' : '')
      });
    }
  }

  function resolveBankItem(mode, itemId, parentId, subIndex) {
    const meta = loadMeta();
    const key = mode + ':' + itemId;
    const nem = (meta.nemesisPool || []).find(function (m) { return m.key === key; });
    if (nem) {
      const fromNem = resolveNemesisItem(nem);
      if (fromNem) return fromNem;
    }
    const bank = getBankByMode(mode);
    const lookupId = parentId || String(itemId || '').split('#')[0];
    const found = bank.find(function (b) { return b.id === lookupId; });
    if (!found) return null;
    const parsedSub = typeof subIndex === 'number' ? subIndex : (String(itemId || '').includes('#') ? Number(String(itemId).split('#')[1]) || 0 : 0);
    return Object.assign({}, found, { initialSubIndex: parsedSub });
  }

  function progressNemesis(mode, itemId, reviewOpts) {
    if (!mode || !itemId) return { wasNemesis: false, sealed: false, remaining: 0 };
    const meta = loadMeta();
    const exactKey = mode + ':' + itemId;
    const parentId = String(itemId).split('#')[0];
    const legacyKey = mode + ':' + parentId;

    let idx = meta.nemesisPool.findIndex(function (m) { return m.key === exactKey; });
    if (idx < 0 && legacyKey !== exactKey) {
      // Backward compatibility for legacy saved keys without #subIndex
      idx = meta.nemesisPool.findIndex(function (m) { return m.key === legacyKey; });
    }
    if (idx < 0) return { wasNemesis: false, sealed: false, remaining: 0 };

    const curHits = Math.round(clampNum(meta.nemesisPool[idx].hitsRemaining, 1, 5, 3));
    const nemSnap = meta.nemesisPool[idx];
    const rOpts = reviewOpts || {};
    const todayStr = (typeof rOpts.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rOpts.date))
      ? rOpts.date
      : formatLocalDateKey(new Date());

    // Single Source of Truth: advance SRS FIRST; if SRS rejects duplicate same-day / early review,
    // do NOT decrement hitsRemaining (prevents sealing a nemesis 3x on the same day without spaced intervals!)
    let srsRes = null;
    if (global.SpireSRS && typeof global.SpireSRS.recordReview === 'function') {
      const targetSec = getTargetSec(nemSnap.mode);
      const tMs = Number(rOpts.timeMs) || 0;
      const isFastClean = Boolean(!rOpts.usedHint && !rOpts.overtime && tMs > 0 && tMs <= targetSec * 700);
      srsRes = global.SpireSRS.recordReview(nemSnap.key, {
        kind: 'mistake',
        mode: nemSnap.mode,
        itemId: nemSnap.itemId,
        parentId: nemSnap.parentId,
        subIndex: nemSnap.subIndex,
        label: nemSnap.label,
        correct: true,
        usedHint: Boolean(rOpts.usedHint),
        overtime: Boolean(rOpts.overtime),
        timeMs: tMs,
        targetSec: targetSec,
        fastClean: isFastClean,
        date: todayStr
      });
      if (srsRes && (srsRes.earlyReviewSkipped || (srsRes.sameDayIdempotent && !srsRes.sameDayRelearnCleared))) {
        return {
          wasNemesis: true,
          sealed: false,
          sameDayBlocked: true,
          remaining: curHits,
          srsNextDays: srsRes.nextIntervalDays || null
        };
      }
    }

    meta.nemesisPool[idx].hitsRemaining = curHits - 1;
    let sealed = false;
    let remaining = Math.max(0, meta.nemesisPool[idx].hitsRemaining);
    if (meta.nemesisPool[idx].hitsRemaining <= 0) {
      meta.nemesisPool.splice(idx, 1);
      meta.sealedCount = (meta.sealedCount || 0) + 1;
      sealed = true;
    } else {
      // Expanding spaced interval: 2 rooms after 1st win, 3 rooms after 2nd win
      const gap = remaining === 2 ? 2 : 3;
      meta.nemesisPool[idx].dueAfterSeq = (meta.reviewSeq || 0) + gap;
      meta.nemesisPool[idx].lastWonAt = todayStr;
    }
    saveMeta(meta);
    return { wasNemesis: true, sealed: sealed, remaining: remaining, srsNextDays: srsRes ? srsRes.nextIntervalDays : null };
  }

  function getDueNemeses(mode, excludeKeys, ignoreSpacing, dateOverride) {
    const meta = loadMeta();
    const seq = meta.reviewSeq || 0;
    const blocked = Array.isArray(excludeKeys) ? excludeKeys : [];
    const todayStr = (typeof dateOverride === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateOverride))
      ? dateOverride
      : formatLocalDateKey(new Date());
    // Ensure legacy nemesisPool items without SRS cards are synced into SpireSRS first (no card-less bypass!)
    if (meta.nemesisPool.length && global.SpireSRS && typeof global.SpireSRS.syncFromLegacyBanks === 'function') {
      global.SpireSRS.syncFromLegacyBanks(todayStr);
    }
    const results = [];
    for (let i = 0; i < meta.nemesisPool.length; i++) {
      const m = meta.nemesisPool[i];
      if (mode && m.mode !== mode) continue;
      if (blocked.includes(m.key)) continue;
      if (!ignoreSpacing && typeof m.dueAfterSeq === 'number' && seq < m.dueAfterSeq) continue;

      // Single Source of Truth: always respect SRS dueDate & sameDayRelearn (even when ignoreSpacing relaxes room-gap!)
      let urgency = 0;
      if (global.SpireSRS && typeof global.SpireSRS.getCard === 'function') {
        const srsCard = global.SpireSRS.getCard(m.key, todayStr);
        if (!srsCard) continue;
        const isDueBySrs = (srsCard.dueDate <= todayStr) || Boolean(srsCard.sameDayRelearn && srsCard.lastReviewDate === todayStr);
        if (!isDueBySrs) continue;
        urgency = (srsCard.sameDayRelearn ? 30 : 0) + (srsCard.trapBoost ? 20 : 0) + Math.min(30, (srsCard.lapses || 0) * 8);
      }

      const resolved = resolveNemesisItem(m);
      if (resolved) results.push({ nem: m, item: resolved, urgency: urgency });
    }
    results.sort(function (a, b) { return (b.urgency || 0) - (a.urgency || 0); });
    return results;
  }

  function recordRecentItem(meta, id) {
    if (!id) return;
    meta.recentItemIds = (meta.recentItemIds || []).filter(function (x) { return x !== id; });
    meta.recentItemIds.unshift(id);
    if (meta.recentItemIds.length > 26) meta.recentItemIds.length = 26;
  }

  function pickFromBank(run, mode, preferNemesis, options) {
    const opts = options || {};
    const excludeNemesisKeys = Array.isArray(opts.excludeNemesisKeys) ? opts.excludeNemesisKeys : [];
    const meta = loadMeta();
    const bank = getBankByMode(mode);

    // 1. Spaced-repetition Nemesis selection (SRS Single Source of Truth):
    //    - In elite (preferNemesis=true): pick highest-urgency SRS-due/relearn nemesis;
    //      fallback relaxes only room-seq gap while STILL strictly respecting SRS dueDate!
    //    - In normal rooms: 30% chance to weave in a DUE nemesis for natural spaced review!
    if (meta.nemesisPool.length) {
      const shouldTryNemesis = preferNemesis || Math.random() < 0.30;
      if (shouldTryNemesis) {
        let due = getDueNemeses(mode, excludeNemesisKeys, false);
        if (!due.length && preferNemesis) {
          due = getDueNemeses(mode, excludeNemesisKeys, true);
        }
        if (due.length) {
          return preferNemesis ? due[0].item : pickRandom(due).item;
        }
      }
    }

    if (!bank.length) return null;

    if (!Array.isArray(run.usedIds)) run.usedIds = [];

    // 2. Cross-run + within-run freshness filter:
    //    Priority: fresh latest (C19-21) -> fresh classic -> any latest -> any unused
    const unusedInRun = bank.filter(function (b) { return !run.usedIds.includes(b.id); });
    const basePool = unusedInRun.length ? unusedInRun : bank;

    const preferLatest = run.preferLatest !== false;
    const recentSet = new Set(meta.recentItemIds || []);
    const freshLatest = preferLatest ? basePool.filter(function (b) { return b.isLatest && !recentSet.has(b.id); }) : [];
    const freshAll = basePool.filter(function (b) { return !recentSet.has(b.id); });
    const anyLatest = preferLatest ? basePool.filter(function (b) { return b.isLatest; }) : [];
    const candidatePool = freshLatest.length ? freshLatest : (freshAll.length ? freshAll : (anyLatest.length ? anyLatest : basePool));

    // 3. Elo-adaptive weighted selection (prefer items near player's current skill Elo + exploration jitter)
    const skill = String(mode).startsWith('listening') ? 'listening' : 'reading';
    const playerElo = Number(meta.elo[skill]) || 1200;
    const weighted = candidatePool.map(function (b) {
      const iElo = getItemElo(meta, mode + ':' + b.id, b.band);
      const diff = Math.abs(iElo - playerElo);
      const w = 1 / (1 + diff / 220);
      return { item: b, weight: w };
    });

    const totalW = weighted.reduce(function (acc, x) { return acc + x.weight; }, 0);
    let r = Math.random() * totalW;
    let chosen = weighted[0].item;
    for (let i = 0; i < weighted.length; i++) {
      r -= weighted[i].weight;
      if (r <= 0) { chosen = weighted[i].item; break; }
    }

    if (chosen) {
      if (!run.usedIds.includes(chosen.id)) run.usedIds.push(chosen.id);
      recordRecentItem(meta, chosen.id);
      saveMeta(meta);
    }
    return chosen ? Object.assign({}, chosen) : null;
  }

  function computeEnemyIntent(enemy, turnIndex) {
    const pattern = enemy.pattern || ['attack', 'shield', 'heavy'];
    const kind = pattern[turnIndex % pattern.length];
    if (kind === 'heavy') return { kind: 'heavy', dmg: Math.round(enemy.atk * 1.45), shield: 0, label: '天劫重击 ' + Math.round(enemy.atk * 1.45) };
    if (kind === 'shield') {
      const blk = Math.round(enemy.atk * 1.1);
      return { kind: 'shield', dmg: Math.round(enemy.atk * 0.72), shield: blk, label: '灵盾 +' + blk + ' / 反击 ' + Math.round(enemy.atk * 0.72) };
    }
    if (kind === 'weaken') return { kind: 'weaken', dmg: enemy.atk, shield: 0, weaken: 2, label: '心神扰乱 + ' + enemy.atk };
    return { kind: 'attack', dmg: enemy.atk, shield: 0, label: '妖气反击 ' + enemy.atk };
  }

  function getTribulationScale(metaOverride) {
    const meta = metaOverride || loadMeta();
    const realm = getRealmInfo(meta.cultivationXp).realm;
    const avgElo = ((Number(meta.elo.listening) || 1200) + (Number(meta.elo.reading) || 1200)) / 2;
    const eloFactor = 1 + Math.max(0, (avgElo - 1250) / 2200);
    return Number(((realm.tribulationScale || 1.0) * eloFactor).toFixed(2));
  }

  function buildEnemyForNode(run, node) {
    const data = global.SpireData;
    const meta = loadMeta();
    const floorScale = 1 + (node.floor - 1) * 0.08;
    const tribScale = getTribulationScale(meta);

    if (node.type === 'boss') {
      const boss = data.BOSSES.find(function (b) { return b.id === node.bossId; }) || data.BOSSES[0];
      const maxHp = Math.round(86 * tribScale);
      const atk = Math.round(13 * Math.sqrt(tribScale));
      const twoPhases = (boss.phases || ['listening_distractor', 'reading_tfng']).slice(0, 2);
      return {
        id: boss.id, name: boss.name, subtitle: boss.subtitle,
        portrait: boss.portrait || '', icon: boss.icon || 'sphinx', isBoss: true, isElite: false,
        maxHp: maxHp, hp: maxHp, shield: 0, atk: atk, tribulationScale: tribScale,
        vulnerable: 0, pattern: ['attack', 'heavy'],
        phases: twoPhases, phaseIndex: 0,
        badge: '终极关 · 听读双试炼', desc: boss.desc
      };
    }

    let combatMode = node.type;
    const isElite = node.type === 'elite';
    if (isElite) {
      const dueAll = getDueNemeses(null, [], false);
      const validEliteModes = ['listening_dictation', 'listening_distractor', 'listening_map', 'reading_tfng', 'reading_synonym', 'reading_heading', 'reading_summary'];
      const dueModes = dueAll.map(function (x) { return x.nem.mode; }).filter(function (m) { return validEliteModes.includes(m); });
      if (dueModes.length) {
        combatMode = pickRandom(dueModes);
      } else {
        const anyResolvable = getDueNemeses(null, [], true).map(function (x) { return x.nem.mode; }).filter(function (m) { return validEliteModes.includes(m); });
        combatMode = anyResolvable.length ? pickRandom(anyResolvable) : pickRandom(validEliteModes);
      }
    }

    const roster = data.ENEMIES[combatMode] || data.ENEMIES.listening_dictation;
    const tpl = pickRandom(roster);
    const baseHp = isElite ? 64 : 46;
    const maxHp = Math.round(baseHp * floorScale * tribScale);
    const atk = Math.round((isElite ? 11 : 9) * (1 + (node.floor - 1) * 0.05) * Math.sqrt(tribScale));

    return {
      id: tpl.id,
      name: isElite ? ('错题心魔 · ' + tpl.name) : tpl.name,
      subtitle: tpl.subtitle, portrait: '', icon: tpl.icon,
      isBoss: false, isElite: isElite, combatMode: combatMode,
      maxHp: maxHp, hp: maxHp, shield: 0, atk: atk,
      tribulationScale: tribScale,
      vulnerable: 0, pattern: ['attack', 'attack', 'heavy'],
      badge: isElite ? ('错题复仇 · ' + ROOM_META[combatMode].short) : ROOM_META[combatMode].label
    };
  }

  function exportNotebookMarkdown() {
    const meta = loadMeta();
    const rInfo = getRealmInfo(meta.cultivationXp);
    const stats = getAnalyticsSummary();
    const lines = [
      '> 当前修为：**' + rInfo.realm.name + '**（累计 ' + rInfo.xp + ' 修为 · 听力 Elo ' + stats.listeningElo + ' / 阅读 Elo ' + stats.readingElo + '）',
      ''
    ];
    if (meta.nemesisPool.length) {
      lines.push('### 心魔录（待斩错题）');
      lines.push('| 试炼 | 陷阱/考点 | 误答 | 正确答案 | 剩余斩杀 |');
      lines.push('| :--- | :--- | :--- | :--- | :---: |');
      meta.nemesisPool.forEach(function (m) {
        const ml = escapeMdCell((ROOM_META[m.mode] && ROOM_META[m.mode].label) || m.mode);
        lines.push('| ' + ml + ' | ' + escapeMdCell(m.trap || m.label) + ' | ' + escapeMdCell(m.lastUserAnswer || '-') + ' | **' + escapeMdCell(m.correctAnswer) + '** | ' + m.hitsRemaining + ' |');
      });
      lines.push('');
    }
    if (meta.paraphraseArchive.length) {
      lines.push('### 同义真经（听阅替换）');
      lines.push('| 题干关键词 | 原文 / 音频替换表达 | 话题 |');
      lines.push('| :--- | :--- | :--- |');
      meta.paraphraseArchive.slice(0, 30).forEach(function (p) {
        lines.push('| ' + escapeMdCell(p.stem) + ' | ' + escapeMdCell(p.match) + ' | ' + escapeMdCell(p.topic) + ' |');
      });
    }
    return lines.join('\n');
  }

  global.SpireEngine = {
    ROOM_META: ROOM_META,
    SUBSKILL_META: SUBSKILL_META,
    TARGET_TIME_SEC: TARGET_TIME_SEC,
    PLAY_MODES: PLAY_MODES,
    CORE_ERROR_CAUSES: CORE_ERROR_CAUSES,
    ERROR_TAGS: ERROR_TAGS,
    loadMeta: loadMeta, saveMeta: saveMeta,
    loadRun: loadRun, saveRun: saveRun,
    formatLocalDateKey: formatLocalDateKey,
    backupCorruptStorage: backupCorruptStorage,
    setStorageErrorHandler: setStorageErrorHandler,
    getPlayMode: getPlayMode,
    setPlayMode: setPlayMode,
    isPacePressureActive: isPacePressureActive,
    calcOvertimeShieldGain: calcOvertimeShieldGain,
    getCoreErrorCauses: getCoreErrorCauses,
    mapToCoreErrorCause: mapToCoreErrorCause,
    getErrorTagsForMode: getErrorTagsForMode,
    getErrorTagById: getErrorTagById,
    addPendingErrorTag: addPendingErrorTag,
    removePendingErrorTag: removePendingErrorTag,
    getPendingErrorTags: getPendingErrorTags,
    isItemMastered: isItemMastered,
    tagAttemptError: tagAttemptError,
    rawScoreToIeltsBand: rawScoreToIeltsBand,
    recordMockCalibration: recordMockCalibration,
    recordTimedReadingSession: recordTimedReadingSession,
    computeAdaptiveMix: computeAdaptiveMix,
    resolveBankItem: resolveBankItem,
    getRealmInfo: getRealmInfo,
    gainCultivation: gainCultivation,
    getTribulationScale: getTribulationScale,
    createNewRun: createNewRun,
    createQuickPracticeRun: createQuickPracticeRun,
    makeCardInstance: makeCardInstance,
    getCardDef: getCardDef,
    draftRewardCards: draftRewardCards,
    getNodeById: getNodeById,
    getSelectableNodeIds: getSelectableNodeIds,
    completeNode: completeNode,
    isValidItemSnapshot: isValidItemSnapshot,
    hasRelic: hasRelic, addRelic: addRelic, getUnownedRelics: getUnownedRelics,
    addPotion: addPotion,
    pickFromBank: pickFromBank,
    getDueNemeses: getDueNemeses,
    advanceReviewSeq: advanceReviewSeq,
    computeEnemyIntent: computeEnemyIntent,
    buildEnemyForNode: buildEnemyForNode,
    recordParaphrase: recordParaphrase,
    recordMistake: recordMistake,
    progressNemesis: progressNemesis,
    recordAttempt: recordAttempt,
    getAnalyticsSummary: getAnalyticsSummary,
    exportWeaknessReportMarkdown: exportWeaknessReportMarkdown,
    exportAttemptLogJson: exportAttemptLogJson,
    exportAttemptLogCsv: exportAttemptLogCsv,
    bandToElo: bandToElo,
    eloToBand: eloToBand,
    getTargetSec: getTargetSec,
    estimateBand: estimateBand,
    checkDictationAnswer: checkDictationAnswer,
    buildSpellingDiff: buildSpellingDiff,
    hasDoubleLetter: hasDoubleLetter,
    buildDoubleLetterMask: buildDoubleLetterMask,
    exportNotebookMarkdown: exportNotebookMarkdown,
    shuffle: shuffle, pickRandom: pickRandom, escapeHtml: escapeHtml
  };
})(window);
