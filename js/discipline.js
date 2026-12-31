(function (global) {
  'use strict';

  const STORAGE_KEY = 'synonym_spire_discipline_v1';
  const SCHEMA_VERSION = 1;
  const POMO_FOCUS_SEC = 25 * 60; // 1500s
  const POMO_REST_SEC = 5 * 60;   // 300s
  const MIN_FULL_FOCUS_SEC = 35 * 60;  // 2100s effective focus threshold for Full daily check-in
  const MIN_MIN10_FOCUS_SEC = 8 * 60;  // 480s effective focus threshold for 10-min check-in
  const DEFAULT_FULL_ITEMS = 27;       // 8 review + 10 listening + 8 reading + 1 output
  const MIN_FULL_SEGMENTS = 3;
  const MIN_FULL_ITEMS = Math.ceil(DEFAULT_FULL_ITEMS * 0.6); // 17 items (60% of default full plan)

  const WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const WEEKDAY_LABELS = {
    mon: '周一', tue: '周二', wed: '周三', thu: '周四', fri: '周五', sat: '周六', sun: '周日'
  };
  const WEEKDAY_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  const SEGMENT_ORDER = ['review', 'listening', 'reading', 'output'];
  const SEGMENT_SHORT_LABELS = {
    review: '错题复习',
    listening: '听力精听',
    reading: '阅读限时',
    output: '写/口输出'
  };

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
      startFirst: 'review',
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
      startFirst: SEGMENT_ORDER.includes(src.startFirst) ? src.startFirst : def.startFirst,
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
    // Ensure startFirst always points to an enabled segment
    if (!out[out.startFirst] || !out[out.startFirst].enabled) {
      out.startFirst = SEGMENT_ORDER.find(function (k) { return out[k] && out[k].enabled; }) || 'listening';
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
        latestSeenDate: '',
        shieldUsedWeek: '',
        shieldNoticeDate: '',
        shieldNoticeText: '',
        history: {} // { 'YYYY-MM-DD': { mode, completedSegments, totalSegments, focusSec, answered, correct, xpEarned, checkedIn, shieldProtected } }
      },
      todayPlan: null,
      interruptions: [], // [{ date, ts, segmentId, segmentLabel, reason, note, elapsedSec }]
      dailyEarnedItems: {}, // { 'YYYY-MM-DD': { [itemKey]: 1 } }
      dailyWrongItems: {},  // { 'YYYY-MM-DD': { [itemKey]: 1 } } (wrong attempts do NOT block reward slot)
      dailyScaleCapByDate: {}, // { 'YYYY-MM-DD': 0.15..1.0 } immutable daily bonusScale ceiling once started
      dailyReports: {} // { 'YYYY-MM-DD': reportObj }
    };
  }

  function clampBandScore(val, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Number(Math.max(4.0, Math.min(9.0, n)).toFixed(1));
  }

  function getPlanBonusPolicy(dayCfg) {
    const cfg = dayCfg || defaultDayTemplate('mon');
    if (cfg.isMockDay) {
      return {
        fullEligible: true,
        bonusRatio: 1.0,
        enabledSegments: 1,
        totalItems: 20,
        defaultItems: DEFAULT_FULL_ITEMS,
        minSegments: MIN_FULL_SEGMENTS,
        minItems: MIN_FULL_ITEMS,
        reason: ''
      };
    }
    let enabledSegments = 0;
    let totalItems = 0;
    if (cfg.review && cfg.review.enabled) { enabledSegments++; totalItems += clampInt(cfg.review.count, 1, 20, 8); }
    if (cfg.listening && cfg.listening.enabled) { enabledSegments++; totalItems += clampInt(cfg.listening.count, 1, 20, 10); }
    if (cfg.reading && cfg.reading.enabled) { enabledSegments++; totalItems += clampInt(cfg.reading.count, 1, 20, 8); }
    if (cfg.output && cfg.output.enabled) { enabledSegments++; totalItems += 1; }

    const fullEligible = enabledSegments >= MIN_FULL_SEGMENTS && totalItems >= MIN_FULL_ITEMS;
    if (fullEligible) {
      return {
        fullEligible: true,
        bonusRatio: 1.0,
        enabledSegments: enabledSegments,
        totalItems: totalItems,
        defaultItems: DEFAULT_FULL_ITEMS,
        minSegments: MIN_FULL_SEGMENTS,
        minItems: MIN_FULL_ITEMS,
        reason: ''
      };
    }
    const segRatio = enabledSegments / 4;
    const itemRatio = totalItems / DEFAULT_FULL_ITEMS;
    const rawRatio = Math.min(segRatio, itemRatio);
    const bonusRatio = Number(Math.max(0.15, Math.min(0.85, rawRatio)).toFixed(2));
    return {
      fullEligible: false,
      bonusRatio: bonusRatio,
      enabledSegments: enabledSegments,
      totalItems: totalItems,
      defaultItems: DEFAULT_FULL_ITEMS,
      minSegments: MIN_FULL_SEGMENTS,
      minItems: MIN_FULL_ITEMS,
      reason: '自定义计划仅 ' + enabledSegments + ' 段共 ' + totalItems + ' 题（低于满额下限：≥' + MIN_FULL_SEGMENTS + ' 段且 ≥' + MIN_FULL_ITEMS + ' 题），今日打卡奖金按比例折算为 ×' + bonusRatio + '（+' + Math.round(60 * bonusRatio) + ' 修为）'
    };
  }

  function sanitizeSegment(seg) {
    if (!seg || typeof seg !== 'object') return null;
    const validIds = ['review', 'listening', 'reading', 'output', 'min10', 'mock'];
    if (!validIds.includes(seg.id)) return null;
    const targetCount = clampInt(seg.targetCount, 1, 30, 4);
    const doneCount = clampInt(seg.doneCount, 0, targetCount, 0);
    const outputKind = ['writing', 'speaking', 'both'].includes(seg.outputKind) ? seg.outputKind : 'writing';
    const writingDone = Boolean(seg.writingDone);
    const speakingDone = Boolean(seg.speakingDone);
    const isCompleted = (seg.id === 'output' && outputKind === 'both')
      ? (Boolean(seg.completed) || (writingDone && speakingDone))
      : (Boolean(seg.completed) || doneCount >= targetCount);
    return {
      id: seg.id,
      label: String(seg.label || seg.id).slice(0, 40),
      subtitle: String(seg.subtitle || '').slice(0, 80),
      targetMinutes: clampInt(seg.targetMinutes, 5, 90, 20),
      targetCount: targetCount,
      doneCount: doneCount,
      completed: isCompleted,
      focus: String(seg.focus || 'mixed').slice(0, 32),
      outputKind: outputKind,
      writingDone: writingDone,
      speakingDone: speakingDone,
      promptId: String(seg.promptId || '').slice(0, 40),
      draftText: String(seg.draftText || '').slice(0, 8000),
      checkedRubric: Array.isArray(seg.checkedRubric) ? seg.checkedRubric.filter(function (x) { return Number.isInteger(x) && x >= 0 && x < 8; }) : [],
      elapsedSec: clampInt(seg.elapsedSec, 0, 14400, 0),
      note: String(seg.note || '').slice(0, 80)
    };
  }

  function sanitizeActiveQuestionSnapshot(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    if (raw.kind === 'srs_vocab' && typeof raw.word === 'string' && raw.word.trim()) {
      return {
        kind: 'srs_vocab',
        cardId: String(raw.cardId || ('vocab:' + raw.word.toLowerCase())).slice(0, 96),
        word: String(raw.word).trim().slice(0, 48)
      };
    }
    if (raw.kind === 'combat' && typeof raw.mode === 'string' && typeof raw.itemId === 'string' && raw.itemId.trim()) {
      return {
        kind: 'combat',
        mode: String(raw.mode).slice(0, 32),
        itemId: String(raw.itemId).slice(0, 80),
        parentId: String(raw.parentId || raw.itemId.split('#')[0]).slice(0, 80),
        subIndex: clampInt(raw.subIndex, 0, 99, 0),
        isNemesisRevenge: Boolean(raw.isNemesisRevenge)
      };
    }
    return null;
  }

  function sanitizeTodayPlan(raw) {
    if (!raw || typeof raw !== 'object' || typeof raw.date !== 'string' || !parseDateKey(raw.date)) return null;
    const segs = Array.isArray(raw.segments) ? raw.segments.map(sanitizeSegment).filter(Boolean) : [];
    if (!segs.length) return null;
    const mode = raw.mode === 'min10' ? 'min10' : 'full';
    const activeIdx = clampInt(raw.activeSegmentIndex, 0, segs.length - 1, 0);
    const pomoState = raw.pomoState === 'rest' ? 'rest' : 'focus';
    let restStartedAt = clampInt(raw.restStartedAt, 0, Number.MAX_SAFE_INTEGER, 0);
    let restEndAt = clampInt(raw.restEndAt, 0, Number.MAX_SAFE_INTEGER, 0);
    if (pomoState === 'rest') {
      // Cap restEndAt to at most POMO_REST_SEC (5 min) from start/now to prevent super-long clock-glitch softlocks
      if (restStartedAt > 0 && restEndAt > restStartedAt + POMO_REST_SEC * 1000) {
        restEndAt = restStartedAt + POMO_REST_SEC * 1000;
      } else if (restStartedAt === 0 && restEndAt > Date.now() + POMO_REST_SEC * 1000 + 5000) {
        restEndAt = Date.now() + POMO_REST_SEC * 1000;
      }
    } else {
      restStartedAt = 0;
      restEndAt = 0;
    }
    const rawBonusScale = Number(raw.bonusScale);
    const bonusScale = Number.isFinite(rawBonusScale) ? Number(Math.max(0.15, Math.min(1.0, rawBonusScale)).toFixed(2)) : 1.0;
    const rawCap = raw.lockedBonusScaleCap != null ? Number(raw.lockedBonusScaleCap) : NaN;
    const hasProgress = Boolean(raw.started || (Number(raw.answeredCount) || 0) > 0 || (Number(raw.totalFocusSec) || 0) > 0 || raw.downgradedFromFull);
    const lockedBonusScaleCap = Number.isFinite(rawCap)
      ? Number(Math.max(0.15, Math.min(1.0, rawCap)).toFixed(2))
      : ((mode === 'full' && hasProgress) ? bonusScale : (raw.downgradedFromFull ? bonusScale : null));
    const fastRushPending = Boolean(raw.fastRushPending);
    const lowAccuracyPending = Boolean(raw.lowAccuracyPending);
    return {
      date: raw.date,
      weekday: WEEKDAY_KEYS.includes(raw.weekday) ? raw.weekday : getWeekdayKey(raw.date),
      mode: mode,
      upgradedFromMin10: Boolean(raw.upgradedFromMin10),
      downgradedFromFull: Boolean(raw.downgradedFromFull),
      bonusScale: bonusScale,
      lockedBonusScaleCap: lockedBonusScaleCap,
      bonusScaleReason: String(raw.bonusScaleReason || '').slice(0, 140),
      segments: segs,
      activeSegmentIndex: activeIdx,
      started: Boolean(raw.started),
      completed: Boolean(raw.completed) && !fastRushPending && !lowAccuracyPending,
      fastRushPending: fastRushPending,
      lowAccuracyPending: lowAccuracyPending,
      fastRushHeldXp: clampInt(raw.fastRushHeldXp, 0, 50000, 0),
      fastRushHeldApplied: Boolean(raw.fastRushHeldApplied),
      mockCheckinClaimed: Boolean(raw.mockCheckinClaimed),
      bonusClaimedRatio: Math.max(0, Math.min(1, Number(raw.bonusClaimedRatio) || 0)),
      totalFocusSec: clampInt(raw.totalFocusSec, 0, 86400, 0),
      answeredCount: clampInt(raw.answeredCount, 0, 2000, 0),
      correctCount: clampInt(raw.correctCount, 0, 2000, 0),
      xpEarnedToday: clampInt(raw.xpEarnedToday, 0, 50000, 0),
      pomoFocusSec: clampInt(raw.pomoFocusSec, 0, POMO_FOCUS_SEC, 0),
      pomoCyclesDone: clampInt(raw.pomoCyclesDone, 0, 30, 0),
      pomoState: pomoState,
      restStartedAt: restStartedAt,
      restEndAt: restEndAt,
      activeQuestionSnapshot: sanitizeActiveQuestionSnapshot(raw.activeQuestionSnapshot),
      updatedAt: String(raw.updatedAt || '')
    };
  }

  function sanitizeDailyReport(raw, fallbackDate) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const dk = parseDateKey(raw.date) ? raw.date : fallbackDate;
    if (!parseDateKey(dk)) return null;
    const cleanErrors = Array.isArray(raw.topErrors)
      ? raw.topErrors.filter(function (e) { return e && typeof e === 'object'; }).slice(0, 5).map(function (e) {
          return {
            label: String(e.label || '').replace(/[<>]/g, '').slice(0, 40),
            count: clampInt(e.count, 0, 2000, 0)
          };
        })
      : [];
    const offEst = Number(raw.writingOfflineEstimate);
    return {
      date: dk,
      weekdayLabel: WEEKDAY_LABELS[getWeekdayKey(dk)] || String(raw.weekdayLabel || '').replace(/[<>]/g, '').slice(0, 8),
      mode: raw.mode === 'min10' ? 'min10' : 'full',
      completed: Boolean(raw.completed),
      fastRushPending: Boolean(raw.fastRushPending),
      lowAccuracyPending: Boolean(raw.lowAccuracyPending),
      completedSegments: clampInt(raw.completedSegments, 0, 10, 0),
      totalSegments: clampInt(raw.totalSegments, 1, 10, 4),
      focusMin: clampInt(raw.focusMin, 0, 1440, 0),
      focusSec: clampInt(raw.focusSec, 0, 86400, 0),
      answered: clampInt(raw.answered, 0, 2000, 0),
      correct: clampInt(raw.correct, 0, 2000, 0),
      accuracyPct: clampInt(raw.accuracyPct, 0, 100, 0),
      xpEarned: clampInt(raw.xpEarned, 0, 50000, 0),
      topErrors: cleanErrors,
      streakDays: clampInt(raw.streakDays, 0, 9999, 0),
      weekDone: clampInt(raw.weekDone, 0, 7, 0),
      weekDaysElapsed: clampInt(raw.weekDaysElapsed, 1, 7, 7),
      weekRatePct: clampInt(raw.weekRatePct, 0, 100, 0),
      listeningBand: String(raw.listeningBand || '5.0（基线）').replace(/[<>]/g, '').slice(0, 32),
      readingBand: String(raw.readingBand || '5.5（基线）').replace(/[<>]/g, '').slice(0, 32),
      writingOfflineEstimate: (raw.writingOfflineEstimate != null && Number.isFinite(offEst)) ? Number(Math.max(4.0, Math.min(6.0, offEst)).toFixed(1)) : null,
      goalGapText: String(raw.goalGapText || '').replace(/[<>]/g, '').slice(0, 260)
    };
  }

  function isClockRollback(st, dateStr) {
    if (!st || !st.streak || !parseDateKey(dateStr)) return false;
    const latest = st.streak.latestSeenDate;
    return Boolean(latest && parseDateKey(latest) && dateStr < latest);
  }

  function touchLatestSeenDate(st, dateStr) {
    if (!st || !st.streak || !parseDateKey(dateStr)) return false;
    if (!st.streak.latestSeenDate || dateStr > st.streak.latestSeenDate) {
      st.streak.latestSeenDate = dateStr;
      return true;
    }
    return false;
  }

  function sanitizeState(parsed) {
    const base = defaultState();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return base;

    if (parsed.profile && typeof parsed.profile === 'object') {
      const cb = parsed.profile.currentBand || {};
      const tb = parsed.profile.targetBand || {};
      base.profile.currentBand = {
        overall: clampBandScore(cb.overall, 5.5),
        listening: clampBandScore(cb.listening, 5.0),
        reading: clampBandScore(cb.reading, 5.5),
        writing: clampBandScore(cb.writing, 5.0),
        speaking: clampBandScore(cb.speaking, 6.0)
      };
      base.profile.targetBand = {
        overall: clampBandScore(tb.overall, 6.5),
        minSub: clampBandScore(tb.minSub, 6.0)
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
      base.streak.latestSeenDate = parseDateKey(parsed.streak.latestSeenDate) ? parsed.streak.latestSeenDate : '';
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
            shieldProtected: Boolean(rec.shieldProtected),
            mockCheckinDone: Boolean(rec.mockCheckinDone)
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

    if (parsed.dailyWrongItems && typeof parsed.dailyWrongItems === 'object' && !Array.isArray(parsed.dailyWrongItems)) {
      Object.keys(parsed.dailyWrongItems).filter(parseDateKey).sort().slice(-7).forEach(function (dk) {
        const map = parsed.dailyWrongItems[dk];
        if (!map || typeof map !== 'object') return;
        const cleanMap = {};
        Object.keys(map).slice(0, 400).forEach(function (ik) {
          if (typeof ik === 'string' && ik) cleanMap[ik] = 1;
        });
        base.dailyWrongItems[dk] = cleanMap;
      });
    }

    if (parsed.dailyScaleCapByDate && typeof parsed.dailyScaleCapByDate === 'object' && !Array.isArray(parsed.dailyScaleCapByDate)) {
      Object.keys(parsed.dailyScaleCapByDate).filter(parseDateKey).sort().slice(-7).forEach(function (dk) {
        const v = Number(parsed.dailyScaleCapByDate[dk]);
        if (Number.isFinite(v)) base.dailyScaleCapByDate[dk] = Number(Math.max(0.15, Math.min(1.0, v)).toFixed(2));
      });
    }
    if (base.todayPlan && base.todayPlan.lockedBonusScaleCap != null) {
      const prevCap = base.dailyScaleCapByDate[base.todayPlan.date];
      base.dailyScaleCapByDate[base.todayPlan.date] = prevCap != null
        ? Math.min(prevCap, base.todayPlan.lockedBonusScaleCap)
        : base.todayPlan.lockedBonusScaleCap;
    }

    if (parsed.dailyReports && typeof parsed.dailyReports === 'object' && !Array.isArray(parsed.dailyReports)) {
      const keys = Object.keys(parsed.dailyReports).filter(parseDateKey).sort().slice(-30);
      keys.forEach(function (dk) {
        const rep = sanitizeDailyReport(parsed.dailyReports[dk], dk);
        if (rep) base.dailyReports[dk] = rep;
      });
    }

    // Seed latestSeenDate as the maximum valid observed date to prevent clock-rollback historical bonus farming
    const observedDates = [base.streak.latestSeenDate, base.streak.lastCheckinDate]
      .concat(Object.keys(base.streak.history || {}))
      .concat(base.todayPlan && base.todayPlan.date ? [base.todayPlan.date] : [])
      .concat(Object.keys(base.dailyReports || {}))
      .filter(parseDateKey);
    if (observedDates.length) {
      observedDates.sort();
      base.streak.latestSeenDate = observedDates[observedDates.length - 1];
    }

    return base;
  }

  function backupCorrupt(rawStr) {
    if (global.SpireEngine && typeof global.SpireEngine.backupCorruptStorage === 'function') {
      global.SpireEngine.backupCorruptStorage(STORAGE_KEY, rawStr);
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY + '_corrupt_backup', JSON.stringify({ backedUpAt: new Date().toISOString(), raw: String(rawStr || '').slice(0, 200000) }));
      notifyStorageError('自律打卡存档异常，已备份原始数据至独立备份键并安全恢复默认值。');
    } catch (e) {}
  }

  function loadState() {
    let raw = null;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        backupCorrupt(raw);
        return defaultState();
      }
      return sanitizeState(parsed);
    } catch (e) {
      if (raw) backupCorrupt(raw);
      return defaultState();
    }
  }

  function saveState(st) {
    try {
      st.version = SCHEMA_VERSION;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(st));
      return { ok: true };
    } catch (e) {
      // Notify before trimming archived reports/interruptions on quota pressure
      try {
        const compact = Object.assign({}, st);
        let trimmedNotes = [];
        if (Array.isArray(compact.interruptions) && compact.interruptions.length > 40) {
          trimmedNotes.push('中断日志保留最新 40 条');
          compact.interruptions = compact.interruptions.slice(0, 40);
        }
        if (compact.dailyReports && typeof compact.dailyReports === 'object') {
          const allKeys = Object.keys(compact.dailyReports).sort();
          if (allKeys.length > 7) {
            trimmedNotes.push('历史战报保留最新 7 天');
            const keepKeys = allKeys.slice(-7);
            const trimmed = {};
            keepKeys.forEach(function (k) { trimmed[k] = compact.dailyReports[k]; });
            compact.dailyReports = trimmed;
          }
        }
        if (trimmedNotes.length) {
          notifyStorageError('自律记录存储接近上限，正在精简旧归档（' + trimmedNotes.join('、') + '）以保住当前进度。');
        }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
        return { ok: true, compacted: true };
      } catch (e2) {
        notifyStorageError('自律与打卡数据写入失败（浏览器存储不可用或已满），本次打卡未结算，请先清理空间。');
        return { ok: false, error: (e2 && e2.message) || 'discipline_save_failed' };
      }
    }
  }

  /* ==================== Streak & Weekly Shield Evaluation ==================== */
  function evaluateStreak(todayOverride) {
    const todayStr = parseDateKey(todayOverride) ? todayOverride : formatDateKey(new Date());
    const st = loadState();
    const sk = st.streak;
    let mutated = false;

    // Clock rollback guard: never mutate streak or regress latestSeenDate when system clock moves backward!
    if (isClockRollback(st, todayStr)) {
      return getStreakSummary(todayStr, st);
    }
    if (touchLatestSeenDate(st, todayStr)) {
      mutated = true;
    }

    if (sk.lastCheckinDate && sk.lastCheckinDate !== todayStr) {
      const gap = diffDays(sk.lastCheckinDate, todayStr);
      // Clock rollback guard (gap < 0): never reset or corrupt streak when system clock moves backward!
      if (gap < 0) {
        return getStreakSummary(todayStr, st);
      }
      if (gap === 2) {
        // Missed exactly 1 day (yesterday) -> charge Shield to the MISSED DAY'S ISO week (NOT today's week!)
        const yesterdayDt = parseDateKey(todayStr);
        yesterdayDt.setDate(yesterdayDt.getDate() - 1);
        const yesterdayKey = formatDateKey(yesterdayDt);
        const missedWeek = getIsoWeekKey(yesterdayKey);
        const shieldAvailable = sk.shieldUsedWeek !== missedWeek;

        if (shieldAvailable && sk.currentDays > 0) {
          sk.shieldUsedWeek = missedWeek;
          sk.lastCheckinDate = yesterdayKey;
          sk.history[yesterdayKey] = Object.assign({
            mode: 'full', completedSegments: 0, totalSegments: 4,
            focusSec: 0, answered: 0, correct: 0, xpEarned: 0,
            checkedIn: false, shieldProtected: true
          }, sk.history[yesterdayKey] || {}, { shieldProtected: true });
          sk.shieldNoticeDate = todayStr;
          sk.shieldNoticeText = '昨日（' + yesterdayKey + '）已自动启用所在周「护签符」，为你保住了连续 ' + sk.currentDays + ' 天打卡！今天哪怕只练 10 分钟就能稳住节奏。';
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

    // Count checked-in days in current Monday..Sunday week; compute completion rate over ELAPSED days (Mon done = 100%, not 14%)
    const todayDt = parseDateKey(todayStr);
    const dayOfWeek = todayDt.getDay() || 7; // Mon=1..Sun=7
    let weekDone = 0;
    const weekDaysElapsed = dayOfWeek;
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
      weekRatePct: Math.min(100, Math.round((weekDone / Math.max(1, weekDaysElapsed)) * 100)),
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

  function getEffectiveScaleCap(st, dateStr, plan) {
    let cap = null;
    if (st && st.dailyScaleCapByDate && Number.isFinite(Number(st.dailyScaleCapByDate[dateStr]))) {
      cap = Number(st.dailyScaleCapByDate[dateStr]);
    }
    if (plan && plan.lockedBonusScaleCap != null && Number.isFinite(Number(plan.lockedBonusScaleCap))) {
      const pCap = Number(plan.lockedBonusScaleCap);
      cap = cap == null ? pCap : Math.min(cap, pCap);
    }
    return cap == null ? null : Number(Math.max(0.15, Math.min(1.0, cap)).toFixed(2));
  }

  function lockDayScaleCap(st, dateStr, scaleVal) {
    if (!st || !parseDateKey(dateStr)) return null;
    if (!st.dailyScaleCapByDate) st.dailyScaleCapByDate = {};
    const num = Number.isFinite(Number(scaleVal)) ? Number(Math.max(0.15, Math.min(1.0, Number(scaleVal))).toFixed(2)) : 1.0;
    const prev = getEffectiveScaleCap(st, dateStr, st.todayPlan && st.todayPlan.date === dateStr ? st.todayPlan : null);
    const nextCap = prev == null ? num : Math.min(prev, num);
    st.dailyScaleCapByDate[dateStr] = nextCap;
    if (st.todayPlan && st.todayPlan.date === dateStr) {
      st.todayPlan.lockedBonusScaleCap = nextCap;
    }
    return nextCap;
  }

  function saveWeeklySchedule(nextSchedule, todayOverride) {
    const todayStr = parseDateKey(todayOverride) ? todayOverride : formatDateKey(new Date());
    const todayWd = getWeekdayKey(todayStr);
    const st = loadState();
    const prevStartFirst = (st.weeklySchedule && st.weeklySchedule[todayWd] && st.weeklySchedule[todayWd].startFirst) || 'review';
    const cleaned = {};
    WEEKDAY_ORDER.forEach(function (k) {
      cleaned[k] = sanitizeDayConfig(nextSchedule && nextSchedule[k], k);
    });
    st.weeklySchedule = cleaned;

    const freshFull = buildPlanForDate(todayStr, 'full', st);
    // If today's plan hasn't started and has 0 progress, rebuild cleanly and refresh unlocked day cap
    if (st.todayPlan && st.todayPlan.date === todayStr && !st.todayPlan.started && st.todayPlan.answeredCount === 0 && (st.todayPlan.totalFocusSec || 0) === 0) {
      if (st.dailyScaleCapByDate) delete st.dailyScaleCapByDate[todayStr];
      if (st.todayPlan.mode === 'full') st.todayPlan = freshFull;
    } else if (st.todayPlan && st.todayPlan.date === todayStr) {
      // Mid-day edit on ANY started plan (full OR min10) MUST NEVER raise the locked daily bonusScale cap!
      const existingCap = getEffectiveScaleCap(st, todayStr, st.todayPlan);
      const baseCap = existingCap != null ? existingCap : (st.todayPlan.mode === 'full' ? (Number(st.todayPlan.bonusScale) || 1.0) : freshFull.bonusScale);
      const nextCap = lockDayScaleCap(st, todayStr, Math.min(baseCap, freshFull.bonusScale));
      if (st.todayPlan.mode === 'full' && !st.todayPlan.completed) {
        const prevScale = Number.isFinite(Number(st.todayPlan.bonusScale)) ? Number(st.todayPlan.bonusScale) : 1.0;
        if (nextCap < prevScale) {
          st.todayPlan.bonusScale = nextCap;
          st.todayPlan.bonusScaleReason = freshFull.bonusScaleReason;
        }
        const byId = {};
        freshFull.segments.forEach(function (s) { byId[s.id] = s; });
        st.todayPlan.segments.forEach(function (seg) {
          // Never mutate completed, partially answered, or partially done output segments (prevents mid-day outputKind softlock!)
          if (!seg.completed && seg.doneCount === 0 && !seg.writingDone && !seg.speakingDone && byId[seg.id]) {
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
        const newStartFirst = cleaned[todayWd] && cleaned[todayWd].startFirst;
        if (newStartFirst && newStartFirst !== prevStartFirst && st.todayPlan.pomoState !== 'rest') {
          const targetIdx = st.todayPlan.segments.findIndex(function (s) { return s.id === newStartFirst && !s.completed; });
          if (targetIdx >= 0 && targetIdx !== st.todayPlan.activeSegmentIndex) {
            st.todayPlan.activeSegmentIndex = targetIdx;
            st.todayPlan.activeQuestionSnapshot = null;
          }
        }
      }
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
        downgradedFromFull: false,
        bonusScale: 0.4,
        lockedBonusScaleCap: null,
        bonusScaleReason: '',
        segments: [{
          id: 'min10',
          label: '10 分钟无痛起步',
          subtitle: due.total > 0 ? ('优先复盘到期错题/错词 + 听读热身（共 4 题，有效专注满 8 分钟即不断签）') : '听力填空 + 阅读 T/F/NG 轻量启动（共 4 题，有效专注满 8 分钟即不断签）',
          targetMinutes: 10,
          targetCount: 4,
          doneCount: 0,
          completed: false,
          focus: 'mixed',
          outputKind: 'writing',
          writingDone: false,
          speakingDone: false,
          promptId: '',
          draftText: '',
          checkedRubric: [],
          elapsedSec: 0,
          note: '先开始 10 分钟，状态来了随时可一键升级为完整修行'
        }],
        activeSegmentIndex: 0,
        started: false,
        completed: false,
        fastRushPending: false,
        lowAccuracyPending: false,
        fastRushHeldXp: 0,
        fastRushHeldApplied: false,
        mockCheckinClaimed: false,
        bonusClaimedRatio: 0,
        totalFocusSec: 0,
        answeredCount: 0,
        correctCount: 0,
        xpEarnedToday: 0,
        pomoFocusSec: 0,
        pomoCyclesDone: 0,
        pomoState: 'focus',
        restStartedAt: 0,
        restEndAt: 0,
        activeQuestionSnapshot: null,
        updatedAt: new Date().toISOString()
      };
    }

    const bonusPolicy = getPlanBonusPolicy(dayCfg);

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
      // Place user's preferred starting segment at index 0 while preserving the relative order of remaining segments
      if (dayCfg.startFirst && segments.length > 1) {
        const prefIdx = segments.findIndex(function (s) { return s.id === dayCfg.startFirst; });
        if (prefIdx > 0) {
          const picked = segments.splice(prefIdx, 1)[0];
          segments.unshift(picked);
        }
      }
    }

    return {
      date: dateStr,
      weekday: wd,
      mode: 'full',
      upgradedFromMin10: false,
      downgradedFromFull: false,
      bonusScale: bonusPolicy.bonusRatio,
      lockedBonusScaleCap: null,
      bonusScaleReason: bonusPolicy.reason,
      segments: segments,
      activeSegmentIndex: 0,
      started: false,
      completed: false,
      fastRushPending: false,
      lowAccuracyPending: false,
      fastRushHeldXp: 0,
      fastRushHeldApplied: false,
      mockCheckinClaimed: false,
      bonusClaimedRatio: 0,
      totalFocusSec: 0,
      answeredCount: 0,
      correctCount: 0,
      xpEarnedToday: 0,
      pomoFocusSec: 0,
      pomoCyclesDone: 0,
      pomoState: 'focus',
      restStartedAt: 0,
      restEndAt: 0,
      activeQuestionSnapshot: null,
      updatedAt: new Date().toISOString()
    };
  }

  function getOrCreateTodayPlan(modeOverride, todayOverride) {
    const todayStr = parseDateKey(todayOverride) ? todayOverride : formatDateKey(new Date());
    const st = loadState();

    // Never overwrite a newer plan with an older date (protects against cross-midnight stale callers & clock rollback!)
    if (st.todayPlan && st.todayPlan.date > todayStr) {
      return st.todayPlan;
    }

    // If existing plan is for today:
    if (st.todayPlan && st.todayPlan.date === todayStr) {
      // Allow switching between full & min10 ONLY if user hasn't started yet
      if (modeOverride && modeOverride !== st.todayPlan.mode && !st.todayPlan.started && st.todayPlan.answeredCount === 0) {
        st.todayPlan = buildPlanForDate(todayStr, modeOverride, st);
        saveState(st);
      }
      return st.todayPlan;
    }

    // Clock rollback with no existing plan for that past date: do NOT persist a new historical plan for bonus farming!
    if (isClockRollback(st, todayStr)) {
      return st.todayPlan || Object.assign(buildPlanForDate(todayStr, modeOverride || 'full', st), { clockRollbackBlocked: true });
    }

    // New day: evaluate streak rollover first, then build fresh plan from user's weekday schedule
    evaluateStreak(todayStr);
    const freshSt = loadState();
    touchLatestSeenDate(freshSt, todayStr);
    freshSt.todayPlan = buildPlanForDate(todayStr, modeOverride || 'full', freshSt);
    saveState(freshSt);
    return freshSt.todayPlan;
  }

  function upgradeMin10ToFull(todayOverride) {
    const todayStr = parseDateKey(todayOverride) ? todayOverride : formatDateKey(new Date());
    evaluateStreak(todayStr);
    const st = loadState();
    const cur = st.todayPlan;
    if (!cur || cur.date !== todayStr || cur.mode !== 'min10') {
      return getOrCreateTodayPlan('full', todayStr);
    }
    const full = buildPlanForDate(todayStr, 'full', st);
    // Carry original day bonusScale ceiling across downgrade -> edit -> upgrade -> downgrade so bonusScale can NEVER be laundered upward!
    const existingCap = getEffectiveScaleCap(st, todayStr, cur);
    let cap = existingCap;
    if (cur.downgradedFromFull) {
      const fromMinScale = Number.isFinite(Number(cur.bonusScale)) ? Number(cur.bonusScale) : 0.4;
      cap = cap == null ? fromMinScale : Math.min(cap, fromMinScale);
    }
    const finalScale = cap != null ? Number(Math.min(full.bonusScale, cap).toFixed(2)) : full.bonusScale;
    full.bonusScale = finalScale;
    full.lockedBonusScaleCap = finalScale;
    if (cap != null && finalScale < 1.0 && !full.bonusScaleReason) {
      full.bonusScaleReason = '当日初始计划奖金上限已锁定为 ×' + finalScale + '（+' + Math.round(60 * finalScale) + ' 修为），升降级或改计划不可抬高奖金';
    }
    full.upgradedFromMin10 = true;
    full.downgradedFromFull = Boolean(cur.downgradedFromFull);
    full.started = true;
    full.bonusClaimedRatio = cur.bonusClaimedRatio || 0;
    full.fastRushPending = Boolean(cur.fastRushPending);
    full.lowAccuracyPending = Boolean(cur.lowAccuracyPending);
    full.fastRushHeldXp = cur.fastRushHeldXp || 0;
    full.fastRushHeldApplied = Boolean(cur.fastRushHeldApplied);
    full.totalFocusSec = cur.totalFocusSec || 0;
    full.answeredCount = cur.answeredCount || 0;
    full.correctCount = cur.correctCount || 0;
    full.xpEarnedToday = cur.xpEarnedToday || 0;
    full.pomoFocusSec = cur.pomoFocusSec || 0;
    full.pomoCyclesDone = cur.pomoCyclesDone || 0;
    full.pomoState = cur.pomoState;
    full.restStartedAt = cur.restStartedAt || 0;
    full.restEndAt = cur.restEndAt || 0;
    full.activeQuestionSnapshot = cur.activeQuestionSnapshot || null;
    // Credit the questions already completed in min10 into the review segment (wherever ordered) if present
    const revIdx = full.segments.findIndex(function (s) { return s.id === 'review'; });
    if (revIdx >= 0 && cur.answeredCount > 0) {
      full.segments[revIdx].doneCount = Math.min(full.segments[revIdx].targetCount, cur.answeredCount);
      if (full.segments[revIdx].doneCount >= full.segments[revIdx].targetCount) {
        full.segments[revIdx].completed = true;
        if (full.activeSegmentIndex === revIdx) {
          const nextIdx = full.segments.findIndex(function (s) { return !s.completed; });
          if (nextIdx >= 0) full.activeSegmentIndex = nextIdx;
        }
      }
    }
    st.todayPlan = full;
    lockDayScaleCap(st, todayStr, finalScale);
    saveState(st);
    return full;
  }

  function downgradeFullToMin10(todayOverride) {
    const todayStr = parseDateKey(todayOverride) ? todayOverride : formatDateKey(new Date());
    evaluateStreak(todayStr);
    const st = loadState();
    const cur = st.todayPlan;
    if (!cur || cur.date !== todayStr) return { ok: false, error: '无进行中的今日计划' };
    if (cur.completed) return { ok: false, error: '今日计划已打卡完成，无需降级' };
    if (cur.mode === 'min10') return { ok: true, plan: cur, bonusXp: 0, restoredHeldXp: 0, planCompleted: false };
    if (cur.segments.some(function (s) { return s.id === 'mock'; })) {
      return { ok: false, error: '模考日不支持降级为 10 分钟模式，可选择半程速测模考' };
    }

    const totalTargetBefore = Math.max(1, cur.segments.reduce(function (sum, s) { return sum + (s.targetCount || 1); }, 0));
    const totalDoneBefore = cur.segments.reduce(function (sum, s) { return sum + (s.doneCount || 0); }, 0);
    const origScale = Number.isFinite(Number(cur.bonusScale)) ? Number(cur.bonusScale) : 1.0;
    const lockedCap = lockDayScaleCap(st, todayStr, origScale);
    const ceiling = lockedCap != null ? Math.min(origScale, lockedCap) : origScale;
    const minPlan = buildPlanForDate(todayStr, 'min10', st);
    minPlan.started = true;
    minPlan.downgradedFromFull = true;
    minPlan.lockedBonusScaleCap = ceiling;
    minPlan.totalFocusSec = cur.totalFocusSec || 0;
    minPlan.answeredCount = cur.answeredCount || 0;
    minPlan.correctCount = cur.correctCount || 0;
    minPlan.xpEarnedToday = cur.xpEarnedToday || 0;
    minPlan.pomoFocusSec = cur.pomoFocusSec || 0;
    minPlan.pomoCyclesDone = cur.pomoCyclesDone || 0;
    minPlan.pomoState = cur.pomoState;
    minPlan.restStartedAt = cur.restStartedAt || 0;
    minPlan.restEndAt = cur.restEndAt || 0;
    minPlan.bonusClaimedRatio = cur.bonusClaimedRatio || 0;
    minPlan.fastRushPending = Boolean(cur.fastRushPending);
    minPlan.lowAccuracyPending = Boolean(cur.lowAccuracyPending);
    minPlan.fastRushHeldXp = cur.fastRushHeldXp || 0;
    minPlan.fastRushHeldApplied = Boolean(cur.fastRushHeldApplied);
    minPlan.activeQuestionSnapshot = cur.activeQuestionSnapshot || null;

    if (cur.answeredCount > 0) {
      const doneRatio = totalDoneBefore / totalTargetBefore;
      // Downgrade scale MUST NEVER exceed original plan's locked ceiling!
      minPlan.bonusScale = Number(Math.min(ceiling, Math.max(0.4, Math.min(0.85, doneRatio))).toFixed(2));
      minPlan.segments[0].doneCount = Math.min(minPlan.segments[0].targetCount, cur.answeredCount);
      if (minPlan.segments[0].doneCount >= minPlan.segments[0].targetCount) {
        minPlan.segments[0].completed = true;
      }
    } else {
      minPlan.bonusScale = Number(Math.min(ceiling, 0.4).toFixed(2));
    }

    st.todayPlan = minPlan;
    const fin = finalizeCheckinIfComplete(st, todayStr);
    minPlan.updatedAt = new Date().toISOString();
    const saveRes = saveState(st);
    return {
      ok: saveRes.ok,
      plan: minPlan,
      bonusXp: saveRes.ok ? (fin.bonusXp || 0) : 0,
      restoredHeldXp: saveRes.ok ? (fin.restoredHeldXp || 0) : 0,
      planCompleted: saveRes.ok && Boolean(fin.newlyCompleted),
      fastRushPending: Boolean(fin.fastRushPending),
      lowAccuracyPending: Boolean(fin.lowAccuracyPending),
      report: fin.report || null
    };
  }

  function saveActiveQuestionSnapshot(snap, todayOverride) {
    const todayStr = parseDateKey(todayOverride) ? todayOverride : formatDateKey(new Date());
    const st = loadState();
    if (!st.todayPlan || st.todayPlan.date !== todayStr) return { ok: false };
    st.todayPlan.activeQuestionSnapshot = sanitizeActiveQuestionSnapshot(snap);
    st.todayPlan.updatedAt = new Date().toISOString();
    return saveState(st);
  }

  function clearActiveQuestionSnapshot(todayOverride) {
    const todayStr = parseDateKey(todayOverride) ? todayOverride : formatDateKey(new Date());
    const st = loadState();
    if (!st.todayPlan || st.todayPlan.date !== todayStr) return { ok: false };
    st.todayPlan.activeQuestionSnapshot = null;
    return saveState(st);
  }

  function selectActiveSegment(target, todayOverride) {
    const todayStr = parseDateKey(todayOverride) ? todayOverride : formatDateKey(new Date());
    const stPre = loadState();
    if (!stPre.todayPlan || stPre.todayPlan.date !== todayStr) {
      getOrCreateTodayPlan('full', todayStr);
    }
    const st = loadState();
    const plan = st.todayPlan;
    if (!plan || plan.date !== todayStr) return { ok: false, error: '当前无今日计划' };
    if (plan.completed) return { ok: false, error: '今日计划已打卡完成，无需切换段落' };
    if (plan.pomoState === 'rest') return { ok: false, error: '5 分钟强制呼吸休息进行中，休息结束后即可切换段落' };
    if (!Array.isArray(plan.segments) || plan.segments.length <= 1) {
      return { ok: false, error: '当前模式为单段任务，无需切换' };
    }

    let idx = -1;
    if (typeof target === 'number' && Number.isInteger(target)) {
      idx = target;
    } else if (typeof target === 'string' && target.trim()) {
      const asNum = Number(target);
      if (Number.isInteger(asNum) && String(asNum) === target.trim()) {
        idx = asNum;
      } else {
        idx = plan.segments.findIndex(function (s) { return s.id === target.trim(); });
      }
    }
    if (idx < 0 || idx >= plan.segments.length) return { ok: false, error: '未找到目标学习段落' };
    const seg = plan.segments[idx];
    if (seg.completed) return { ok: false, error: '该项今日已完成，请选择其他未完成段落' };

    const changed = plan.activeSegmentIndex !== idx;
    if (changed) {
      plan.activeSegmentIndex = idx;
      plan.activeQuestionSnapshot = null;
      plan.updatedAt = new Date().toISOString();
      const saveRes = saveState(st);
      if (!saveRes.ok) return { ok: false, error: '本地存储写入失败，请稍后重试' };
    }
    return { ok: true, changed: changed, plan: plan, segment: seg };
  }

  function markTodayPlanStarted(modeOverride, todayOverride) {
    const todayStr = parseDateKey(todayOverride) ? todayOverride : formatDateKey(new Date());
    evaluateStreak(todayStr);
    const plan = getOrCreateTodayPlan(modeOverride, todayStr);
    const st = loadState();
    if (st.todayPlan && st.todayPlan.date > todayStr) return st.todayPlan;
    if (isClockRollback(st, todayStr)) return plan;
    if (!st.todayPlan || st.todayPlan.date !== todayStr) st.todayPlan = plan;
    st.todayPlan.started = true;
    // Lock the day's bonusScale ceiling upon start (for min10, ceiling = today's initial full schedule ratio!)
    const dayPol = getPlanBonusPolicy(st.weeklySchedule[getWeekdayKey(todayStr)]);
    lockDayScaleCap(st, todayStr, st.todayPlan.mode === 'full' ? st.todayPlan.bonusScale : dayPol.bonusRatio);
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
    // Clock rollback gate: rolling clock back to past dates can NEVER farm historical item XP!
    if (isClockRollback(st, todayStr)) {
      return { factor: 0, countsForDaily: false, duplicateToday: false, clockRollbackBlocked: true, reason: '系统日期回拨至历史日期，不发放历史修为' };
    }
    // Trimmed historical window guard: reject dates older than the 7-day retained dailyEarnedItems window so trimmed keys cannot be re-claimed!
    const earnedDates = Object.keys(st.dailyEarnedItems || {}).filter(parseDateKey).sort();
    if (earnedDates.length >= 7 && todayStr < earnedDates[0]) {
      return { factor: 0, countsForDaily: false, duplicateToday: true, reason: '历史日期记录已归档裁剪，不重复发奖' };
    }
    const earnedToday = (st.dailyEarnedItems && st.dailyEarnedItems[todayStr]) || {};
    const wrongToday = (st.dailyWrongItems && st.dailyWrongItems[todayStr]) || {};

    if (info.alreadyMastered) {
      return { factor: 0, countsForDaily: false, duplicateToday: false, reason: '已掌握项重复练习不重复发修为' };
    }
    if (info.usedAiReroll) {
      return { factor: 0, countsForDaily: false, duplicateToday: false, reason: 'AI 换题重刷不计修为与任务进度' };
    }

    // Wrong answers NEVER consume the same-day reward slot; record into dailyWrongItems so retrying right later still counts (at 0.5x XP)
    if (info.correct === false) {
      const alreadyEarnedRight = Boolean(itemKey && earnedToday[itemKey]);
      if (info.commit && itemKey && !alreadyEarnedRight) {
        if (!st.dailyWrongItems) st.dailyWrongItems = {};
        if (!st.dailyWrongItems[todayStr]) st.dailyWrongItems[todayStr] = {};
        st.dailyWrongItems[todayStr][itemKey] = 1;
        saveState(st);
      }
      return {
        factor: 0,
        countsForDaily: !alreadyEarnedRight,
        duplicateToday: alreadyEarnedRight,
        reason: ''
      };
    }

    if (itemKey && earnedToday[itemKey]) {
      return { factor: 0, countsForDaily: false, duplicateToday: true, reason: '今日已获该题修为（同题同日不重复发奖）' };
    }

    let factor = 1.0;
    const assists = [];
    if (itemKey && wrongToday[itemKey]) {
      factor *= 0.5;
      assists.push('错后重做');
    }
    if (info.usedHint) { factor *= 0.5; assists.push('提示'); }
    if (info.revealedTranscript) { factor *= 0.5; assists.push('原文'); }
    if (info.usedSlow) { factor *= 0.5; assists.push('慢放'); }
    if (assists.length) factor = Math.max(0.25, factor);

    // Record item as rewarded today if caller confirms this correct attempt is being committed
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
      // Cap restEndAt to at most POMO_REST_SEC ahead of nowMs to prevent clock-skew softlocks
      if ((plan.restEndAt || 0) - nowMs > POMO_REST_SEC * 1000) {
        plan.restEndAt = nowMs + POMO_REST_SEC * 1000;
        plan.restStartedAt = nowMs;
        saveState(st);
      }
      const remMs = Math.max(0, (plan.restEndAt || 0) - nowMs);
      if (remMs <= 0) {
        plan.pomoState = 'focus';
        plan.pomoFocusSec = 0;
        plan.restStartedAt = 0;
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

    // If user previously finished questions too fast (fastRushPending), check if duration gate is now met!
    if (plan.fastRushPending && add > 0) {
      const fin = finalizeCheckinIfComplete(st, todayStr);
      if (fin.newlyCompleted) {
        plan.updatedAt = new Date().toISOString();
        const sr = saveState(st);
        return {
          state: 'checkin_unlocked',
          checkinUnlocked: sr.ok,
          bonusXp: sr.ok ? (fin.bonusXp || 0) : 0,
          restoredHeldXp: sr.ok ? (fin.restoredHeldXp || 0) : 0,
          report: fin.report || null,
          plan: plan
        };
      }
    }

    if (plan.pomoFocusSec >= POMO_FOCUS_SEC) {
      plan.pomoState = 'rest';
      plan.pomoFocusSec = POMO_FOCUS_SEC;
      plan.pomoCyclesDone = (plan.pomoCyclesDone || 0) + 1;
      plan.restStartedAt = nowMs;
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
  function adjustEngineCultivationXp(delta) {
    const d = Math.round(Number(delta) || 0);
    if (!d || !global.SpireEngine || !global.SpireEngine.loadMeta) return;
    try {
      const meta = global.SpireEngine.loadMeta();
      meta.cultivationXp = Math.max(0, (meta.cultivationXp || 0) + d);
      global.SpireEngine.saveMeta(meta);
    } catch (e) {}
  }

  function getMinFocusThresholdSec(plan) {
    if (!plan) return MIN_FULL_FOCUS_SEC;
    if (plan.segments && plan.segments.some(function (s) { return s.id === 'mock'; })) return 0;
    return plan.mode === 'min10' ? MIN_MIN10_FOCUS_SEC : MIN_FULL_FOCUS_SEC;
  }

  function finalizeCheckinIfComplete(st, todayStr) {
    const plan = st.todayPlan;
    if (!plan || !plan.segments.every(function (s) { return s.completed; })) {
      return { newlyCompleted: false, bonusXp: 0, restoredHeldXp: 0, checkedIn: false };
    }

    // Clock rollback gate: rolling clock back to past dates can NEVER farm historical check-in bonuses!
    if (isClockRollback(st, todayStr) || (st.streak.lastCheckinDate && diffDays(st.streak.lastCheckinDate, todayStr) < 0)) {
      plan.completed = false;
      return { newlyCompleted: false, clockRollbackBlocked: true, bonusXp: 0, restoredHeldXp: 0, checkedIn: false };
    }

    // Minimum accuracy gate: blocks all-wrong + idle-timer check-in farming!
    const isMockPlan = plan.segments.some(function (s) { return s.id === 'mock'; });
    const minAcc = isMockPlan ? 0.25 : 0.4;
    if ((plan.answeredCount || 0) >= 3 && ((plan.correctCount || 0) / plan.answeredCount) < minAcc) {
      plan.completed = false;
      plan.lowAccuracyPending = true;
      return {
        newlyCompleted: false,
        lowAccuracyPending: true,
        accuracyPct: Math.round(((plan.correctCount || 0) / plan.answeredCount) * 100),
        requiredAccuracyPct: Math.round(minAcc * 100),
        bonusXp: 0,
        restoredHeldXp: 0,
        checkedIn: false
      };
    }
    plan.lowAccuracyPending = false;

    // Enforce minimum effective focus duration (Full >= 35 min, min10 >= 8 min); fast-rushing retains 50% question XP & skips check-in!
    const minReqSec = getMinFocusThresholdSec(plan);
    if (minReqSec > 0 && (plan.totalFocusSec || 0) < minReqSec) {
      plan.completed = false;
      plan.fastRushPending = true;
      let heldNow = 0;
      if (!plan.fastRushHeldApplied && (plan.xpEarnedToday || 0) > 0) {
        heldNow = Math.floor(plan.xpEarnedToday * 0.5);
        plan.fastRushHeldXp = heldNow;
        plan.fastRushHeldApplied = true;
        plan.xpEarnedToday = Math.max(0, plan.xpEarnedToday - heldNow);
        if (heldNow > 0) adjustEngineCultivationXp(-heldNow);
      }
      return {
        newlyCompleted: false,
        fastRushPending: true,
        requiredSec: minReqSec,
        remainingSec: Math.max(0, minReqSec - (plan.totalFocusSec || 0)),
        heldXp: heldNow,
        bonusXp: 0,
        restoredHeldXp: 0,
        checkedIn: false
      };
    }

    let restoredHeldXp = 0;
    if (plan.fastRushPending && (plan.fastRushHeldXp || 0) > 0) {
      restoredHeldXp = plan.fastRushHeldXp;
      plan.xpEarnedToday = (plan.xpEarnedToday || 0) + restoredHeldXp;
      plan.fastRushHeldXp = 0;
    }
    plan.fastRushPending = false;
    plan.completed = true;
    plan.activeQuestionSnapshot = null;

    const sk = st.streak;
    touchLatestSeenDate(st, todayStr);
    const alreadyCheckedToday = Boolean(sk.history[todayStr] && sk.history[todayStr].checkedIn);
    if (!alreadyCheckedToday) {
      const gap = sk.lastCheckinDate ? diffDays(sk.lastCheckinDate, todayStr) : 999;
      sk.currentDays = (gap === 1) ? (sk.currentDays + 1) : 1;
      sk.lastCheckinDate = todayStr;
      if (sk.currentDays > sk.bestDays) sk.bestDays = sk.currentDays;
    }

    // Proportional completion bonus: respects downgraded bonusScale floor 0.15 (never jumps 0.15 -> 0.40!), idempotent via bonusClaimedRatio
    const FULL_COMPLETION_XP = 60;
    const targetRatio = plan.mode === 'min10'
      ? Math.max(0.15, Math.min(0.85, Number(plan.bonusScale) || 0.4))
      : Math.max(0.15, Math.min(1.0, Number(plan.bonusScale) || 1.0));
    const deltaRatio = Math.max(0, targetRatio - (Number(plan.bonusClaimedRatio) || 0));
    const bonusXp = Math.round(FULL_COMPLETION_XP * deltaRatio);
    if (deltaRatio > 0) {
      plan.bonusClaimedRatio = targetRatio;
      plan.xpEarnedToday = (plan.xpEarnedToday || 0) + bonusXp;
    }

    const doneSegs = plan.segments.filter(function (s) { return s.completed; }).length;
    sk.history[todayStr] = Object.assign({}, sk.history[todayStr] || {}, {
      mode: plan.mode,
      completedSegments: doneSegs,
      totalSegments: plan.segments.length,
      focusSec: plan.totalFocusSec,
      answered: plan.answeredCount,
      correct: plan.correctCount,
      xpEarned: plan.xpEarnedToday,
      checkedIn: true,
      shieldProtected: false
    });

    const report = computeDailyReport(todayStr, st);
    st.dailyReports[todayStr] = report;
    return { newlyCompleted: true, bonusXp: bonusXp, restoredHeldXp: restoredHeldXp, checkedIn: true, report: report };
  }

  function recordDailyStepProgress(opts) {
    const info = opts || {};
    const todayStr = parseDateKey(info.date) ? info.date : formatDateKey(new Date());
    evaluateStreak(todayStr);
    const st = loadState();
    const plan = st.todayPlan;
    if (!plan || plan.date !== todayStr || plan.completed || isClockRollback(st, todayStr)) {
      return { ok: false, plan: plan };
    }

    const seg = plan.segments[plan.activeSegmentIndex];
    if (!seg) return { ok: false, plan: plan };

    plan.started = true;
    plan.activeQuestionSnapshot = null;
    const dayPolStep = getPlanBonusPolicy(st.weeklySchedule[getWeekdayKey(todayStr)]);
    lockDayScaleCap(st, todayStr, plan.mode === 'full' ? plan.bonusScale : dayPolStep.bonusRatio);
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
      planCompleted: saveRes.ok && Boolean(fin.newlyCompleted),
      fastRushPending: Boolean(fin.fastRushPending),
      fastRushRemainingSec: fin.remainingSec || 0,
      lowAccuracyPending: Boolean(fin.lowAccuracyPending),
      accuracyPct: fin.accuracyPct,
      clockRollbackBlocked: Boolean(fin.clockRollbackBlocked),
      bonusXp: saveRes.ok ? (fin.bonusXp || 0) : 0,
      restoredHeldXp: saveRes.ok ? (fin.restoredHeldXp || 0) : 0,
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
    evaluateStreak(todayStr);
    const st = loadState();
    const plan = st.todayPlan;
    if (!plan || plan.date !== todayStr) return { ok: false, error: '无进行中的今日计划' };
    const seg = plan.segments[plan.activeSegmentIndex];
    if (!seg || seg.id !== 'output') return { ok: false, error: '当前不在写/口输出段' };
    if (seg.completed || (seg.outputKind === 'both' && seg.speakingDone)) {
      return { ok: false, alreadyCompleted: true, error: '本段口语/输出今日已完成，不重复计分。' };
    }

    const cleanDraft = String(draftText || '').trim();
    const nonSpaceChars = cleanDraft.replace(/\s+/g, '').length;
    const checks = Array.isArray(checkedRubric) ? Array.from(new Set(checkedRubric.filter(function (x) { return Number.isInteger(x) && x >= 0 && x < 8; }))) : [];
    const wordCount = cleanDraft ? cleanDraft.split(/\s+/).filter(Boolean).length : 0;

    if (seg.outputKind === 'writing') {
      return { ok: false, error: '写作段必须经过「限时初稿 → 四项批改 → 强制重写」闭环方可完成！' };
    }

    // Speaking (and the speaking half of 'both'): require >= 80 chars outline + ALL rubric checklist items checked!
    const speakPrompt = getOutputPrompt('speaking', seg.outputKind === 'speaking' ? seg.promptId : '', todayStr);
    const requiredChecks = (speakPrompt && Array.isArray(speakPrompt.checklist) && speakPrompt.checklist.length) ? speakPrompt.checklist.length : 4;
    if (nonSpaceChars < 80) {
      return { ok: false, error: '口语提纲与复盘要点至少写满 80 字（当前 ' + nonSpaceChars + ' 字），避免空点打卡。' };
    }
    if (checks.length < requiredChecks) {
      return { ok: false, error: '请完成并勾选全部 ' + requiredChecks + ' 项口语 6.5 分自检清单（当前已勾选 ' + checks.length + '/' + requiredChecks + ' 项）。' };
    }

    seg.draftText = cleanDraft.slice(0, 8000);
    seg.checkedRubric = checks;
    seg.speakingDone = true;

    // Single-state anti-farm reward evaluation (NO stale-state overwrite!)
    const rewardKey = 'output_speaking:' + (speakPrompt ? speakPrompt.id : seg.id) + ':' + todayStr;
    const rewardCheck = evaluateReward({ itemKey: rewardKey, date: todayStr, commit: false });
    const grantedOutputXp = Math.round(22 * rewardCheck.factor);
    if (!st.dailyEarnedItems[todayStr]) st.dailyEarnedItems[todayStr] = {};
    st.dailyEarnedItems[todayStr][rewardKey] = 1;

    plan.xpEarnedToday = (plan.xpEarnedToday || 0) + grantedOutputXp;
    plan.answeredCount = (plan.answeredCount || 0) + 1;
    plan.correctCount = (plan.correctCount || 0) + 1;

    // For 'both', require BOTH writingDone AND speakingDone before marking the whole output segment complete!
    const segFinished = seg.outputKind === 'both' ? Boolean(seg.writingDone && seg.speakingDone) : true;
    if (segFinished) {
      seg.doneCount = seg.targetCount;
      seg.completed = true;
      const nextIdx = plan.segments.findIndex(function (s) { return !s.completed; });
      if (nextIdx >= 0) plan.activeSegmentIndex = nextIdx;
    }

    const fin = segFinished ? finalizeCheckinIfComplete(st, todayStr) : { newlyCompleted: false, bonusXp: 0, restoredHeldXp: 0, report: null };
    plan.updatedAt = new Date().toISOString();
    const saveRes = saveState(st);
    return {
      ok: saveRes.ok,
      error: saveRes.ok ? '' : '本地存储写入失败，请先清理浏览器空间后重试。',
      speakingDone: true,
      needsWriting: seg.outputKind === 'both' && !seg.writingDone,
      outputXp: saveRes.ok ? grantedOutputXp : 0,
      bonusXp: saveRes.ok ? (fin.bonusXp || 0) : 0,
      restoredHeldXp: saveRes.ok ? (fin.restoredHeldXp || 0) : 0,
      planCompleted: saveRes.ok && Boolean(fin.newlyCompleted),
      fastRushPending: Boolean(fin.fastRushPending),
      fastRushRemainingSec: fin.remainingSec || 0,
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
          // Always compare using local calendar date (never UTC slice which drifts across midnight in UTC+8!)
          const logLocalDay = r.ts ? formatDateKey(new Date(r.ts)) : '';
          if (logLocalDay !== todayStr) return;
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
    const focusMin = Math.floor(((plan ? plan.totalFocusSec : 0) || 0) / 60);

    const topErrors = Object.keys(tagCounts).map(function (k) {
      return { label: k, count: tagCounts[k] };
    }).sort(function (a, b) { return b.count - a.count; }).slice(0, 3);

    // Concrete gap to 6.5 overall & >= 6.0 all subskills (do NOT confuse offline writing estimate with official profile!)
    let wNum = st.profile.currentBand.writing;
    let writingOfflineEstimate = null;
    try {
      if (global.SpireWriting && global.SpireWriting.getSummary) {
        const ws = global.SpireWriting.getSummary();
        if (ws && ws.latestSource === 'ai' && typeof ws.latestBand === 'number') {
          wNum = ws.latestBand;
        } else if (ws && ws.latestSource === 'local_fallback' && typeof ws.latestBand === 'number') {
          writingOfflineEstimate = ws.latestBand;
        }
      }
    } catch (e) {}
    const gaps = [];
    if (lNum < 6.0) gaps.push('听力还差约 +' + (6.0 - lNum).toFixed(1) + ' 分达 6.0 小分线');
    if (rNum < 6.0) gaps.push('阅读还差约 +' + (6.0 - rNum).toFixed(1) + ' 分达 6.0 小分线');
    if (wNum < 6.0) {
      gaps.push('写作基线 ' + wNum.toFixed(1) + (writingOfflineEstimate != null ? ('（最近离线估算 ' + writingOfflineEstimate.toFixed(1) + '，封顶 6.0）') : '') + ' → 需坚持“限时+强制重写”冲 6.0');
    }
    const avgEst = (lNum + rNum + wNum + st.profile.currentBand.speaking) / 4;
    if (avgEst < 6.5) gaps.push('总分距离 6.5 约差 ' + (6.5 - avgEst).toFixed(1) + ' 分');

    return {
      date: todayStr,
      weekdayLabel: WEEKDAY_LABELS[getWeekdayKey(todayStr)],
      mode: plan ? plan.mode : 'full',
      completed: Boolean(plan && plan.completed),
      fastRushPending: Boolean(plan && plan.fastRushPending),
      lowAccuracyPending: Boolean(plan && plan.lowAccuracyPending),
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
      weekDaysElapsed: streak.weekDaysElapsed,
      weekRatePct: streak.weekRatePct,
      listeningBand: listeningBand,
      readingBand: readingBand,
      writingOfflineEstimate: writingOfflineEstimate,
      goalGapText: gaps.length ? gaps.join('；') : '四项已逼近目标线，继续稳住考场配速！'
    };
  }

  function formatDailyReportText(rep) {
    const r = rep || computeDailyReport();
    const statusLabel = !r.completed
      ? (r.fastRushPending ? '今日题量已完但有效专注时长未达标（尚未打卡）' : '今日修行进行中（尚未打卡）')
      : (r.mode === 'min10' ? '10 分钟起步打卡 ✓' : '今日完整修行打卡 ✓');
    const errText = r.topErrors && r.topErrors.length
      ? r.topErrors.map(function (e) { return e.label + '(' + e.count + '次)'; }).join('、')
      : '暂无标注错因';
    return [
      '【词境飞升 · 雅思自律战报】' + r.date + '（' + r.weekdayLabel + '）',
      '打卡状态：' + statusLabel + '（进度 ' + r.completedSegments + '/' + r.totalSegments + ' 段）',
      '专注时长：' + r.focusMin + ' 分钟 · 有效作答：' + r.answered + ' 题（正确率 ' + r.accuracyPct + '%）',
      '错因聚焦：' + errText,
      '连续打卡：第 ' + r.streakDays + ' 天（本周已过 ' + (r.weekDaysElapsed || 7) + ' 天完成 ' + r.weekDone + ' 天，完成率 ' + r.weekRatePct + '%）',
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
    // Validate draft date strictly against real wall-clock local today (optional nowDate only for deterministic unit tests)
    const realToday = parseDateKey(o.nowDate) ? o.nowDate : formatDateKey(new Date());
    const draftDate = parseDateKey(o.date) ? o.date : realToday;

    // ALL guards run BEFORE evaluateStreak() or ANY mutation to streak/profile/XP/storage!
    if (draftDate !== realToday) {
      const gapD = diffDays(draftDate, realToday);
      return {
        ok: false,
        crossMidnightBlocked: gapD === 1,
        clockRollbackBlocked: gapD > 1 || gapD < 0,
        error: '当前作文日期（' + draftDate + '）与今日（' + realToday + '）不一致，请新建今日草稿后再提交写作打卡',
        writingXp: 0, bonusXp: 0, restoredHeldXp: 0, planCompleted: false
      };
    }

    const preSt = loadState();
    const prePlan = preSt.todayPlan;
    if (prePlan && prePlan.date > realToday) {
      const gapD = diffDays(realToday, prePlan.date);
      return {
        ok: false,
        crossMidnightBlocked: gapD === 1,
        clockRollbackBlocked: gapD > 1,
        error: gapD === 1 ? '跨午夜交卷不覆盖今日计划' : '系统时间回拨至历史日期，不予重复结算打卡与修为',
        writingXp: 0, bonusXp: 0, restoredHeldXp: 0, planCompleted: false
      };
    }
    if (isClockRollback(preSt, realToday)) {
      return { ok: false, clockRollbackBlocked: true, error: '系统时间回拨至历史日期，不予重复结算打卡与修为', writingXp: 0, bonusXp: 0, restoredHeldXp: 0, planCompleted: false };
    }
    if (!prePlan || prePlan.date !== realToday) {
      return { ok: false, error: '今日无进行中的任务计划，无法提交写作打卡', writingXp: 0, bonusXp: 0, restoredHeldXp: 0, planCompleted: false };
    }
    const outIdx = prePlan.segments.findIndex(function (s) { return s.id === 'output'; });
    if (outIdx < 0) {
      return { ok: false, error: '今日计划不含写作输出段', writingXp: 0, bonusXp: 0, restoredHeldXp: 0, planCompleted: false };
    }
    const preSeg = prePlan.segments[outIdx];
    if (preSeg.outputKind === 'speaking') {
      return { ok: false, error: '今日输出段安排为口语练习，与写作不匹配', writingXp: 0, bonusXp: 0, restoredHeldXp: 0, planCompleted: false };
    }
    // Block skipping earlier unfinished segments!
    if (prePlan.activeSegmentIndex !== outIdx && prePlan.segments.slice(0, outIdx).some(function (s) { return !s.completed; })) {
      return { ok: false, orderBlocked: true, error: '请先按顺序完成前面的修行段落，再点击「重新结算今日写作打卡」', writingXp: 0, bonusXp: 0, restoredHeldXp: 0, planCompleted: false };
    }
    // Prompt ownership check
    if (preSeg.promptId && o.promptId && preSeg.promptId !== o.promptId) {
      return { ok: false, error: '当前作文题目与今日任务流指定写作题不一致，请在任务流内完成指定题目的重修', writingXp: 0, bonusXp: 0, restoredHeldXp: 0, planCompleted: false };
    }
    // Idempotency guard: never double-count writing completion
    if (preSeg.completed || preSeg.writingDone) {
      return { ok: false, alreadyCompleted: true, error: '今日写作重修已完成，不重复计分', writingXp: 0, bonusXp: 0, restoredHeldXp: 0, planCompleted: false };
    }

    // Zero trust in caller-supplied source/v2Band/rewriteCompleted/earnedXp: verify directly against SpireWriting archive!
    const wantPromptId = preSeg.promptId || String(o.promptId || '');
    const wrStore = (global.SpireWriting && global.SpireWriting.loadStore) ? global.SpireWriting.loadStore() : null;
    const essays = (wrStore && Array.isArray(wrStore.essays)) ? wrStore.essays : [];
    const verifiedEssay = essays.find(function (e) {
      if (!e || e.date !== realToday) return false;
      if (wantPromptId && e.promptId !== wantPromptId) return false;
      return Array.isArray(e.versions) && e.versions.length >= 2 &&
        String(e.versions[0].text || '').trim().length > 0 &&
        String(e.versions[e.versions.length - 1].text || '').trim().length > 0;
    });
    if (!verifiedEssay) {
      return { ok: false, error: '未检测到今日完成强制重修（v1+v2）的归档作文，请先完成初稿批改与强制重写后再打卡', writingXp: 0, bonusXp: 0, restoredHeldXp: 0, planCompleted: false };
    }

    // Evaluate streak rollover ONLY AFTER all guards succeed so rejected calls never mutate streak/latestSeenDate!
    evaluateStreak(realToday);
    const st = loadState();
    const plan = st.todayPlan;
    const seg = plan && plan.segments[outIdx];
    if (!plan || plan.date !== realToday || !seg || seg.completed || seg.writingDone) {
      return { ok: false, alreadyCompleted: Boolean(seg && (seg.completed || seg.writingDone)), error: '今日写作状态已变更，请刷新重试', writingXp: 0, bonusXp: 0, restoredHeldXp: 0, planCompleted: false };
    }

    const v1 = verifiedEssay.versions[0];
    const v2 = verifiedEssay.versions[verifiedEssay.versions.length - 1];
    const verifiedSource = v2.source === 'ai' ? 'ai' : 'local_fallback';
    const verifiedV1Band = clampBandScore(v1.band, 5.5);
    const verifiedV2Band = clampBandScore(v2.band, verifiedV1Band);

    // Compute writing XP internally with hard cap (<=34) and same-day idempotency committed atomically on `st`
    const rewardKey = 'writing:' + verifiedEssay.promptId + ':' + realToday;
    const rf = evaluateReward({ itemKey: rewardKey, date: realToday, commit: false });
    const baseXp = verifiedV2Band > verifiedV1Band ? 34 : 26;
    const writingXp = Math.max(0, Math.min(34, Math.round(baseXp * rf.factor)));
    if (!st.dailyEarnedItems[realToday]) st.dailyEarnedItems[realToday] = {};
    st.dailyEarnedItems[realToday][rewardKey] = 1;

    // ONLY update formal profile writing Band AFTER all guards pass AND ONLY for verified AI-graded essays!
    if (verifiedSource === 'ai' && verifiedV2Band >= 4.0 && verifiedV2Band <= 9.0) {
      st.profile.currentBand.writing = verifiedV2Band;
    }

    seg.writingDone = true;
    plan.started = true;
    plan.answeredCount = (plan.answeredCount || 0) + 1;
    plan.correctCount = (plan.correctCount || 0) + 1;
    plan.xpEarnedToday = (plan.xpEarnedToday || 0) + writingXp;

    // For outputKind === 'both', require BOTH writingDone and speakingDone before completing segment
    const segFinished = seg.outputKind === 'both' ? Boolean(seg.writingDone && seg.speakingDone) : true;
    if (segFinished) {
      seg.doneCount = seg.targetCount;
      seg.completed = true;
      const nextIdx = plan.segments.findIndex(function (s) { return !s.completed; });
      if (nextIdx >= 0) plan.activeSegmentIndex = nextIdx;
    }

    const fin = segFinished ? finalizeCheckinIfComplete(st, realToday) : { newlyCompleted: false, bonusXp: 0, restoredHeldXp: 0, report: null };
    plan.updatedAt = new Date().toISOString();
    const saveRes = saveState(st);
    return {
      ok: saveRes.ok,
      error: saveRes.ok ? '' : '本地存储写入失败，请先清理浏览器空间后重试',
      writingDone: saveRes.ok,
      needsSpeaking: seg.outputKind === 'both' && !seg.speakingDone,
      writingXp: saveRes.ok ? writingXp : 0,
      bonusXp: saveRes.ok ? (fin.bonusXp || 0) : 0,
      restoredHeldXp: saveRes.ok ? (fin.restoredHeldXp || 0) : 0,
      planCompleted: saveRes.ok && Boolean(fin.newlyCompleted),
      fastRushPending: Boolean(fin.fastRushPending),
      fastRushRemainingSec: fin.remainingSec || 0,
      lowAccuracyPending: Boolean(fin.lowAccuracyPending),
      report: fin.report || null,
      plan: plan
    };
  }

  function completeReadingPassageProgress(opts) {
    const info = opts || {};
    const todayStr = parseDateKey(info.date) ? info.date : formatDateKey(new Date());
    const total = Math.max(1, Math.round(Number(info.total) || 1));
    const answered = Math.max(0, Math.round(Number(info.answered) || 0));
    const correct = Math.max(0, Math.round(Number(info.correct) || 0));
    const answerRate = answered / total;
    if (answerRate < 0.8) {
      return { ok: false, belowThreshold: true, answerRate: answerRate, error: '整篇阅读作答率不足 80%，未回写今日阅读段进度' };
    }
    if ((correct / total) < 0.4) {
      return { ok: false, lowAccuracy: true, accuracy: correct / total, error: '整篇阅读正确率低于 40%，暂未回写今日阅读段，先复盘错题再战！' };
    }

    evaluateStreak(todayStr);
    const preSt = loadState();
    if (preSt.todayPlan && preSt.todayPlan.date > todayStr) {
      const gapD = diffDays(todayStr, preSt.todayPlan.date);
      return {
        ok: false,
        crossMidnightBlocked: gapD === 1,
        clockRollbackBlocked: gapD > 1,
        error: gapD === 1 ? '跨午夜交卷不覆盖今日计划' : '系统时间回拨至历史日期，不回写历史进度'
      };
    }
    if (isClockRollback(preSt, todayStr)) {
      return { ok: false, clockRollbackBlocked: true, error: '系统时间回拨至历史日期，不回写历史进度' };
    }
    if (!preSt.todayPlan || preSt.todayPlan.date !== todayStr) {
      getOrCreateTodayPlan('full', todayStr);
    }

    const st = loadState();
    const plan = st.todayPlan;
    if (!plan || plan.date !== todayStr || plan.completed) {
      return { ok: false, error: '今日无待完成的阅读任务段' };
    }

    const segIdx = plan.mode === 'min10'
      ? plan.segments.findIndex(function (s) { return s.id === 'min10'; })
      : plan.segments.findIndex(function (s) { return s.id === 'reading'; });
    if (segIdx < 0) return { ok: false, error: '今日计划不含阅读段' };
    const seg = plan.segments[segIdx];
    if (seg.completed) {
      return { ok: false, alreadyCompleted: true, bonusXp: 0, planCompleted: false };
    }
    // Allow completing Reading when it is the active segment (user chose Reading first) OR earlier segments are completed!
    if (plan.mode === 'full' && plan.activeSegmentIndex !== segIdx && plan.segments.slice(0, segIdx).some(function (s) { return !s.completed; })) {
      return { ok: false, orderBlocked: true, error: '当前未切到阅读段落且前置段落尚未完成，本场成绩已入诊断；切至阅读段后交卷即可自动回写' };
    }

    seg.doneCount = seg.targetCount;
    seg.completed = true;
    seg.elapsedSec = (seg.elapsedSec || 0) + Math.max(0, Math.round(Number(info.focusSec) || 0));
    plan.started = true;
    plan.answeredCount = (plan.answeredCount || 0) + answered;
    plan.correctCount = (plan.correctCount || 0) + correct;
    plan.totalFocusSec = (plan.totalFocusSec || 0) + Math.max(0, Math.round(Number(info.focusSec) || 0));
    if (Number(info.earnedXp) > 0) plan.xpEarnedToday = (plan.xpEarnedToday || 0) + Math.min(60, Math.round(Number(info.earnedXp)));

    const nextIdx = plan.segments.findIndex(function (s) { return !s.completed; });
    if (nextIdx >= 0) plan.activeSegmentIndex = nextIdx;

    const fin = finalizeCheckinIfComplete(st, todayStr);
    plan.updatedAt = new Date().toISOString();
    const saveRes = saveState(st);
    return {
      ok: saveRes.ok,
      readingCompleted: saveRes.ok,
      bonusXp: saveRes.ok ? (fin.bonusXp || 0) : 0,
      restoredHeldXp: saveRes.ok ? (fin.restoredHeldXp || 0) : 0,
      planCompleted: saveRes.ok && Boolean(fin.newlyCompleted),
      fastRushPending: Boolean(fin.fastRushPending),
      lowAccuracyPending: Boolean(fin.lowAccuracyPending),
      report: fin.report || null,
      plan: plan
    };
  }

  function completeMockCheckin(opts) {
    const info = opts || {};
    const todayStr = parseDateKey(info.date) ? info.date : formatDateKey(new Date());
    const total = Math.max(1, Math.round(Number(info.total != null ? info.total : info.answered) || 1));
    const answered = Math.max(0, Math.round(Number(info.answered) || 0));
    const correct = Math.max(0, Math.round(Number(info.correct) || 0));
    const answerRate = answered / total;
    if (answerRate < 0.8) {
      return { ok: false, belowThreshold: true, answerRate: answerRate, bonusXp: 0, planCompleted: false, error: '模考作答率低于 80%，不计入打卡与修为奖励' };
    }
    if ((correct / total) < 0.25) {
      return { ok: false, lowAccuracy: true, accuracy: correct / total, bonusXp: 0, planCompleted: false, error: '模考有效正确率过低（<25%），不计入打卡，请先认真复盘错题！' };
    }

    evaluateStreak(todayStr);
    const preSt = loadState();
    if (preSt.todayPlan && preSt.todayPlan.date > todayStr) {
      const gapD = diffDays(todayStr, preSt.todayPlan.date);
      return {
        ok: false,
        crossMidnightBlocked: gapD === 1,
        clockRollbackBlocked: gapD > 1,
        bonusXp: 0, planCompleted: false,
        error: gapD === 1 ? '跨午夜交卷不覆盖今日计划' : '系统时间回拨至历史日期，不发放历史模考打卡奖金'
      };
    }
    if (isClockRollback(preSt, todayStr)) {
      return { ok: false, clockRollbackBlocked: true, bonusXp: 0, planCompleted: false, error: '系统时间回拨至历史日期，不发放历史模考打卡奖金' };
    }
    if (!preSt.todayPlan || preSt.todayPlan.date !== todayStr) {
      getOrCreateTodayPlan('full', todayStr);
    }

    const st = loadState();
    const plan = st.todayPlan;
    if (!plan || plan.date !== todayStr) return { ok: false, bonusXp: 0 };

    // Strict same-day idempotency guard: prevent duplicate mock check-in bonus on the same day
    if (plan.mockCheckinClaimed || (st.streak.history[todayStr] && st.streak.history[todayStr].mockCheckinDone)) {
      return { ok: false, alreadyClaimed: true, bonusXp: 0, planCompleted: false };
    }

    plan.started = true;
    plan.mockCheckinClaimed = true;
    plan.answeredCount = (plan.answeredCount || 0) + answered;
    plan.correctCount = (plan.correctCount || 0) + correct;
    plan.totalFocusSec = (plan.totalFocusSec || 0) + Math.max(0, Math.round(Number(info.focusSec) || 0));
    const isMockDay = plan.segments.some(function (x) { return x.id === 'mock'; });
    plan.segments.forEach(function (s) {
      if (s.id === 'mock' || isMockDay) {
        s.doneCount = s.targetCount;
        s.completed = true;
      }
    });
    const fin = finalizeCheckinIfComplete(st, todayStr);
    if (!st.streak.history[todayStr]) {
      st.streak.history[todayStr] = {
        mode: plan.mode, completedSegments: 0, totalSegments: plan.segments.length,
        focusSec: plan.totalFocusSec, answered: plan.answeredCount, correct: plan.correctCount,
        xpEarned: plan.xpEarnedToday, checkedIn: false, shieldProtected: false, mockCheckinDone: true
      };
    } else {
      st.streak.history[todayStr].mockCheckinDone = true;
    }
    plan.updatedAt = new Date().toISOString();
    const saveRes = saveState(st);
    return {
      ok: saveRes.ok,
      bonusXp: saveRes.ok ? (fin.bonusXp || 0) : 0,
      restoredHeldXp: saveRes.ok ? (fin.restoredHeldXp || 0) : 0,
      planCompleted: saveRes.ok && Boolean(fin.newlyCompleted),
      report: fin.report || null
    };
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
    MIN_FULL_FOCUS_SEC: MIN_FULL_FOCUS_SEC,
    MIN_MIN10_FOCUS_SEC: MIN_MIN10_FOCUS_SEC,
    DEFAULT_FULL_ITEMS: DEFAULT_FULL_ITEMS,
    MIN_FULL_SEGMENTS: MIN_FULL_SEGMENTS,
    MIN_FULL_ITEMS: MIN_FULL_ITEMS,
    WEEKDAY_ORDER: WEEKDAY_ORDER,
    WEEKDAY_LABELS: WEEKDAY_LABELS,
    SEGMENT_ORDER: SEGMENT_ORDER,
    SEGMENT_SHORT_LABELS: SEGMENT_SHORT_LABELS,
    LISTENING_FOCUS_OPTS: LISTENING_FOCUS_OPTS,
    READING_FOCUS_OPTS: READING_FOCUS_OPTS,
    OUTPUT_FOCUS_OPTS: OUTPUT_FOCUS_OPTS,
    INTERRUPT_REASONS: INTERRUPT_REASONS,
    WRITING_PROMPTS: WRITING_PROMPTS,
    SPEAKING_PROMPTS: SPEAKING_PROMPTS,
    setStorageErrorHandler: setStorageErrorHandler,
    formatDateKey: formatDateKey,
    getWeekdayKey: getWeekdayKey,
    getPlanBonusPolicy: getPlanBonusPolicy,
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
    selectActiveSegment: selectActiveSegment,
    upgradeMin10ToFull: upgradeMin10ToFull,
    downgradeFullToMin10: downgradeFullToMin10,
    saveActiveQuestionSnapshot: saveActiveQuestionSnapshot,
    clearActiveQuestionSnapshot: clearActiveQuestionSnapshot,
    markTodayPlanStarted: markTodayPlanStarted,
    getTodayEarnedKeys: getTodayEarnedKeys,
    evaluateReward: evaluateReward,
    tickFocusSeconds: tickFocusSeconds,
    recordDailyStepProgress: recordDailyStepProgress,
    completeReadingPassageProgress: completeReadingPassageProgress,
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
