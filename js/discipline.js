(function (global) {
  'use strict';

  const STORAGE_KEY = 'synonym_spire_discipline_v1';
  const SCHEMA_VERSION = 1;
  const POMO_FOCUS_SEC = 25 * 60; // 1500s
  const POMO_REST_SEC = 5 * 60;   // 300s

  const WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const WEEKDAY_LABELS = {
    mon: '周一', tue: '周二', wed: '周三', thu: '周四', fri: '周五', sat: '周六', sun: '周日'
  };
  const WEEKDAY_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

  const LISTENING_FOCUS_OPTS = [
    { id: 'mixed', label: '全项精听（填空+干扰+地图）' },
    { id: 'listening_dictation', label: '专项：听力填空拼写' },
    { id: 'listening_distractor', label: '专项：转折干扰选择' },
    { id: 'listening_map', label: '专项：地图方位定位' }
  ];

  const READING_FOCUS_OPTS = [
    { id: 'mixed', label: '全项限时（T/F/NG+同义+主旨+摘要）' },
    { id: 'reading_tfng', label: '专项：判断 T/F/NG' },
    { id: 'reading_synonym', label: '专项：高频同义替换' },
    { id: 'reading_heading', label: '专项：段落主旨匹配' },
    { id: 'reading_summary', label: '专项：摘要填空与段落定位' }
  ];

  const OUTPUT_FOCUS_OPTS = [
    { id: 'writing', label: '写作 Task 2 限时练笔' },
    { id: 'speaking', label: '口语 Part 2/3 计时口述' },
    { id: 'both', label: '写作提纲 + 口语双练' }
  ];

  const INTERRUPT_REASONS = [
    { id: 'too_hard', label: '题目太难卡住了' },
    { id: 'too_tired', label: '精力耗尽太累了' },
    { id: 'phone', label: '忍不住想玩手机' },
    { id: 'other', label: '突发事务 / 其他' }
  ];

  /* Curated Band 6.5 Writing & Speaking prompts (Phase 1 guided workshop; Phase 3 plugs full Writing evaluator here) */
  const WRITING_PROMPTS = [
    {
      id: 'w_edu_01',
      topic: '教育与自律',
      title: 'IELTS Writing Task 2 · 大学课程选择',
      prompt: 'Some people believe that university students should be required to attend all classes, while others think that going to classes should be optional. Discuss both views and give your own opinion.',
      minWords: 250,
      targetBandTip: '目标 6.5 关键：清晰分段（引言+双方主体段+明确立场），每段一个核心论点配具体例子，避免中式长句堆砌。',
      checklist: [
        '明确回应题目两方观点，并给出自己清晰立场（Task Response）',
        '主体段有 Topic Sentence + 因果展开 + 具体例子（Coherence）',
        '至少使用 3 组自然同义替换（如 mandatory/compulsory, attendance/participation）',
        '写完留 3 分钟自查单复数、主谓一致与拼写（冲 6.0+ 最快提分点）'
      ]
    },
    {
      id: 'w_tech_02',
      topic: '科技与专注',
      title: 'IELTS Writing Task 2 · 智能手机与人际关系',
      prompt: 'Nowadays, many people rely heavily on smartphones for both work and daily communication. Do the advantages of this trend outweigh the disadvantages?',
      minWords: 250,
      targetBandTip: '目标 6.5 关键：利弊比较题要在开头就表态“利大于弊”或“弊大于利”，并在主体段形成让步反驳。',
      checklist: [
        '开头明确给出 outweigh 结论，全文立场前后一致',
        '至少写出 1 处让步转折（Although / Admittedly ... nevertheless ...）',
        '避免空泛套话，落到具体场景（远程协作效率 vs 碎片化分心）',
        '检查动词时态、冠词 a/the 与介词搭配'
      ]
    },
    {
      id: 'w_env_03',
      topic: '环境与公共政策',
      title: 'IELTS Writing Task 2 · 个人与政府环保责任',
      prompt: 'Some people think that environmental problems are too big for individuals to solve, while others believe individuals can make a real difference. Discuss both views and give your opinion.',
      minWords: 250,
      targetBandTip: '目标 6.5 关键：区分“政策立法/能源转型（政府）”与“消费选择/绿色出行（个人）”的互补关系，论证更扎实。',
      checklist: [
        '双边讨论均衡，不偏废任何一方',
        '段间衔接自然（On the one hand / However / In my view）',
        '准确使用话题核心词（emissions, sustainable, incentives, collective action）',
        '总字数达到 250 词以上，无明显拼写与主谓错误'
      ]
    },
    {
      id: 'w_work_04',
      topic: '职场与远程办公',
      title: 'IELTS Writing Task 2 · 居家办公趋势',
      prompt: 'More and more people are working from home rather than in a traditional office. Is this a positive or negative development?',
      minWords: 250,
      targetBandTip: '目标 6.5 关键：可以采取“总体积极但需边界管理”的细微立场，用通勤时间节省 vs 孤立感/拖延做对比。',
      checklist: [
        '立场清晰，每段首句直接点明分论点',
        '使用因果链解释清楚“为什么”（commute → fatigue → productivity）',
        '句式包含简单句 + 定语/状语从句混合，避免全篇单一主谓宾',
        '完成最后 3 分钟语法拼写通读复查'
      ]
    }
  ];

  const SPEAKING_PROMPTS = [
    {
      id: 's_habit_01',
      topic: '习惯与专注',
      title: 'IELTS Speaking Part 2 + Part 3 · 帮助自己静心的方法',
      prompt: 'Part 2: Describe a daily routine or habit that helps you concentrate on study or work. You should say: what the habit is / when you started it / how it helps you / and explain how you feel when you stick to it.\nPart 3 追问：1) Why do many young people find it harder to focus today? 2) Should schools teach time-management skills?',
      targetSec: 120,
      targetBandTip: '你目前口语 6.0 已有基础：稳住 6.0 冲 6.5 只需拉长 Part 2 到完整 2 分钟、减少重复用词，Part 3 先给观点再举生活例子。',
      checklist: [
        '1 分钟准备列 4 个关键词提纲，不写整句逐字背诵',
        'Part 2 开口连续说到 90–120 秒，覆盖卡片全部 4 个小点',
        'Part 3 回答采用“直接观点 → 原因 → 1 个具体例子”三步展开',
        '刻意用 2 个自然连接表达（To be honest / On top of that / That being said）'
      ]
    },
    {
      id: 's_skill_02',
      topic: '学习与技能',
      title: 'IELTS Speaking Part 2 + Part 3 · 一次克服困难的经历',
      prompt: 'Part 2: Describe a difficult skill or subject you tried to improve. You should say: what it was / why it was challenging / what methods you used / and explain what you learned from the process.\nPart 3 追问：1) Do people learn better under pressure or in a relaxed environment? 2) What role does feedback play in self-study?',
      targetSec: 120,
      targetBandTip: '注意讲过去经历时统一用一般过去时（started / struggled / noticed），避免时态来回跳。',
      checklist: [
        '过去经历全程保持一般过去时准确',
        '给出至少 1 个真实细节（具体时间、感受或转折点）',
        'Part 3 避免只说 1 句话，至少拓展 3–4 句',
        '放慢 10% 语速换取更稳的流利度与更少卡顿（um/uh）'
      ]
    },
    {
      id: 's_place_03',
      topic: '环境与学习空间',
      title: 'IELTS Speaking Part 2 + Part 3 · 安静的去处',
      prompt: 'Part 2: Describe a quiet place where you like to study or relax. You should say: where it is / how often you go there / what you do there / and explain why you enjoy spending time there.\nPart 3 追问：1) Why is it becoming harder to find quiet spaces in modern cities? 2) Do older and younger people prefer different study environments?',
      targetSec: 120,
      targetBandTip: '用感官细节（光线、声音、氛围）自然拉长描述，比干瘪形容词更容易拿到词汇 6.5。',
      checklist: [
        '描述包含位置、视觉/听觉氛围与个人感受',
        '自然使用 2 组替换词（peaceful / distraction-free / unwind / recharge）',
        'Part 3 对比题用 Whereas / Compared with 清楚分两面说',
        '全程清晰出声朗读或录音自听 1 遍'
      ]
    }
  ];

  let storageErrorHandler = null;
  let lastStorageWarnAt = 0;

  function setStorageErrorHandler(fn) {
    storageErrorHandler = typeof fn === 'function' ? fn : null;
  }

  function notifyStorageError(msg) {
    const now = Date.now();
    if (storageErrorHandler && (now - lastStorageWarnAt > 6000)) {
      lastStorageWarnAt = now;
      try { storageErrorHandler(msg); } catch (e) {}
    }
  }

  function clampInt(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.round(n)));
  }

  function formatDateKey(dateObj) {
    const d = dateObj instanceof Date ? dateObj : new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function parseDateKey(str) {
    if (typeof str !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
    const parts = str.split('-').map(Number);
    const dt = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0, 0);
    if (isNaN(dt.getTime())) return null;
    return dt;
  }

  function diffDays(olderKey, newerKey) {
    const a = parseDateKey(olderKey);
    const b = parseDateKey(newerKey);
    if (!a || !b) return 999;
    return Math.round((b.getTime() - a.getTime()) / 86400000);
  }

  function getWeekdayKey(dateStr) {
    const dt = parseDateKey(dateStr) || new Date();
    return WEEKDAY_KEYS[dt.getDay()];
  }

  // ISO week key (YYYY-Www), Monday starts the week
  function getIsoWeekKey(dateStr) {
    const dt = parseDateKey(dateStr) || new Date();
    const tmp = new Date(Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate()));
    const dayNum = tmp.getUTCDay() || 7;
    tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((tmp - yearStart) / 86400000) + 1) / 7);
    return tmp.getUTCFullYear() + '-W' + String(weekNo).padStart(2, '0');
  }

  function defaultDayTemplate(dayKey) {
    const isSpeakingDay = (dayKey === 'tue' || dayKey === 'thu' || dayKey === 'sun');
    const isMockDay = dayKey === 'sat';
    return {
      isMockDay: isMockDay,
      review: { enabled: true, minutes: 20, count: 8, note: 'SM-2 到期错题与易错词高频优先复习' },
      listening: { enabled: true, minutes: 40, count: 10, focus: 'mixed', note: '精听 1 个 Section，重点抓转折与拼写' },
      reading: { enabled: true, minutes: 35, count: 8, focus: 'mixed', note: '限时 1 篇（20 分钟/篇节奏），优先练最弱题型' },
      output: {
        enabled: true,
        minutes: 25,
        kind: isSpeakingDay ? 'speaking' : 'writing',
        note: isSpeakingDay ? 'Part 2 连续说满 2 分钟 + Part 3 拓展' : 'Task 2 审题列提纲 + 限时写作 250 词'
      }
    };
  }

  function defaultWeeklySchedule() {
    const sched = {};
    WEEKDAY_ORDER.forEach(function (k) { sched[k] = defaultDayTemplate(k); });
    return sched;
  }

  function sanitizeDayConfig(raw, dayKey) {
    const def = defaultDayTemplate(dayKey);
    const src = (raw && typeof raw === 'object') ? raw : {};
    const rSrc = (src.review && typeof src.review === 'object') ? src.review : {};
    const lSrc = (src.listening && typeof src.listening === 'object') ? src.listening : {};
    const rdSrc = (src.reading && typeof src.reading === 'object') ? src.reading : {};
    const oSrc = (src.output && typeof src.output === 'object') ? src.output : {};

    const validL = LISTENING_FOCUS_OPTS.map(function (x) { return x.id; });
    const validR = READING_FOCUS_OPTS.map(function (x) { return x.id; });
    const validO = OUTPUT_FOCUS_OPTS.map(function (x) { return x.id; });

    const out = {
      isMockDay: typeof src.isMockDay === 'boolean' ? src.isMockDay : def.isMockDay,
      review: {
        enabled: rSrc.enabled !== false,
        minutes: clampInt(rSrc.minutes, 5, 60, def.review.minutes),
        count: clampInt(rSrc.count, 2, 20, def.review.count),
        note: String(rSrc.note != null ? rSrc.note : def.review.note).trim().slice(0, 60)
      },
      listening: {
        enabled: lSrc.enabled !== false,
        minutes: clampInt(lSrc.minutes, 10, 90, def.listening.minutes),
        count: clampInt(lSrc.count, 3, 20, def.listening.count),
        focus: validL.includes(lSrc.focus) ? lSrc.focus : def.listening.focus,
        note: String(lSrc.note != null ? lSrc.note : def.listening.note).trim().slice(0, 60)
      },
      reading: {
        enabled: rdSrc.enabled !== false,
        minutes: clampInt(rdSrc.minutes, 10, 90, def.reading.minutes),
        count: clampInt(rdSrc.count, 3, 20, def.reading.count),
        focus: validR.includes(rdSrc.focus) ? rdSrc.focus : def.reading.focus,
        note: String(rdSrc.note != null ? rdSrc.note : def.reading.note).trim().slice(0, 60)
      },
      output: {
        enabled: oSrc.enabled !== false,
        minutes: clampInt(oSrc.minutes, 10, 60, def.output.minutes),
        kind: validO.includes(oSrc.kind) ? oSrc.kind : def.output.kind,
        note: String(oSrc.note != null ? oSrc.note : def.output.note).trim().slice(0, 60)
      }
    };
    // Guarantee at least 1 enabled segment per day
    if (!out.review.enabled && !out.listening.enabled && !out.reading.enabled && !out.output.enabled) {
      out.listening.enabled = true;
    }
    return out;
  }

  function defaultState() {
    return {
      version: SCHEMA_VERSION,
      profile: {
        currentBand: { overall: 5.5, listening: 5.0, reading: 5.5, writing: 5.0, speaking: 6.0 },
        targetBand: { overall: 6.5, minSub: 6.0 },
        examDate: ''
      },
      weeklySchedule: defaultWeeklySchedule(),
      streak: {
        currentDays: 0,
        bestDays: 0,
        lastCheckinDate: '',
        shieldUsedWeek: '',
        shieldNoticeDate: '',
        shieldNoticeText: '',
        history: {} // { 'YYYY-MM-DD': { mode, completedSegments, totalSegments, focusSec, answered, correct, xpEarned, checkedIn, shieldProtected } }
      },
      todayPlan: null,
      interruptions: [], // [{ date, ts, segmentId, segmentLabel, reason, note, elapsedSec }]
      dailyEarnedItems: {}, // { 'YYYY-MM-DD': { [itemKey]: 1 } }
      dailyReports: {} // { 'YYYY-MM-DD': reportObj }
    };
  }

  function sanitizeSegment(seg) {
    if (!seg || typeof seg !== 'object') return null;
    const validIds = ['review', 'listening', 'reading', 'output', 'min10', 'mock'];
    if (!validIds.includes(seg.id)) return null;
    const targetCount = clampInt(seg.targetCount, 1, 30, 4);
    const doneCount = clampInt(seg.doneCount, 0, targetCount, 0);
    return {
      id: seg.id,
      label: String(seg.label || seg.id).slice(0, 40),
      subtitle: String(seg.subtitle || '').slice(0, 80),
      targetMinutes: clampInt(seg.targetMinutes, 5, 90, 20),
      targetCount: targetCount,
      doneCount: doneCount,
      completed: Boolean(seg.completed) || doneCount >= targetCount,
      focus: String(seg.focus || 'mixed').slice(0, 32),
      outputKind: ['writing', 'speaking', 'both'].includes(seg.outputKind) ? seg.outputKind : 'writing',
      promptId: String(seg.promptId || '').slice(0, 40),
      draftText: String(seg.draftText || '').slice(0, 8000),
      checkedRubric: Array.isArray(seg.checkedRubric) ? seg.checkedRubric.filter(function (x) { return Number.isInteger(x) && x >= 0 && x < 8; }) : [],
      elapsedSec: clampInt(seg.elapsedSec, 0, 14400, 0),
      note: String(seg.note || '').slice(0, 80)
    };
  }

  function sanitizeTodayPlan(raw) {
    if (!raw || typeof raw !== 'object' || typeof raw.date !== 'string' || !parseDateKey(raw.date)) return null;
    const segs = Array.isArray(raw.segments) ? raw.segments.map(sanitizeSegment).filter(Boolean) : [];
    if (!segs.length) return null;
    const mode = raw.mode === 'min10' ? 'min10' : 'full';
    const activeIdx = clampInt(raw.activeSegmentIndex, 0, segs.length - 1, 0);
    return {
      date: raw.date,
      weekday: WEEKDAY_KEYS.includes(raw.weekday) ? raw.weekday : getWeekdayKey(raw.date),
      mode: mode,
      upgradedFromMin10: Boolean(raw.upgradedFromMin10),
      segments: segs,
      activeSegmentIndex: activeIdx,
      started: Boolean(raw.started),
      completed: Boolean(raw.completed) || segs.every(function (s) { return s.completed; }),
      bonusClaimedRatio: Math.max(0, Math.min(1, Number(raw.bonusClaimedRatio) || 0)),
      totalFocusSec: clampInt(raw.totalFocusSec, 0, 86400, 0),
      answeredCount: clampInt(raw.answeredCount, 0, 2000, 0),
      correctCount: clampInt(raw.correctCount, 0, 2000, 0),
      xpEarnedToday: clampInt(raw.xpEarnedToday, 0, 50000, 0),
      pomoFocusSec: clampInt(raw.pomoFocusSec, 0, POMO_FOCUS_SEC, 0),
      pomoCyclesDone: clampInt(raw.pomoCyclesDone, 0, 30, 0),
      pomoState: raw.pomoState === 'rest' ? 'rest' : 'focus',
      restEndAt: clampInt(raw.restEndAt, 0, Number.MAX_SAFE_INTEGER, 0),
      updatedAt: String(raw.updatedAt || '')
    };
  }

  function sanitizeState(parsed) {
    const base = defaultState();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return base;

    if (parsed.profile && typeof parsed.profile === 'object') {
      const cb = parsed.profile.currentBand || {};
      const tb = parsed.profile.targetBand || {};
      base.profile.currentBand = {
        overall: Number(cb.overall) || 5.5,
        listening: Number(cb.listening) || 5.0,
        reading: Number(cb.reading) || 5.5,
        writing: Number(cb.writing) || 5.0,
        speaking: Number(cb.speaking) || 6.0
      };
      base.profile.targetBand = {
        overall: Number(tb.overall) || 6.5,
        minSub: Number(tb.minSub) || 6.0
      };
      base.profile.examDate = (typeof parsed.profile.examDate === 'string' && parseDateKey(parsed.profile.examDate))
        ? parsed.profile.examDate : '';
    }

    if (parsed.weeklySchedule && typeof parsed.weeklySchedule === 'object') {
      WEEKDAY_ORDER.forEach(function (k) {
        base.weeklySchedule[k] = sanitizeDayConfig(parsed.weeklySchedule[k], k);
      });
    }

    if (parsed.streak && typeof parsed.streak === 'object') {
      base.streak.currentDays = clampInt(parsed.streak.currentDays, 0, 9999, 0);
      base.streak.bestDays = Math.max(base.streak.currentDays, clampInt(parsed.streak.bestDays, 0, 9999, 0));
      base.streak.lastCheckinDate = parseDateKey(parsed.streak.lastCheckinDate) ? parsed.streak.lastCheckinDate : '';
      base.streak.shieldUsedWeek = typeof parsed.streak.shieldUsedWeek === 'string' ? parsed.streak.shieldUsedWeek.slice(0, 12) : '';
      base.streak.shieldNoticeDate = parseDateKey(parsed.streak.shieldNoticeDate) ? parsed.streak.shieldNoticeDate : '';
      base.streak.shieldNoticeText = typeof parsed.streak.shieldNoticeText === 'string' ? parsed.streak.shieldNoticeText.slice(0, 160) : '';
      if (parsed.streak.history && typeof parsed.streak.history === 'object' && !Array.isArray(parsed.streak.history)) {
        const cleanHist = {};
        Object.keys(parsed.streak.history).sort().slice(-60).forEach(function (dk) {
          if (!parseDateKey(dk)) return;
          const rec = parsed.streak.history[dk];
          if (!rec || typeof rec !== 'object') return;
          cleanHist[dk] = {
            mode: rec.mode === 'min10' ? 'min10' : 'full',
            completedSegments: clampInt(rec.completedSegments, 0, 10, 0),
            totalSegments: clampInt(rec.totalSegments, 1, 10, 4),
            focusSec: clampInt(rec.focusSec, 0, 86400, 0),
            answered: clampInt(rec.answered, 0, 2000, 0),
            correct: clampInt(rec.correct, 0, 2000, 0),
            xpEarned: clampInt(rec.xpEarned, 0, 50000, 0),
            checkedIn: Boolean(rec.checkedIn),
            shieldProtected: Boolean(rec.shieldProtected)
          };
        });
        base.streak.history = cleanHist;
      }
    }

    base.todayPlan = sanitizeTodayPlan(parsed.todayPlan);

    if (Array.isArray(parsed.interruptions)) {
      const validReasons = INTERRUPT_REASONS.map(function (r) { return r.id; });
      base.interruptions = parsed.interruptions.filter(function (x) {
        return x && typeof x === 'object' && parseDateKey(x.date) && validReasons.includes(x.reason);
      }).slice(0, 120).map(function (x) {
        return {
          date: x.date,
          ts: String(x.ts || ''),
          segmentId: String(x.segmentId || '').slice(0, 32),
          segmentLabel: String(x.segmentLabel || '').slice(0, 40),
          reason: x.reason,
          note: String(x.note || '').slice(0, 120),
          elapsedSec: clampInt(x.elapsedSec, 0, 86400, 0)
        };
      });
    }

    if (parsed.dailyEarnedItems && typeof parsed.dailyEarnedItems === 'object' && !Array.isArray(parsed.dailyEarnedItems)) {
      Object.keys(parsed.dailyEarnedItems).filter(parseDateKey).sort().slice(-7).forEach(function (dk) {
        const map = parsed.dailyEarnedItems[dk];
        if (!map || typeof map !== 'object') return;
        const cleanMap = {};
        Object.keys(map).slice(0, 400).forEach(function (ik) {
          if (typeof ik === 'string' && ik) cleanMap[ik] = 1;
        });
        base.dailyEarnedItems[dk] = cleanMap;
      });
    }

    if (parsed.dailyReports && typeof parsed.dailyReports === 'object' && !Array.isArray(parsed.dailyReports)) {
      const keys = Object.keys(parsed.dailyReports).filter(parseDateKey).sort().slice(-30);
      keys.forEach(function (dk) {
        const rep = parsed.dailyReports[dk];
        if (rep && typeof rep === 'object') base.dailyReports[dk] = rep;
      });
    }

    return base;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      return sanitizeState(JSON.parse(raw));
    } catch (e) {
      return defaultState();
    }
  }

  function saveState(st) {
    try {
      st.version = SCHEMA_VERSION;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(st));
      return { ok: true };
    } catch (e) {
      // Compact older reports/interruptions on quota pressure and retry once
      try {
        const compact = Object.assign({}, st);
        if (Array.isArray(compact.interruptions) && compact.interruptions.length > 40) {
          compact.interruptions = compact.interruptions.slice(0, 40);
        }
        if (compact.dailyReports && typeof compact.dailyReports === 'object') {
          const keepKeys = Object.keys(compact.dailyReports).sort().slice(-7);
          const trimmed = {};
          keepKeys.forEach(function (k) { trimmed[k] = compact.dailyReports[k]; });
          compact.dailyReports = trimmed;
        }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
        notifyStorageError('自律记录存储空间接近上限，已自动精简较早的战报归档。');
        return { ok: true, compacted: true };
      } catch (e2) {
        notifyStorageError('自律与打卡数据写入失败（浏览器存储不可用或已满），请检查存储空间。');
        return { ok: false, error: (e2 && e2.message) || 'discipline_save_failed' };
      }
    }
  }

  /* ==================== Streak & Weekly Shield Evaluation ==================== */
  function evaluateStreak(todayOverride) {
    const todayStr = parseDateKey(todayOverride) ? todayOverride : formatDateKey(new Date());
    const st = loadState();
    const sk = st.streak;
    const thisWeek = getIsoWeekKey(todayStr);
    let mutated = false;

    if (sk.lastCheckinDate && sk.lastCheckinDate !== todayStr) {
      const gap = diffDays(sk.lastCheckinDate, todayStr);
      if (gap === 2) {
        // Missed exactly 1 day (yesterday) -> auto-apply weekly Shield if unused this week!
        const shieldAvailable = sk.shieldUsedWeek !== thisWeek;
        const yesterdayDt = parseDateKey(todayStr);
        yesterdayDt.setDate(yesterdayDt.getDate() - 1);
        const yesterdayKey = formatDateKey(yesterdayDt);

        if (shieldAvailable && sk.currentDays > 0) {
          sk.shieldUsedWeek = thisWeek;
          sk.lastCheckinDate = yesterdayKey;
          sk.history[yesterdayKey] = Object.assign({
            mode: 'full', completedSegments: 0, totalSegments: 4,
            focusSec: 0, answered: 0, correct: 0, xpEarned: 0,
            checkedIn: false, shieldProtected: true
          }, sk.history[yesterdayKey] || {}, { shieldProtected: true });
          sk.shieldNoticeDate = todayStr;
          sk.shieldNoticeText = '昨日「护签符」已自动生效，为你保住了连续 ' + sk.currentDays + ' 天打卡！今天哪怕只练 10 分钟就能稳住节奏。';
          mutated = true;
        } else if (sk.currentDays > 0) {
          const prevDays = sk.currentDays;
          sk.currentDays = 0;
          sk.shieldNoticeDate = todayStr;
          sk.shieldNoticeText = '上一轮坚持了 ' + prevDays + ' 天已经很棒！偶尔断签完全正常，不用自责，今天花 10 分钟重新点亮第 1 天。';
          mutated = true;
        }
      } else if (gap > 2 && sk.currentDays > 0) {
        const prevDays = sk.currentDays;
        sk.currentDays = 0;
        sk.shieldNoticeDate = todayStr;
        sk.shieldNoticeText = '欢迎回来！之前累计的 ' + prevDays + ' 天和所有修为都在，今天先从 10 分钟轻量模式无痛重启。';
        mutated = true;
      }
    }

    if (mutated) saveState(st);
    return getStreakSummary(todayStr, st);
  }

  function getStreakSummary(todayOverride, stateOverride) {
    const todayStr = parseDateKey(todayOverride) ? todayOverride : formatDateKey(new Date());
    const st = stateOverride || loadState();
    const sk = st.streak;
    const thisWeek = getIsoWeekKey(todayStr);

    // Count checked-in days in current Monday..Sunday week
    const todayDt = parseDateKey(todayStr);
    const dayOfWeek = todayDt.getDay() || 7; // Mon=1..Sun=7
    let weekDone = 0;
    let weekDaysElapsed = dayOfWeek;
    const weekSlots = [];
    for (let i = 1; i <= 7; i++) {
      const d = new Date(todayDt.getTime());
      d.setDate(todayDt.getDate() - (dayOfWeek - i));
      const dk = formatDateKey(d);
      const rec = sk.history[dk];
      const status = (rec && rec.checkedIn) ? 'done' : ((rec && rec.shieldProtected) ? 'shield' : (i < dayOfWeek ? 'miss' : (i === dayOfWeek ? 'today' : 'future')));
      if (rec && rec.checkedIn) weekDone++;
      weekSlots.push({ date: dk, label: WEEKDAY_LABELS[WEEKDAY_ORDER[i - 1]], status: status });
    }

    return {
      todayStr: todayStr,
      currentDays: sk.currentDays,
      bestDays: sk.bestDays,
      checkedInToday: Boolean(sk.history[todayStr] && sk.history[todayStr].checkedIn),
      shieldAvailable: sk.shieldUsedWeek !== thisWeek,
      shieldUsedThisWeek: sk.shieldUsedWeek === thisWeek,
      noticeText: sk.shieldNoticeDate === todayStr ? sk.shieldNoticeText : '',
      weekDone: weekDone,
      weekDaysElapsed: weekDaysElapsed,
      weekRatePct: Math.round((weekDone / 7) * 100),
      weekSlots: weekSlots
    };
  }

  /* ==================== Custom Weekly 4-Skill Schedule ==================== */
  function getWeeklySchedule() {
    return loadState().weeklySchedule;
  }

  function getDaySchedule(dateOverride) {
    const todayStr = parseDateKey(dateOverride) ? dateOverride : formatDateKey(new Date());
    const wd = getWeekdayKey(todayStr);
    const st = loadState();
    return Object.assign({ weekday: wd, weekdayLabel: WEEKDAY_LABELS[wd] }, st.weeklySchedule[wd] || defaultDayTemplate(wd));
  }

  function saveWeeklySchedule(nextSchedule, todayOverride) {
    const todayStr = parseDateKey(todayOverride) ? todayOverride : formatDateKey(new Date());
    const st = loadState();
    const cleaned = {};
    WEEKDAY_ORDER.forEach(function (k) {
      cleaned[k] = sanitizeDayConfig(nextSchedule && nextSchedule[k], k);
    });
    st.weeklySchedule = cleaned;

    // If today's full plan hasn't started or has 0 progress, rebuild it immediately from the new schedule
    if (st.todayPlan && st.todayPlan.date === todayStr && st.todayPlan.mode === 'full' && !st.todayPlan.started && st.todayPlan.answeredCount === 0) {
      st.todayPlan = buildPlanForDate(todayStr, 'full', st);
    } else if (st.todayPlan && st.todayPlan.date === todayStr && st.todayPlan.mode === 'full' && !st.todayPlan.completed) {
      // Update only not-yet-completed future segments cleanly without resetting completed segments
      const fresh = buildPlanForDate(todayStr, 'full', st);
      const byId = {};
      fresh.segments.forEach(function (s) { byId[s.id] = s; });
      st.todayPlan.segments.forEach(function (seg) {
        if (!seg.completed && seg.doneCount === 0 && byId[seg.id]) {
          seg.label = byId[seg.id].label;
          seg.subtitle = byId[seg.id].subtitle;
          seg.targetMinutes = byId[seg.id].targetMinutes;
          seg.targetCount = byId[seg.id].targetCount;
          seg.focus = byId[seg.id].focus;
          seg.outputKind = byId[seg.id].outputKind;
          seg.promptId = byId[seg.id].promptId;
          seg.note = byId[seg.id].note;
        }
      });
    }
    const res = saveState(st);
    return Object.assign({ schedule: st.weeklySchedule }, res);
  }

  function resetWeeklyScheduleToDefault(todayOverride) {
    return saveWeeklySchedule(defaultWeeklySchedule(), todayOverride);
  }

  /* ==================== Daily Mission Flow Builder & Checkpoint ==================== */
  function pickPromptForDate(list, dateStr) {
    const dt = parseDateKey(dateStr) || new Date();
    const daySeed = Math.floor(dt.getTime() / 86400000);
    return list[Math.abs(daySeed) % list.length];
  }

  function getOutputPrompt(kind, promptId, dateStr) {
    const pool = kind === 'speaking' ? SPEAKING_PROMPTS : WRITING_PROMPTS;
    if (promptId) {
      const found = pool.find(function (p) { return p.id === promptId; });
      if (found) return found;
    }
    return pickPromptForDate(pool, dateStr || formatDateKey(new Date()));
  }

  function getDueReviewCounts(dateOverride) {
    if (global.SpireSRS && typeof global.SpireSRS.getSummary === 'function') {
      const s = global.SpireSRS.getSummary(dateOverride);
      return { nemesisDue: s.dueMistakes, vocabWrong: s.dueVocab, trapDue: s.trapDue, total: s.dueTotal };
    }
    let nemesisDue = 0;
    let vocabWrong = 0;
    try {
      if (global.SpireEngine && global.SpireEngine.getDueNemeses) {
        nemesisDue = global.SpireEngine.getDueNemeses(null, [], true).length;
      }
    } catch (e) {}
    try {
      const raw = localStorage.getItem('synonym_spire_vocab_v1');
      if (raw) {
        const vp = JSON.parse(raw);
        if (vp && vp.wrongMap && typeof vp.wrongMap === 'object') {
          vocabWrong = Object.keys(vp.wrongMap).filter(function (k) {
            return vp.wrongMap[k] && vp.wrongMap[k].needReview;
          }).length;
        }
      }
    } catch (e) {}
    return { nemesisDue: nemesisDue, vocabWrong: vocabWrong, trapDue: 0, total: nemesisDue + vocabWrong };
  }

  function buildPlanForDate(dateStr, mode, stateOverride) {
    const st = stateOverride || loadState();
    const wd = getWeekdayKey(dateStr);
    const dayCfg = sanitizeDayConfig(st.weeklySchedule[wd], wd);
    const cleanMode = mode === 'min10' ? 'min10' : 'full';

    if (cleanMode === 'min10') {
      const due = getDueReviewCounts();
      return {
        date: dateStr,
        weekday: wd,
        mode: 'min10',
        upgradedFromMin10: false,
        segments: [{
          id: 'min10',
          label: '10 分钟无痛起步',
          subtitle: due.total > 0 ? ('优先复盘到期错题/错词 + 听读热身（共 4 题，完成即不断签）') : '听力填空 + 阅读 T/F/NG 轻量启动（共 4 题，完成即不断签）',
          targetMinutes: 10,
          targetCount: 4,
          doneCount: 0,
          completed: false,
          focus: 'mixed',
          outputKind: 'writing',
          promptId: '',
          draftText: '',
          checkedRubric: [],
          elapsedSec: 0,
          note: '先开始 10 分钟，状态来了随时可一键升级为完整修行'
        }],
        activeSegmentIndex: 0,
        started: false,
        completed: false,
        bonusClaimedRatio: 0,
        totalFocusSec: 0,
        answeredCount: 0,
        correctCount: 0,
        xpEarnedToday: 0,
        pomoFocusSec: 0,
        pomoCyclesDone: 0,
        pomoState: 'focus',
        restEndAt: 0,
        updatedAt: new Date().toISOString()
      };
    }

    const segments = [];
    const adaptive = (global.SpireEngine && global.SpireEngine.computeAdaptiveMix)
      ? global.SpireEngine.computeAdaptiveMix() : null;

    if (dayCfg.isMockDay) {
      const dueSat = getDueReviewCounts(dateStr);
      segments.push({
        id: 'mock',
        label: '周六固定模考日 · 听读严格限时整套',
        subtitle: '听力+阅读严格限时整套作答，自动按模考 Band 校准七维 Elo（到期错题/错词 ' + dueSat.total + ' 项）',
        targetMinutes: 65,
        targetCount: 1,
        doneCount: 0,
        completed: false,
        focus: 'mock',
        outputKind: 'writing',
        promptId: '',
        draftText: '',
        checkedRubric: [],
        elapsedSec: 0,
        note: '周六全真限时模考：无提示、到时交卷，结束后用模考成绩校准七维 Elo → Band'
      });
    } else {
      if (dayCfg.review.enabled) {
        const due = getDueReviewCounts(dateStr);
        segments.push({
          id: 'review',
          label: '复习队列 · SM-2 到期错题与错词',
          subtitle: due.total > 0
            ? ('SM-2 今日到期 ' + due.nemesisDue + ' 道错题 + ' + due.vocabWrong + ' 个错词（高频易错优先 · 目标 ' + dayCfg.review.count + ' 题）')
            : ('SM-2 到期队列已清空，自动巩固听读高频易错项（目标 ' + dayCfg.review.count + ' 题）'),
          targetMinutes: dayCfg.review.minutes,
          targetCount: dayCfg.review.count,
          doneCount: 0,
          completed: false,
          focus: 'mixed',
          outputKind: 'writing',
          promptId: '',
          draftText: '',
          checkedRubric: [],
          elapsedSec: 0,
          note: dayCfg.review.note
        });
      }
      if (dayCfg.listening.enabled) {
        const lOpt = LISTENING_FOCUS_OPTS.find(function (x) { return x.id === dayCfg.listening.focus; }) || LISTENING_FOCUS_OPTS[0];
        const topL = (adaptive && adaptive.hasSignal && dayCfg.listening.focus === 'mixed' && global.SpireEngine && global.SpireEngine.ROOM_META[adaptive.listeningOrder[0]])
          ? (' · 错因自适应优先：' + global.SpireEngine.ROOM_META[adaptive.listeningOrder[0]].short)
          : '';
        segments.push({
          id: 'listening',
          label: '听力精听 · 1 个 Section',
          subtitle: lOpt.label + topL + '（目标 ' + dayCfg.listening.count + ' 题 · 约 ' + dayCfg.listening.minutes + ' 分钟）',
          targetMinutes: dayCfg.listening.minutes,
          targetCount: dayCfg.listening.count,
          doneCount: 0,
          completed: false,
          focus: dayCfg.listening.focus,
          outputKind: 'writing',
          promptId: '',
          draftText: '',
          checkedRubric: [],
          elapsedSec: 0,
          note: dayCfg.listening.note
        });
      }
      if (dayCfg.reading.enabled) {
        const rOpt = READING_FOCUS_OPTS.find(function (x) { return x.id === dayCfg.reading.focus; }) || READING_FOCUS_OPTS[0];
        const topR = (adaptive && adaptive.hasSignal && dayCfg.reading.focus === 'mixed' && global.SpireEngine && global.SpireEngine.ROOM_META[adaptive.readingOrder[0]])
          ? (' · 优先最弱题型：' + global.SpireEngine.ROOM_META[adaptive.readingOrder[0]].short)
          : '';
        segments.push({
          id: 'reading',
          label: '阅读限时 · 20 分钟/篇节奏',
          subtitle: rOpt.label + topR + '（目标 ' + dayCfg.reading.count + ' 题 · 约 ' + dayCfg.reading.minutes + ' 分钟）',
          targetMinutes: dayCfg.reading.minutes,
          targetCount: dayCfg.reading.count,
          doneCount: 0,
          completed: false,
          focus: dayCfg.reading.focus,
          outputKind: 'writing',
          promptId: '',
          draftText: '',
          checkedRubric: [],
          elapsedSec: 0,
          note: dayCfg.reading.note
        });
      }
      if (dayCfg.output.enabled) {
        const oKind = dayCfg.output.kind;
        const isTask1Day = (oKind === 'writing' && wd === 'wed');
        const promptObj = (oKind !== 'speaking' && global.SpireWriting && global.SpireWriting.getPromptById)
          ? global.SpireWriting.getPromptById('', isTask1Day ? 'task1' : 'task2', dateStr)
          : getOutputPrompt(oKind === 'speaking' ? 'speaking' : 'writing', '', dateStr);
        const oTitle = oKind === 'speaking'
          ? '口语输出 · Part 2/3 限时口述'
          : (oKind === 'both' ? '写口双练 · 限时写作 + 口语' : (isTask1Day ? '写作输出 · Task 1 限时（20 分钟）与重修' : '写作输出 · Task 2 限时（40 分钟）与重修'));
        segments.push({
          id: 'output',
          label: oTitle,
          subtitle: promptObj.title + '（含 AI 四项打分 + 强制重写 · 约 ' + dayCfg.output.minutes + ' 分钟）',
          targetMinutes: dayCfg.output.minutes,
          targetCount: 1,
          doneCount: 0,
          completed: false,
          focus: oKind,
          outputKind: oKind,
          promptId: promptObj.id,
          draftText: '',
          checkedRubric: [],
          elapsedSec: 0,
          note: dayCfg.output.note
        });
      }
    }

    return {
      date: dateStr,
      weekday: wd,
      mode: 'full',
      upgradedFromMin10: false,
      segments: segments,
      activeSegmentIndex: 0,
      started: false,
      completed: false,
      bonusClaimedRatio: 0,
      totalFocusSec: 0,
      answeredCount: 0,
      correctCount: 0,
      xpEarnedToday: 0,
      pomoFocusSec: 0,
      pomoCyclesDone: 0,
      pomoState: 'focus',
      restEndAt: 0,
      updatedAt: new Date().toISOString()
    };
  }

  function getOrCreateTodayPlan(modeOverride, todayOverride) {
    const todayStr = parseDateKey(todayOverride) ? todayOverride : formatDateKey(new Date());
    const st = loadState();

    // If existing plan is for today:
    if (st.todayPlan && st.todayPlan.date === todayStr) {
      // Allow switching between full & min10 ONLY if user hasn't started yet
      if (modeOverride && modeOverride !== st.todayPlan.mode && !st.todayPlan.started && st.todayPlan.answeredCount === 0) {
        st.todayPlan = buildPlanForDate(todayStr, modeOverride, st);
        saveState(st);
      }
      return st.todayPlan;
    }

    // New day: evaluate streak rollover first, then build fresh plan from user's weekday schedule
    evaluateStreak(todayStr);
    const freshSt = loadState();
    freshSt.todayPlan = buildPlanForDate(todayStr, modeOverride || 'full', freshSt);
    saveState(freshSt);
    return freshSt.todayPlan;
  }

  function upgradeMin10ToFull(todayOverride) {
    const todayStr = parseDateKey(todayOverride) ? todayOverride : formatDateKey(new Date());
    const st = loadState();
    const cur = st.todayPlan;
    if (!cur || cur.date !== todayStr || cur.mode !== 'min10') {
      return getOrCreateTodayPlan('full', todayStr);
    }
    const full = buildPlanForDate(todayStr, 'full', st);
    full.upgradedFromMin10 = true;
    full.started = true;
    full.bonusClaimedRatio = cur.bonusClaimedRatio || 0;
    full.totalFocusSec = cur.totalFocusSec || 0;
    full.answeredCount = cur.answeredCount || 0;
    full.correctCount = cur.correctCount || 0;
    full.xpEarnedToday = cur.xpEarnedToday || 0;
    full.pomoFocusSec = cur.pomoFocusSec || 0;
    full.pomoCyclesDone = cur.pomoCyclesDone || 0;
    full.pomoState = cur.pomoState;
    full.restEndAt = cur.restEndAt;
    // Credit the 4 questions already completed in min10 into Segment 1 (review) if present
    if (full.segments.length && full.segments[0].id === 'review' && cur.answeredCount > 0) {
      full.segments[0].doneCount = Math.min(full.segments[0].targetCount, cur.answeredCount);
      if (full.segments[0].doneCount >= full.segments[0].targetCount) {
        full.segments[0].completed = true;
        if (full.segments.length > 1) full.activeSegmentIndex = 1;
      }
    }
    st.todayPlan = full;
    saveState(st);
    return full;
  }

  function markTodayPlanStarted(modeOverride, todayOverride) {
    const todayStr = parseDateKey(todayOverride) ? todayOverride : formatDateKey(new Date());
    const plan = getOrCreateTodayPlan(modeOverride, todayStr);
    const st = loadState();
    if (!st.todayPlan || st.todayPlan.date !== todayStr) st.todayPlan = plan;
    st.todayPlan.started = true;
    st.todayPlan.updatedAt = new Date().toISOString();
    saveState(st);
    return st.todayPlan;
  }

  /* ==================== Anti-Farm Reward Evaluator ==================== */
  function evaluateReward(ctx) {
    const info = ctx || {};
    const todayStr = parseDateKey(info.date) ? info.date : formatDateKey(new Date());
    const itemKey = String(info.itemKey || '').trim();
    const st = loadState();
    const earnedToday = (st.dailyEarnedItems && st.dailyEarnedItems[todayStr]) || {};

    if (info.alreadyMastered) {
      return { factor: 0, countsForDaily: false, duplicateToday: false, reason: '已掌握词重复练习不重复发修为' };
    }
    if (info.usedAiReroll) {
      return { factor: 0, countsForDaily: false, duplicateToday: false, reason: 'AI 换题重刷不计修为与任务进度' };
    }
    if (itemKey && earnedToday[itemKey]) {
      return { factor: 0, countsForDaily: false, duplicateToday: true, reason: '今日已获该题修为（同题同日不重复发奖）' };
    }

    let factor = 1.0;
    const assists = [];
    if (info.usedHint) { factor *= 0.5; assists.push('提示'); }
    if (info.revealedTranscript) { factor *= 0.5; assists.push('原文'); }
    if (info.usedSlow) { factor *= 0.5; assists.push('慢放'); }
    if (assists.length) factor = Math.max(0.25, factor);

    // Record item as rewarded today if caller confirms this attempt is being committed
    if (info.commit && itemKey) {
      if (!st.dailyEarnedItems[todayStr]) st.dailyEarnedItems[todayStr] = {};
      st.dailyEarnedItems[todayStr][itemKey] = 1;
      saveState(st);
    }

    return {
      factor: factor,
      countsForDaily: true,
      duplicateToday: false,
      reason: assists.length ? ('使用' + assists.join('/') + '，修为折算 ×' + factor) : ''
    };
  }

  /* ==================== Pomodoro 25/5 Tick & Non-Skippable Rest ==================== */
  function tickFocusSeconds(deltaSec, nowMsOverride, todayOverride) {
    const todayStr = parseDateKey(todayOverride) ? todayOverride : formatDateKey(new Date());
    const nowMs = Number(nowMsOverride) > 0 ? Number(nowMsOverride) : Date.now();
    const st = loadState();
    const plan = st.todayPlan;
    if (!plan || plan.date !== todayStr || plan.completed) {
      return { state: 'idle', plan: plan };
    }

    if (plan.pomoState === 'rest') {
      const remMs = Math.max(0, (plan.restEndAt || 0) - nowMs);
      if (remMs <= 0) {
        plan.pomoState = 'focus';
        plan.pomoFocusSec = 0;
        plan.restEndAt = 0;
        plan.updatedAt = new Date().toISOString();
        saveState(st);
        return { state: 'rest_finished', restRemainingSec: 0, plan: plan };
      }
      return { state: 'rest', restRemainingSec: Math.ceil(remMs / 1000), plan: plan };
    }

    const add = clampInt(deltaSec, 0, 60, 0);
    if (add > 0) {
      plan.totalFocusSec = (plan.totalFocusSec || 0) + add;
      plan.pomoFocusSec = (plan.pomoFocusSec || 0) + add;
      const curSeg = plan.segments[plan.activeSegmentIndex];
      if (curSeg) curSeg.elapsedSec = (curSeg.elapsedSec || 0) + add;
    }

    if (plan.pomoFocusSec >= POMO_FOCUS_SEC) {
      plan.pomoState = 'rest';
      plan.pomoFocusSec = POMO_FOCUS_SEC;
      plan.pomoCyclesDone = (plan.pomoCyclesDone || 0) + 1;
      plan.restEndAt = nowMs + POMO_REST_SEC * 1000;
      plan.updatedAt = new Date().toISOString();
      saveState(st);
      return { state: 'rest_started', restRemainingSec: POMO_REST_SEC, plan: plan };
    }

    if (add > 0) {
      plan.updatedAt = new Date().toISOString();
      saveState(st);
    }
    return {
      state: 'focus',
      pomoRemainingSec: Math.max(0, POMO_FOCUS_SEC - plan.pomoFocusSec),
      plan: plan
    };
  }

  /* ==================== Recording Daily Progress & Check-In ==================== */
  function finalizeCheckinIfComplete(st, todayStr) {
    const plan = st.todayPlan;
    if (!plan || !plan.segments.every(function (s) { return s.completed; })) {
      return { newlyCompleted: false, bonusXp: 0, checkedIn: false };
    }

    plan.completed = true;
    const sk = st.streak;
    const alreadyCheckedToday = Boolean(sk.history[todayStr] && sk.history[todayStr].checkedIn);
    if (!alreadyCheckedToday) {
      const gap = sk.lastCheckinDate ? diffDays(sk.lastCheckinDate, todayStr) : 999;
      sk.currentDays = (gap === 1) ? (sk.currentDays + 1) : 1;
      if (sk.currentDays > sk.bestDays) sk.bestDays = sk.currentDays;
      sk.lastCheckinDate = todayStr;
    }

    // Proportional completion bonus: min10 = 40% (24 XP), full = 100% (60 XP), idempotent via bonusClaimedRatio
    const FULL_COMPLETION_XP = 60;
    const targetRatio = plan.mode === 'min10' ? 0.4 : 1.0;
    const deltaRatio = Math.max(0, targetRatio - (Number(plan.bonusClaimedRatio) || 0));
    const bonusXp = Math.round(FULL_COMPLETION_XP * deltaRatio);
    if (deltaRatio > 0) {
      plan.bonusClaimedRatio = targetRatio;
      plan.xpEarnedToday = (plan.xpEarnedToday || 0) + bonusXp;
    }

    const doneSegs = plan.segments.filter(function (s) { return s.completed; }).length;
    sk.history[todayStr] = {
      mode: plan.mode,
      completedSegments: doneSegs,
      totalSegments: plan.segments.length,
      focusSec: plan.totalFocusSec,
      answered: plan.answeredCount,
      correct: plan.correctCount,
      xpEarned: plan.xpEarnedToday,
      checkedIn: true,
      shieldProtected: false
    };

    const report = computeDailyReport(todayStr, st);
    st.dailyReports[todayStr] = report;
    return { newlyCompleted: true, bonusXp: bonusXp, checkedIn: true, report: report };
  }

  function recordDailyStepProgress(opts) {
    const info = opts || {};
    const todayStr = parseDateKey(info.date) ? info.date : formatDateKey(new Date());
    const st = loadState();
    const plan = st.todayPlan;
    if (!plan || plan.date !== todayStr || plan.completed) {
      return { ok: false, plan: plan };
    }

    const seg = plan.segments[plan.activeSegmentIndex];
    if (!seg) return { ok: false, plan: plan };

    plan.started = true;
    let segmentJustCompleted = false;
    if (info.countsForDaily !== false) {
      plan.answeredCount = (plan.answeredCount || 0) + 1;
      if (info.correct) plan.correctCount = (plan.correctCount || 0) + 1;
      if (Number(info.xpGain) > 0) plan.xpEarnedToday = (plan.xpEarnedToday || 0) + Math.round(Number(info.xpGain));
      seg.doneCount = Math.min(seg.targetCount, (seg.doneCount || 0) + 1);
      if (seg.doneCount >= seg.targetCount && !seg.completed) {
        seg.completed = true;
        segmentJustCompleted = true;
        const nextIdx = plan.segments.findIndex(function (s) { return !s.completed; });
        if (nextIdx >= 0) plan.activeSegmentIndex = nextIdx;
      }
    }

    const fin = finalizeCheckinIfComplete(st, todayStr);
    plan.updatedAt = new Date().toISOString();
    const saveRes = saveState(st);
    return {
      ok: saveRes.ok,
      segmentJustCompleted: segmentJustCompleted,
      planCompleted: Boolean(fin.newlyCompleted),
      bonusXp: saveRes.ok ? (fin.bonusXp || 0) : 0,
      report: fin.report || null,
      plan: plan
    };
  }

  function saveOutputDraft(draftText, checkedRubric, todayOverride) {
    const todayStr = parseDateKey(todayOverride) ? todayOverride : formatDateKey(new Date());
    const st = loadState();
    const plan = st.todayPlan;
    if (!plan || plan.date !== todayStr) return { ok: false };
    const seg = plan.segments[plan.activeSegmentIndex];
    if (!seg || seg.id !== 'output') return { ok: false };
    seg.draftText = String(draftText || '').slice(0, 8000);
    if (Array.isArray(checkedRubric)) {
      seg.checkedRubric = checkedRubric.filter(function (x) { return Number.isInteger(x) && x >= 0 && x < 8; });
    }
    plan.started = true;
    plan.updatedAt = new Date().toISOString();
    return saveState(st);
  }

  function completeOutputSegment(draftText, checkedRubric, todayOverride) {
    const todayStr = parseDateKey(todayOverride) ? todayOverride : formatDateKey(new Date());
    const st = loadState();
    const plan = st.todayPlan;
    if (!plan || plan.date !== todayStr) return { ok: false, error: '无进行中的今日计划' };
    const seg = plan.segments[plan.activeSegmentIndex];
    if (!seg || seg.id !== 'output') return { ok: false, error: '当前不在写/口输出段' };
    const cleanDraft = String(draftText || '').trim();
    const checks = Array.isArray(checkedRubric) ? checkedRubric.filter(function (x) { return Number.isInteger(x) && x >= 0 && x < 8; }) : [];
    const wordCount = cleanDraft ? cleanDraft.split(/\s+/).filter(Boolean).length : 0;

    // Require genuine output work (no 1-click empty completion!)
    if (seg.outputKind === 'writing' && wordCount < 60) {
      return { ok: false, error: '写作练笔至少完成 60 词提纲/主体段（当前 ' + wordCount + ' 词）再提交打卡，确保真实动笔。' };
    }
    if (seg.outputKind !== 'writing' && cleanDraft.length < 20 && checks.length < 3) {
      return { ok: false, error: '请先写下口语关键词提纲（≥20字）并勾选至少 3 项自检清单后再完成本段。' };
    }
    if (checks.length < 2) {
      return { ok: false, error: '请对照下方 6.5 分自检清单至少勾选 2 项已完成检查。' };
    }

    seg.draftText = cleanDraft.slice(0, 8000);
    seg.checkedRubric = checks;
    seg.doneCount = seg.targetCount;
    seg.completed = true;

    const outputXp = seg.outputKind === 'writing'
      ? (wordCount >= 220 ? 30 : 20)
      : 22;
    const rewardCheck = evaluateReward({ itemKey: 'output:' + seg.promptId + ':' + todayStr, date: todayStr, commit: true });
    const grantedOutputXp = Math.round(outputXp * rewardCheck.factor);
    plan.xpEarnedToday = (plan.xpEarnedToday || 0) + grantedOutputXp;
    plan.answeredCount = (plan.answeredCount || 0) + 1;
    plan.correctCount = (plan.correctCount || 0) + 1;

    const nextIdx = plan.segments.findIndex(function (s) { return !s.completed; });
    if (nextIdx >= 0) plan.activeSegmentIndex = nextIdx;

    const fin = finalizeCheckinIfComplete(st, todayStr);
    plan.updatedAt = new Date().toISOString();
    const saveRes = saveState(st);
    return {
      ok: saveRes.ok,
      outputXp: saveRes.ok ? grantedOutputXp : 0,
      bonusXp: saveRes.ok ? (fin.bonusXp || 0) : 0,
      planCompleted: Boolean(fin.newlyCompleted),
      report: fin.report || null,
      plan: plan
    };
  }

  /* ==================== Interruption Tracking & Weekly Review ==================== */
  function recordInterruption(reasonId, note, todayOverride) {
    const todayStr = parseDateKey(todayOverride) ? todayOverride : formatDateKey(new Date());
    const valid = INTERRUPT_REASONS.some(function (r) { return r.id === reasonId; });
    const cleanReason = valid ? reasonId : 'other';
    const st = loadState();
    const curSeg = (st.todayPlan && st.todayPlan.segments && st.todayPlan.segments[st.todayPlan.activeSegmentIndex]) || null;
    st.interruptions.unshift({
      date: todayStr,
      ts: new Date().toISOString(),
      segmentId: curSeg ? curSeg.id : '',
      segmentLabel: curSeg ? curSeg.label : '专注任务',
      reason: cleanReason,
      note: String(note || '').trim().slice(0, 120),
      elapsedSec: st.todayPlan ? (st.todayPlan.totalFocusSec || 0) : 0
    });
    if (st.interruptions.length > 120) st.interruptions.length = 120;
    return saveState(st);
  }

  function getWeeklyReview(todayOverride) {
    const todayStr = parseDateKey(todayOverride) ? todayOverride : formatDateKey(new Date());
    const st = loadState();
    const streak = getStreakSummary(todayStr, st);
    const counts = {};
    INTERRUPT_REASONS.forEach(function (r) { counts[r.id] = 0; });

    const recentInterrupts = (st.interruptions || []).filter(function (x) {
      return diffDays(x.date, todayStr) >= 0 && diffDays(x.date, todayStr) < 7;
    });
    recentInterrupts.forEach(function (x) {
      counts[x.reason] = (counts[x.reason] || 0) + 1;
    });

    const reasonBreakdown = INTERRUPT_REASONS.map(function (r) {
      const c = counts[r.id] || 0;
      return {
        id: r.id,
        label: r.label,
        count: c,
        sharePct: recentInterrupts.length ? Math.round((c / recentInterrupts.length) * 100) : 0
      };
    }).sort(function (a, b) { return b.count - a.count; });

    let advice = '本周专注节奏稳定，继续保持每天先坐下来完成第 1 段的惯性。';
    if (recentInterrupts.length > 0) {
      const top = reasonBreakdown[0];
      if (top.id === 'phone') advice = '本周最常见中断是「想玩手机」（' + top.count + ' 次）：建议开「今日修行」前把手机放到伸手够不到的桌面外，先用 10 分钟模式启动。';
      else if (top.id === 'too_hard') advice = '本周多次因「题目太难」中断（' + top.count + ' 次）：可点首页「自定义每周计划」把高难阅读段先调成 20 分钟/5 题，稳住正反馈。';
      else if (top.id === 'too_tired') advice = '本周多次因「太累」中断（' + top.count + ' 次）：把专注放在精力最好的固定时段，状态差的日子直接走「只练 10 分钟」保签。';
    }

    return {
      streak: streak,
      totalInterruptions7d: recentInterrupts.length,
      reasonBreakdown: reasonBreakdown,
      recentInterrupts: recentInterrupts.slice(0, 8),
      advice: advice
    };
  }

  /* ==================== Local-Only Daily Battle Report ==================== */
  function computeDailyReport(todayOverride, stateOverride) {
    const todayStr = parseDateKey(todayOverride) ? todayOverride : formatDateKey(new Date());
    const st = stateOverride || loadState();
    const plan = (st.todayPlan && st.todayPlan.date === todayStr) ? st.todayPlan : null;
    const streak = getStreakSummary(todayStr, st);

    // Pull today's error tags & band estimates from SpireEngine (local only)
    let listeningBand = '5.0（基线）';
    let readingBand = '5.5（基线）';
    let lNum = st.profile.currentBand.listening;
    let rNum = st.profile.currentBand.reading;
    const tagCounts = {};
    let todayLogCount = 0;
    let todayLogCorrect = 0;
    try {
      if (global.SpireEngine) {
        const s = global.SpireEngine.getAnalyticsSummary();
        if (/^\d\.\d$/.test(s.listeningBand)) { listeningBand = s.listeningBand; lNum = Number(s.listeningBand); }
        if (/^\d\.\d$/.test(s.readingBand)) { readingBand = s.readingBand; rNum = Number(s.readingBand); }
        const meta = global.SpireEngine.loadMeta();
        (meta.attemptLog || []).forEach(function (r) {
          if (String(r.ts || '').slice(0, 10) !== todayStr) return;
          todayLogCount++;
          if (r.correct) todayLogCorrect++;
          if (r.errorTag) {
            const def = global.SpireEngine.getErrorTagById(r.errorTag);
            const lbl = def ? def.label : r.errorTag;
            tagCounts[lbl] = (tagCounts[lbl] || 0) + 1;
          }
        });
      }
    } catch (e) {}

    const answered = Math.max(plan ? (plan.answeredCount || 0) : 0, todayLogCount);
    const correct = Math.max(plan ? (plan.correctCount || 0) : 0, todayLogCorrect);
    const accuracyPct = answered > 0 ? Math.round((correct / answered) * 100) : 0;
    const focusMin = Math.max(1, Math.round(((plan ? plan.totalFocusSec : 0) || 0) / 60));

    const topErrors = Object.keys(tagCounts).map(function (k) {
      return { label: k, count: tagCounts[k] };
    }).sort(function (a, b) { return b.count - a.count; }).slice(0, 3);

    // Concrete gap to 6.5 overall & >= 6.0 all subskills
    let wNum = st.profile.currentBand.writing;
    try {
      if (global.SpireWriting && global.SpireWriting.getSummary) {
        const ws = global.SpireWriting.getSummary();
        if (ws && typeof ws.latestBand === 'number') wNum = ws.latestBand;
      }
    } catch (e) {}
    const gaps = [];
    if (lNum < 6.0) gaps.push('听力还差约 +' + (6.0 - lNum).toFixed(1) + ' 分达 6.0 小分线');
    if (rNum < 6.0) gaps.push('阅读还差约 +' + (6.0 - rNum).toFixed(1) + ' 分达 6.0 小分线');
    if (wNum < 6.0) gaps.push('写作当前 ' + wNum.toFixed(1) + ' → 需坚持“限时+强制重写”冲 6.0');
    const avgEst = (lNum + rNum + wNum + st.profile.currentBand.speaking) / 4;
    if (avgEst < 6.5) gaps.push('总分距离 6.5 约差 ' + (6.5 - avgEst).toFixed(1) + ' 分');

    return {
      date: todayStr,
      weekdayLabel: WEEKDAY_LABELS[getWeekdayKey(todayStr)],
      mode: plan ? plan.mode : 'full',
      completed: Boolean(plan && plan.completed),
      completedSegments: plan ? plan.segments.filter(function (s) { return s.completed; }).length : 0,
      totalSegments: plan ? plan.segments.length : 4,
      focusMin: focusMin,
      focusSec: plan ? (plan.totalFocusSec || 0) : 0,
      answered: answered,
      correct: correct,
      accuracyPct: accuracyPct,
      xpEarned: plan ? (plan.xpEarnedToday || 0) : 0,
      topErrors: topErrors,
      streakDays: streak.currentDays,
      weekDone: streak.weekDone,
      weekRatePct: streak.weekRatePct,
      listeningBand: listeningBand,
      readingBand: readingBand,
      goalGapText: gaps.length ? gaps.join('；') : '四项已逼近目标线，继续稳住考场配速！'
    };
  }

  function formatDailyReportText(rep) {
    const r = rep || computeDailyReport();
    const modeLabel = r.mode === 'min10' ? '10 分钟起步打卡' : '今日完整修行打卡';
    const errText = r.topErrors && r.topErrors.length
      ? r.topErrors.map(function (e) { return e.label + '(' + e.count + '次)'; }).join('、')
      : '暂无标注错因';
    return [
      '【词境飞升 · 雅思自律战报】' + r.date + '（' + r.weekdayLabel + '）',
      '打卡类型：' + modeLabel + '（完成 ' + r.completedSegments + '/' + r.totalSegments + ' 段）',
      '专注时长：' + r.focusMin + ' 分钟 · 有效作答：' + r.answered + ' 题（正确率 ' + r.accuracyPct + '%）',
      '错因聚焦：' + errText,
      '连续打卡：第 ' + r.streakDays + ' 天（本周已完成 ' + r.weekDone + '/7 天）',
      '距 6.5 目标：' + r.goalGapText,
      '（本地自律打卡记录，请监督人查收！）'
    ].join('\n');
  }

  function getSavedReport(dateStr) {
    const dk = parseDateKey(dateStr) ? dateStr : formatDateKey(new Date());
    const st = loadState();
    return (st.dailyReports && st.dailyReports[dk]) || computeDailyReport(dk, st);
  }

  function completeWritingWithRewrite(info) {
    const o = info || {};
    const todayStr = parseDateKey(o.date) ? o.date : formatDateKey(new Date());
    const st = loadState();
    const plan = st.todayPlan;
    if (Number(o.v2Band) >= 4.0 && Number(o.v2Band) <= 9.0) {
      st.profile.currentBand.writing = Number(Number(o.v2Band).toFixed(1));
    }
    if (!plan || plan.date !== todayStr) {
      saveState(st);
      return { ok: true, bonusXp: 0, planCompleted: false };
    }
    const seg = plan.segments.find(function (s) { return s.id === 'output'; }) || plan.segments[plan.activeSegmentIndex];
    if (seg) {
      seg.doneCount = seg.targetCount;
      seg.completed = true;
    }
    plan.started = true;
    plan.answeredCount = (plan.answeredCount || 0) + 1;
    plan.correctCount = (plan.correctCount || 0) + 1;
    if (Number(o.earnedXp) > 0) plan.xpEarnedToday = (plan.xpEarnedToday || 0) + Math.round(Number(o.earnedXp));
    const nextIdx = plan.segments.findIndex(function (s) { return !s.completed; });
    if (nextIdx >= 0) plan.activeSegmentIndex = nextIdx;
    const fin = finalizeCheckinIfComplete(st, todayStr);
    plan.updatedAt = new Date().toISOString();
    const saveRes = saveState(st);
    return {
      ok: saveRes.ok,
      bonusXp: saveRes.ok ? (fin.bonusXp || 0) : 0,
      planCompleted: Boolean(fin.newlyCompleted),
      report: fin.report || null,
      plan: plan
    };
  }

  function completeMockCheckin(opts) {
    const info = opts || {};
    const todayStr = parseDateKey(info.date) ? info.date : formatDateKey(new Date());
    getOrCreateTodayPlan('full', todayStr);
    const st = loadState();
    const plan = st.todayPlan;
    if (!plan || plan.date !== todayStr) return { ok: false, bonusXp: 0 };
    plan.started = true;
    plan.answeredCount = (plan.answeredCount || 0) + Math.max(0, Math.round(Number(info.answered) || 0));
    plan.correctCount = (plan.correctCount || 0) + Math.max(0, Math.round(Number(info.correct) || 0));
    plan.totalFocusSec = (plan.totalFocusSec || 0) + Math.max(0, Math.round(Number(info.focusSec) || 0));
    // Mark mock segment (or all segments if today is Mock Day) completed
    plan.segments.forEach(function (s) {
      if (s.id === 'mock' || plan.segments.some(function (x) { return x.id === 'mock'; })) {
        s.doneCount = s.targetCount;
        s.completed = true;
      }
    });
    const fin = finalizeCheckinIfComplete(st, todayStr);
    plan.updatedAt = new Date().toISOString();
    const saveRes = saveState(st);
    return { ok: saveRes.ok, bonusXp: saveRes.ok ? (fin.bonusXp || 0) : 0, planCompleted: Boolean(fin.newlyCompleted), report: fin.report || null };
  }

  function getTodayEarnedKeys(todayOverride) {
    const todayStr = parseDateKey(todayOverride) ? todayOverride : formatDateKey(new Date());
    const st = loadState();
    return Object.keys((st.dailyEarnedItems && st.dailyEarnedItems[todayStr]) || {});
  }

  global.SpireDiscipline = {
    STORAGE_KEY: STORAGE_KEY,
    SCHEMA_VERSION: SCHEMA_VERSION,
    POMO_FOCUS_SEC: POMO_FOCUS_SEC,
    POMO_REST_SEC: POMO_REST_SEC,
    WEEKDAY_ORDER: WEEKDAY_ORDER,
    WEEKDAY_LABELS: WEEKDAY_LABELS,
    LISTENING_FOCUS_OPTS: LISTENING_FOCUS_OPTS,
    READING_FOCUS_OPTS: READING_FOCUS_OPTS,
    OUTPUT_FOCUS_OPTS: OUTPUT_FOCUS_OPTS,
    INTERRUPT_REASONS: INTERRUPT_REASONS,
    WRITING_PROMPTS: WRITING_PROMPTS,
    SPEAKING_PROMPTS: SPEAKING_PROMPTS,
    setStorageErrorHandler: setStorageErrorHandler,
    formatDateKey: formatDateKey,
    getWeekdayKey: getWeekdayKey,
    loadState: loadState,
    saveState: saveState,
    evaluateStreak: evaluateStreak,
    getStreakSummary: getStreakSummary,
    getWeeklySchedule: getWeeklySchedule,
    getDaySchedule: getDaySchedule,
    saveWeeklySchedule: saveWeeklySchedule,
    resetWeeklyScheduleToDefault: resetWeeklyScheduleToDefault,
    getOutputPrompt: getOutputPrompt,
    getDueReviewCounts: getDueReviewCounts,
    getOrCreateTodayPlan: getOrCreateTodayPlan,
    upgradeMin10ToFull: upgradeMin10ToFull,
    markTodayPlanStarted: markTodayPlanStarted,
    getTodayEarnedKeys: getTodayEarnedKeys,
    evaluateReward: evaluateReward,
    tickFocusSeconds: tickFocusSeconds,
    recordDailyStepProgress: recordDailyStepProgress,
    completeMockCheckin: completeMockCheckin,
    completeWritingWithRewrite: completeWritingWithRewrite,
    saveOutputDraft: saveOutputDraft,
    completeOutputSegment: completeOutputSegment,
    recordInterruption: recordInterruption,
    getWeeklyReview: getWeeklyReview,
    computeDailyReport: computeDailyReport,
    formatDailyReportText: formatDailyReportText,
    getSavedReport: getSavedReport
  };
})(window);
