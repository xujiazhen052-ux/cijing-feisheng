(function (global) {
  'use strict';

  const STORAGE_KEY = 'synonym_spire_writing_v1';
  const SCHEMA_VERSION = 1;
  const MIN_DRAFT_WORDS = { task1: 120, task2: 200 };
  const OFFLINE_BAND_CAP = 6.0;

  /* ==================== Authentic IELTS Academic Task 1 (20 min) & Task 2 (40 min) Bank ==================== */
  const TASK1_PROMPTS = [
    {
      id: 't1_energy_01',
      taskType: 'task1',
      topic: '能源转型 · 数据对比',
      title: 'IELTS Writing Task 1 · 欧洲四国可再生能源发电占比（2000–2025）',
      timeLimitSec: 20 * 60,
      minWords: 150,
      rewriteMinWords: 80,
      prompt: 'The table below shows the percentage of electricity generated from renewable sources in four European countries between 2000 and 2025.\nSummarise the information by selecting and reporting the main features, and make comparisons where relevant.',
      dataTable: {
        headers: ['Country', '2000', '2010', '2020', '2025'],
        rows: [
          ['Denmark', '16%', '32%', '65%', '81%'],
          ['Germany', '7%', '17%', '44%', '58%'],
          ['United Kingdom', '3%', '7%', '42%', '52%'],
          ['France', '15%', '16%', '25%', '31%']
        ]
      },
      targetBandTip: 'Task 1 冲 6.5 铁律：第 1 段改写题干 + 第 2 段写清全局 Overview（整体上升、丹麦始终领先、英德增速最猛、法国最平缓），切忌流水账逐格报数。'
    },
    {
      id: 't1_commute_02',
      taskType: 'task1',
      topic: '城市交通 · 结构变化',
      title: 'IELTS Writing Task 1 · 某市居民主要通勤方式变化（1995 vs 2025）',
      timeLimitSec: 20 * 60,
      minWords: 150,
      rewriteMinWords: 80,
      prompt: 'The table compares the proportions of commuters using five different modes of transport in a major city in 1995 and 2025.\nSummarise the information by selecting and reporting the main features, and make comparisons where relevant.',
      dataTable: {
        headers: ['Mode of Transport', '1995 Share', '2025 Share', 'Change'],
        rows: [
          ['Private Car', '54%', '31%', '-23%'],
          ['Subway / Rail', '18%', '36%', '+18%'],
          ['Bus', '15%', '12%', '-3%'],
          ['Bicycle / E-bike', '5%', '14%', '+9%'],
          ['Walking', '8%', '7%', '-1%']
        ]
      },
      targetBandTip: '抓住“私家车大幅让位给轨道交通与骑行”的宏观反转；对比句多用 whereas / while / overtook / doubled 等地道数据表达。'
    },
    {
      id: 't1_water_03',
      taskType: 'task1',
      topic: '水资源 · 地区用途分布',
      title: 'IELTS Writing Task 1 · 全球五大地区农业/工业/生活用水占比',
      timeLimitSec: 20 * 60,
      minWords: 150,
      rewriteMinWords: 80,
      prompt: 'The table illustrates the percentage of freshwater used for agriculture, industry, and domestic purposes across five world regions.\nSummarise the information by selecting and reporting the main features, and make comparisons where relevant.',
      dataTable: {
        headers: ['Region', 'Agriculture', 'Industry', 'Domestic'],
        rows: [
          ['South Asia', '86%', '8%', '6%'],
          ['Africa', '81%', '7%', '12%'],
          ['South America', '71%', '11%', '18%'],
          ['North America', '39%', '48%', '13%'],
          ['Europe', '32%', '53%', '15%']
        ]
      },
      targetBandTip: '按“发展中农业主导组（南亚/非洲/南美）”与“欧美工业主导组（北美/欧洲）”分两组写主体段，CC（连贯衔接）瞬间上 6.5+。'
    },
    {
      id: 't1_library_04',
      taskType: 'task1',
      topic: '校园流程 · 书籍数字化',
      title: 'IELTS Writing Task 1 · 大学图书馆旧书数字归档流程',
      timeLimitSec: 20 * 60,
      minWords: 150,
      rewriteMinWords: 80,
      prompt: 'The stages below describe how out-of-print academic books are digitised and archived by a university library.\nSummarise the information by selecting and reporting the main features.',
      dataTable: {
        headers: ['Stage', 'Key Action', 'Output / Next Step'],
        rows: [
          ['1. Inspection', 'Librarians check spine condition & binding', 'Fragile volumes sent for repair first'],
          ['2. Optical Scanning', 'Overhead cradle scanner captures pages without flattening', 'High-resolution RAW page images'],
          ['3. OCR & Proofing', 'Software converts scans to searchable text; staff fix errors', 'Indexed PDF + plain-text layer'],
          ['4. Dual Storage', 'Digital copy uploaded to campus repository; physical book boxed', 'Online student access & climate-controlled vault']
        ]
      },
      targetBandTip: '流程图必用被动语态（are inspected / are captured / is uploaded）和清晰顺序连接词（Initially / Subsequently / Once verified / Finally）。'
    }
  ];

  const TASK2_PROMPTS = [
    {
      id: 'w_edu_01',
      taskType: 'task2',
      topic: '教育与自律',
      title: 'IELTS Writing Task 2 · 大学课程出勤是否应强制',
      timeLimitSec: 40 * 60,
      minWords: 250,
      rewriteMinWords: 100,
      prompt: 'Some people believe that university students should be required to attend all classes, while others think that going to classes should be optional.\nDiscuss both views and give your own opinion.',
      targetBandTip: '目标 6.5 关键：清晰四段式（引言表态 + 双方各一主体段 + 结论重申），每段一个核心论点配因果链与具体校园例子。'
    },
    {
      id: 'w_tech_02',
      taskType: 'task2',
      topic: '科技与专注',
      title: 'IELTS Writing Task 2 · 智能手机依赖利大于弊吗',
      timeLimitSec: 40 * 60,
      minWords: 250,
      rewriteMinWords: 100,
      prompt: 'Nowadays, many people rely heavily on smartphones for both work and daily communication.\nDo the advantages of this trend outweigh the disadvantages?',
      targetBandTip: 'Outweigh 题型开头必须亮明倾向，主体段采用“先让步肯定次要面，再有力论证主导面”的逻辑结构。'
    },
    {
      id: 'w_env_03',
      taskType: 'task2',
      topic: '环境与公共政策',
      title: 'IELTS Writing Task 2 · 个人与政府的环保责任',
      timeLimitSec: 40 * 60,
      minWords: 250,
      rewriteMinWords: 100,
      prompt: 'Some people think that environmental problems are too big for individuals to solve, while others believe individuals can make a real difference.\nDiscuss both views and give your own opinion.',
      targetBandTip: '拆清“政府靠法规与基建（macro policy）”和“个人靠消费投票与低碳习惯（collective choices）”的互补关系，立意稳上 6.5。'
    },
    {
      id: 'w_work_04',
      taskType: 'task2',
      topic: '职场与远程办公',
      title: 'IELTS Writing Task 2 · 居家办公是积极还是消极趋势',
      timeLimitSec: 40 * 60,
      minWords: 250,
      rewriteMinWords: 100,
      prompt: 'More and more people are working from home rather than in a traditional office.\nIs this a positive or negative development?',
      targetBandTip: '善用具体因果链（eliminate daily commute → lower stress & higher autonomy vs blurred work-life boundaries）。'
    },
    {
      id: 'w_ai_05',
      taskType: 'task2',
      topic: '人工智能与学习',
      title: 'IELTS Writing Task 2 · AI 辅导工具是否削弱独立思考',
      timeLimitSec: 40 * 60,
      minWords: 250,
      rewriteMinWords: 100,
      prompt: 'With the rapid growth of AI study tools, some educators fear students will lose the ability to think independently.\nTo what extent do you agree or disagree?',
      targetBandTip: '部分同意（partly agree）最易写出深度：区分“把 AI 当抄答案捷径”与“把 AI 当即时反馈陪练”两种用法。'
    },
    {
      id: 'w_city_06',
      taskType: 'task2',
      topic: '城市规划与公共投入',
      title: 'IELTS Writing Task 2 · 政府应优先投公共交通还是拓宽道路',
      timeLimitSec: 40 * 60,
      minWords: 250,
      rewriteMinWords: 100,
      prompt: 'The best way to reduce traffic congestion in cities is to invest in public transport rather than building wider roads.\nTo what extent do you agree or disagree?',
      targetBandTip: '引入“诱发需求（wider roads attract more private cars）”与“高运力低碳轨道交通”对比，论证极有说服力。'
    }
  ];

  let storageErrorHandler = null;
  let lastWarnAt = 0;

  function setStorageErrorHandler(fn) {
    storageErrorHandler = typeof fn === 'function' ? fn : null;
  }

  function notifyStorageError(msg) {
    const now = Date.now();
    if (storageErrorHandler && (now - lastWarnAt > 6000)) {
      lastWarnAt = now;
      try { storageErrorHandler(msg); } catch (e) {}
    }
  }

  function formatDateKey(dateObj) {
    const d = dateObj instanceof Date ? dateObj : new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function clampBand(val, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback || 5.5;
    const clamped = Math.max(4.0, Math.min(9.0, n));
    return Math.round(clamped * 2) / 2;
  }

  function countWords(text) {
    const clean = String(text || '').trim();
    if (!clean) return 0;
    return clean.split(/\s+/).filter(Boolean).length;
  }

  function getPromptsByType(taskType) {
    return taskType === 'task1' ? TASK1_PROMPTS : TASK2_PROMPTS;
  }

  function getPromptById(promptId, fallbackType, dateStr) {
    const all = TASK1_PROMPTS.concat(TASK2_PROMPTS);
    if (promptId) {
      const hit = all.find(function (p) { return p.id === promptId; });
      if (hit) return hit;
    }
    const pool = getPromptsByType(fallbackType === 'task1' ? 'task1' : 'task2');
    const seed = dateStr ? dateStr.split('-').reduce(function (a, b) { return a + Number(b); }, 0) : new Date().getDate();
    return pool[Math.abs(seed) % pool.length];
  }

  /* ==================== Versioned Local Store (v1) ==================== */
  function defaultStore() {
    return {
      version: SCHEMA_VERSION,
      activeDailyDraft: null,      // Dedicated slot for Daily Task Flow writing
      activeStandaloneDraft: null, // Dedicated slot for Standalone Writing Studio
      activeDraft: null,           // Legacy mirror kept synced for backward compat
      expiredDrafts: [],           // Preserves non-empty unfinished drafts across midnight rollover
      essays: [] // [{ id, date, taskType, promptId, promptTitle, versions: [{ version, text, wordCount, band, scores, source, ts }], latestBand, latestSource, improvedDelta }]
    };
  }

  function sanitizeFeedback(fb) {
    if (!fb || typeof fb !== 'object') return null;
    const isAi = fb.source === 'ai';
    const maxB = isAi ? 9.0 : OFFLINE_BAND_CAP;
    const capBand = function (val, fallback) {
      return Math.min(maxB, clampBand(val, fallback));
    };
    const sc = fb.scores && typeof fb.scores === 'object' ? fb.scores : {};
    const TR = capBand(sc.TR, 5.5);
    const CC = capBand(sc.CC, 5.5);
    const LR = capBand(sc.LR, 5.5);
    const GRA = capBand(sc.GRA, 5.5);
    // Always derive overallBand from the 4 criterion scores (and cap offline estimates <= 6.0)
    const overallBand = capBand((TR + CC + LR + GRA) / 4, 5.5);
    const edits = Array.isArray(fb.sentenceEdits)
      ? fb.sentenceEdits.filter(function (e) { return e && typeof e.original === 'string' && typeof e.revised === 'string'; }).slice(0, 12).map(function (e) {
          return {
            original: String(e.original).slice(0, 400),
            revised: String(e.revised).slice(0, 400),
            reason: String(e.reason || '').slice(0, 260),
            category: String(e.category || 'GRA').slice(0, 16)
          };
        })
      : [];
    return {
      source: isAi ? 'ai' : 'local_fallback',
      overallBand: overallBand,
      scores: { TR: TR, CC: CC, LR: LR, GRA: GRA },
      summary: String(fb.summary || '').slice(0, 600),
      strengths: Array.isArray(fb.strengths) ? fb.strengths.map(function (x) { return String(x).slice(0, 180); }).slice(0, 4) : [],
      priorityFixes: Array.isArray(fb.priorityFixes) ? fb.priorityFixes.map(function (x) { return String(x).slice(0, 200); }).slice(0, 4) : [],
      sentenceEdits: edits,
      problemParagraphTip: String(fb.problemParagraphTip || '').slice(0, 320)
    };
  }

  function sanitizeDraft(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const taskType = raw.taskType === 'task1' ? 'task1' : 'task2';
    const prompt = getPromptById(raw.promptId, taskType, raw.date);
    const validPhases = ['draft', 'feedback', 'rewrite', 'done'];
    const phase = validPhases.includes(raw.phase) ? raw.phase : 'draft';
    const timeLimitSec = Number(raw.timeLimitSec) > 0 ? Math.min(3600, Math.round(Number(raw.timeLimitSec))) : prompt.timeLimitSec;
    const elapsedSec = Math.max(0, Math.min(7200, Math.round(Number(raw.elapsedSec) || 0)));
    const rewriteStarted = Boolean(raw.rewriteStarted) || phase === 'rewrite' || phase === 'done' || Boolean(raw.v2Text && String(raw.v2Text).trim());
    const rewriteElapsedSec = Math.max(0, Math.min(7200, Math.round(Number(raw.rewriteElapsedSec != null ? raw.rewriteElapsedSec : (phase === 'rewrite' ? elapsedSec : 0)) || 0)));
    const rewriteTimeLocked = Boolean(raw.rewriteTimeLocked) || (rewriteStarted && rewriteElapsedSec >= timeLimitSec);
    return {
      date: typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date) ? raw.date : formatDateKey(new Date()),
      taskType: taskType,
      promptId: prompt.id,
      phase: phase,
      v1Text: String(raw.v1Text || '').slice(0, 12000),
      v1Feedback: sanitizeFeedback(raw.v1Feedback),
      v2Text: String(raw.v2Text || '').slice(0, 12000),
      v2Feedback: sanitizeFeedback(raw.v2Feedback),
      timeLimitSec: timeLimitSec,
      elapsedSec: elapsedSec,
      timeLocked: Boolean(raw.timeLocked) || elapsedSec >= timeLimitSec,
      rewriteStarted: rewriteStarted,
      rewriteElapsedSec: rewriteElapsedSec,
      rewriteTimeLocked: rewriteTimeLocked,
      dailySettled: Boolean(raw.dailySettled),
      fromDaily: Boolean(raw.fromDaily),
      updatedAt: String(raw.updatedAt || '')
    };
  }

  function sanitizeStore(parsed) {
    const base = defaultStore();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return base;
    const legacyDraft = sanitizeDraft(parsed.activeDraft);
    base.activeDailyDraft = sanitizeDraft(parsed.activeDailyDraft);
    base.activeStandaloneDraft = sanitizeDraft(parsed.activeStandaloneDraft);
    // Migrate legacy single-slot activeDraft into the matching slot without losing work
    if (legacyDraft) {
      if (legacyDraft.fromDaily && !base.activeDailyDraft) base.activeDailyDraft = legacyDraft;
      else if (!legacyDraft.fromDaily && !base.activeStandaloneDraft) base.activeStandaloneDraft = legacyDraft;
    }
    base.activeDraft = base.activeStandaloneDraft || base.activeDailyDraft || null;
    if (Array.isArray(parsed.expiredDrafts)) {
      base.expiredDrafts = parsed.expiredDrafts.map(sanitizeDraft).filter(Boolean).slice(0, 5);
    }
    if (Array.isArray(parsed.essays)) {
      base.essays = parsed.essays.filter(function (e) {
        return e && typeof e === 'object' && typeof e.promptId === 'string' && Array.isArray(e.versions) && e.versions.length > 0;
      }).slice(0, 40).map(function (e) {
        const cleanVers = e.versions.slice(0, 10).map(function (v, idx) {
          const isAi = v && v.source === 'ai';
          const capB = function (val) { return Math.min(isAi ? 9.0 : OFFLINE_BAND_CAP, clampBand(val, 5.5)); };
          const sc = v && v.scores && typeof v.scores === 'object' ? v.scores : {};
          const TR = capB(sc.TR), CC = capB(sc.CC), LR = capB(sc.LR), GRA = capB(sc.GRA);
          return {
            version: Number(v.version) || (idx + 1),
            text: String(v.text || '').slice(0, 10000),
            wordCount: Math.max(0, Math.round(Number(v.wordCount) || countWords(v.text))),
            band: capB(v.band),
            scores: { TR: TR, CC: CC, LR: LR, GRA: GRA },
            source: isAi ? 'ai' : 'local_fallback',
            ts: String(v.ts || '')
          };
        });
        const firstBand = cleanVers[0].band;
        const lastVer = cleanVers[cleanVers.length - 1];
        return {
          id: String(e.id || ('essay_' + Math.random().toString(36).slice(2, 8))),
          date: typeof e.date === 'string' ? e.date.slice(0, 10) : formatDateKey(new Date()),
          taskType: e.taskType === 'task1' ? 'task1' : 'task2',
          promptId: String(e.promptId).slice(0, 40),
          promptTitle: String(e.promptTitle || e.promptId).slice(0, 90),
          versions: cleanVers,
          latestBand: lastVer.band,
          latestSource: lastVer.source,
          improvedDelta: Number((lastVer.band - firstBand).toFixed(1))
        };
      });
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
      notifyStorageError('写作存档异常，已将原始数据备份至独立备份键并安全恢复。');
    } catch (e) {}
  }

  function loadStore() {
    let raw = null;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultStore();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        backupCorrupt(raw);
        return defaultStore();
      }
      return sanitizeStore(parsed);
    } catch (e) {
      if (raw) backupCorrupt(raw);
      return defaultStore();
    }
  }

  function saveStore(st) {
    try {
      st.version = SCHEMA_VERSION;
      st.activeDraft = st.activeStandaloneDraft || st.activeDailyDraft || null;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(st));
      return { ok: true };
    } catch (e) {
      // Notify user before trimming older archived essays on quota pressure
      try {
        const compact = Object.assign({}, st);
        if (Array.isArray(compact.expiredDrafts) && compact.expiredDrafts.length > 1) {
          compact.expiredDrafts = compact.expiredDrafts.slice(0, 1);
        }
        if (Array.isArray(compact.essays) && compact.essays.length > 12) {
          notifyStorageError('写作存档接近浏览器空间上限，将保留最近 12 篇完整版本记录并清理更早归档。');
          compact.essays = compact.essays.slice(0, 12);
        }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
        return { ok: true, compacted: true };
      } catch (e2) {
        notifyStorageError('写作草稿写入本地存储失败，请先复制当前作文文本以防丢失。');
        return { ok: false, error: (e2 && e2.message) || 'writing_save_failed' };
      }
    }
  }

  /* ==================== Draft Lifecycle & Auto-Save (Daily vs Standalone Isolated + Cross-Day Safe) ==================== */
  function getDraftSlotKey(fromDaily) {
    return fromDaily ? 'activeDailyDraft' : 'activeStandaloneDraft';
  }

  function getActiveDraft(fromDaily) {
    const st = loadStore();
    return st[getDraftSlotKey(Boolean(fromDaily))] || null;
  }

  function getOrCreateDraft(opts) {
    const o = opts || {};
    const todayStr = (typeof o.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.date)) ? o.date : formatDateKey(new Date());
    const fromDaily = Boolean(o.fromDaily);
    const slotKey = getDraftSlotKey(fromDaily);
    const st = loadStore();
    const existing = st[slotKey];

    // Cross-day guard: NEVER reuse yesterday's draft as today's! Preserve non-empty old draft safely in expiredDrafts.
    if (existing && existing.date !== todayStr) {
      if ((existing.v1Text && existing.v1Text.trim()) || (existing.v2Text && existing.v2Text.trim())) {
        if (!Array.isArray(st.expiredDrafts)) st.expiredDrafts = [];
        st.expiredDrafts.unshift(existing);
        if (st.expiredDrafts.length > 5) st.expiredDrafts.length = 5;
      }
      st[slotKey] = null;
    }

    const cur = st[slotKey];
    if (cur && !o.forceNew && cur.date === todayStr) {
      if (!o.taskType || cur.taskType === o.taskType) {
        if (!o.promptId || cur.promptId === o.promptId) {
          return cur;
        }
      }
    }

    // Preserve replaced non-empty draft in expiredDrafts if user switches prompts
    if (cur && o.forceNew && ((cur.v1Text && cur.v1Text.trim()) || (cur.v2Text && cur.v2Text.trim()))) {
      if (!Array.isArray(st.expiredDrafts)) st.expiredDrafts = [];
      st.expiredDrafts.unshift(cur);
      if (st.expiredDrafts.length > 5) st.expiredDrafts.length = 5;
    }

    const taskType = o.taskType === 'task1' ? 'task1' : 'task2';
    const prompt = getPromptById(o.promptId, taskType, todayStr);
    const created = {
      date: todayStr,
      taskType: prompt.taskType,
      promptId: prompt.id,
      phase: 'draft',
      v1Text: '',
      v1Feedback: null,
      v2Text: '',
      v2Feedback: null,
      timeLimitSec: prompt.timeLimitSec,
      elapsedSec: 0,
      timeLocked: false,
      rewriteStarted: false,
      rewriteElapsedSec: 0,
      rewriteTimeLocked: false,
      dailySettled: false,
      fromDaily: fromDaily,
      updatedAt: new Date().toISOString()
    };
    st[slotKey] = created;
    saveStore(st);
    return created;
  }

  function updateActiveDraft(patch, fromDailyOverride) {
    const st = loadStore();
    const isDaily = fromDailyOverride !== undefined
      ? Boolean(fromDailyOverride)
      : (patch && patch.fromDaily !== undefined ? Boolean(patch.fromDaily) : Boolean(!st.activeStandaloneDraft && st.activeDailyDraft));
    const slotKey = getDraftSlotKey(isDaily);
    if (!st[slotKey]) return { ok: false };
    Object.assign(st[slotKey], patch, { fromDaily: isDaily, updatedAt: new Date().toISOString() });
    st[slotKey] = sanitizeDraft(st[slotKey]);
    const res = saveStore(st);
    return Object.assign({ draft: st[slotKey] }, res);
  }

  function validateDraftSubmission(text, taskType) {
    const minW = taskType === 'task1' ? MIN_DRAFT_WORDS.task1 : MIN_DRAFT_WORDS.task2;
    const wc = countWords(text);
    if (wc < minW) {
      return {
        ok: false,
        wordCount: wc,
        minWords: minW,
        error: (taskType === 'task1' ? 'Task 1' : 'Task 2') + ' 初稿至少需写出 ' + minW + ' 词（当前 ' + wc + ' 词）再提交批改，保证完整成篇。'
      };
    }
    return { ok: true, wordCount: wc, minWords: minW };
  }

  /* ==================== Revision Diff Guard (Anti-Filler + Targeted sentenceEdits Verification) ==================== */
  function tokenizeForDiff(text) {
    return String(text || '').toLowerCase().replace(/[^a-z0-9'\s]/g, ' ').split(/\s+/).filter(Boolean);
  }

  function normalizeSentenceForMatch(text) {
    return String(text || '').toLowerCase().replace(/[^a-z0-9'\s]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function computeRevisionStats(v1Text, v2Text) {
    const t1 = tokenizeForDiff(v1Text);
    const t2 = tokenizeForDiff(v2Text);
    if (!t2.length) return { changedWords: 0, changeRatio: 0, wordCountV2: 0, addedWords: 0, addedUniqueRatio: 1 };

    const c1 = {};
    const c2 = {};
    t1.forEach(function (w) { c1[w] = (c1[w] || 0) + 1; });
    t2.forEach(function (w) { c2[w] = (c2[w] || 0) + 1; });
    const allKeys = new Set(Object.keys(c1).concat(Object.keys(c2)));
    let diffTokens = 0;
    let addedTotal = 0;
    let addedDistinct = 0;
    allKeys.forEach(function (k) {
      const n1 = c1[k] || 0;
      const n2 = c2[k] || 0;
      diffTokens += Math.abs(n1 - n2);
      if (n2 > n1) {
        addedTotal += (n2 - n1);
        addedDistinct += 1;
      }
    });
    return {
      changedWords: Math.ceil(diffTokens / 2),
      changeRatio: Number((diffTokens / (t1.length + t2.length || 1)).toFixed(3)),
      wordCountV2: countWords(v2Text),
      addedWords: addedTotal,
      addedUniqueRatio: addedTotal > 0 ? Number((addedDistinct / addedTotal).toFixed(2)) : 1
    };
  }

  function validateRewriteSubmission(v1Text, v2Text, taskType, v1Feedback) {
    const minRewrite = taskType === 'task1' ? 75 : 95;
    const stats = computeRevisionStats(v1Text, v2Text);
    if (stats.wordCountV2 < minRewrite) {
      return {
        ok: false,
        stats: stats,
        error: '重修稿至少需写出 ' + minRewrite + ' 词（可全文重写或精写问题主体段，当前 ' + stats.wordCountV2 + ' 词），稳扎稳打才能真提分。'
      };
    }
    if (stats.changedWords < 8 || stats.changeRatio < 0.08) {
      return {
        ok: false,
        stats: stats,
        error: '重修稿与初稿改动过少（仅变化约 ' + stats.changedWords + ' 词）。请对照逐句批改真正重写问题句或问题段后再交卷！'
      };
    }
    // Reject repetitive filler padding (e.g. pasting repeated words at the end)
    if (stats.addedWords >= 10 && stats.addedUniqueRatio < 0.45) {
      return {
        ok: false,
        stats: stats,
        error: '检测到新增文本存在大量重复填充词（有效词汇丰富度仅 ' + Math.round(stats.addedUniqueRatio * 100) + '%），请真实修改原句而非堆砌重复词。'
      };
    }
    // Reject deletion-cheating (deleting flagged error sentences without actually rewriting them!)
    const v1Words = countWords(v1Text);
    const minKeepWords = v1Words >= minRewrite ? Math.round(v1Words * 0.75) : minRewrite;
    if (stats.addedWords < 6 || stats.wordCountV2 < minKeepWords) {
      return {
        ok: false,
        stats: stats,
        error: '检测到重修稿以删句为主而缺少实质改写（有效新增仅 ' + stats.addedWords + ' 词，当前 ' + stats.wordCountV2 + ' 词）。请对照批改认真重写原问题句，不可靠删句过关！'
      };
    }

    // Targeted Error-Sentence Check: edits MUST actually modify the flagged sentenceEdits from v1Feedback
    // (appending filler sentences at the bottom while leaving flagged error sentences untouched is rejected!)
    const edits = (v1Feedback && Array.isArray(v1Feedback.sentenceEdits)) ? v1Feedback.sentenceEdits : [];
    if (edits.length > 0) {
      const normV1 = normalizeSentenceForMatch(v1Text);
      const normV2 = normalizeSentenceForMatch(v2Text);
      const verifiable = edits.filter(function (ed) {
        const orig = normalizeSentenceForMatch(ed && ed.original);
        return orig.length >= 10 && normV1.includes(orig);
      });
      if (verifiable.length > 0) {
        let fixedCount = 0;
        verifiable.forEach(function (ed) {
          const orig = normalizeSentenceForMatch(ed.original);
          if (!normV2.includes(orig)) fixedCount++;
        });
        const requiredFixes = Math.min(verifiable.length, Math.max(1, Math.ceil(verifiable.length * 0.6)));
        if (fixedCount < requiredFixes) {
          return {
            ok: false,
            stats: stats,
            error: '检测到批改指出的原错误句尚未充分修改（仅修改 ' + fixedCount + '/' + verifiable.length + ' 处，至少须改写 ' + requiredFixes + ' 处；文末追加内容不算重修）。请对照逐句批改真正改写原问题句！'
          };
        }
      }
    }
    return { ok: true, stats: stats };
  }

  /* ==================== Local Heuristic 4-Criterion Grader (Offline / No-API Fallback) ==================== */
  const LINKERS = ['however', 'moreover', 'furthermore', 'consequently', 'therefore', 'although', 'whereas', 'nevertheless', 'in addition', 'on the other hand', 'for example', 'for instance', 'overall', 'initially', 'subsequently', 'finally', 'admittedly', 'in contrast'];
  const COMMON_TRAPS = [
    { re: /\balot\b/i, fix: 'a lot', reason: '拼写与用词错误：英语中无 alot，且学术写作宜替换为 a significant number of / considerably。', cat: 'LR' },
    { re: /\binformations\b/i, fix: 'information', reason: '不可数名词误加复数：information 为不可数名词，不可加 -s。', cat: 'GRA' },
    { re: /\badvices\b/i, fix: 'advice', reason: '不可数名词误加复数：advice 不可数，可表达为 pieces of advice 或 recommendations。', cat: 'GRA' },
    { re: /\bequipments\b/i, fix: 'equipment', reason: '不可数名词误加复数：equipment 不可数。', cat: 'GRA' },
    { re: /\bmore better\b/i, fix: 'much better / more effective', reason: '双重比较级错误：better 已是比较级，不可再加 more。', cat: 'GRA' },
    { re: /\bthere have\b/i, fix: 'there are', reason: '中式直译语法错：表达“存在/有”请用 there is/are，而非 there have。', cat: 'GRA' },
    { re: /\bpeoples\b/i, fix: 'people / individuals', reason: 'people 本身即为复数，除表示“各民族”外不加 -s。', cat: 'GRA' },
    { re: /\bi\b/g, fix: 'I', reason: '第一人称代词 I 任何位置都必须大写。', cat: 'GRA' },
    { re: /\bvery good\b/i, fix: 'highly beneficial / effective', reason: '词汇偏口语化：冲 6.5+ 建议将 very good 替换为精准学术形容词。', cat: 'LR' },
    { re: /\bvery big\b/i, fix: 'substantial / considerable', reason: '词汇偏基础：将 very big 替换为 substantial 或 marked 更符合学术语域。', cat: 'LR' }
  ];

  function evaluateLocally(taskType, promptObj, essayText, isRewrite, prevFeedback) {
    const clean = String(essayText || '').trim();
    const wc = countWords(clean);
    const minTarget = taskType === 'task1' ? 150 : 250;
    const paragraphs = clean.split(/\n\s*\n/).map(function (p) { return p.trim(); }).filter(Boolean);
    const sentences = clean.split(/(?<=[.!?])\s+/).map(function (s) { return s.trim(); }).filter(Boolean);
    const tokens = tokenizeForDiff(clean);
    const uniqueRatio = tokens.length ? (new Set(tokens).size / tokens.length) : 0;

    // Detect linkers & complex clauses
    const lower = clean.toLowerCase();
    const linkerHits = LINKERS.filter(function (lk) { return lower.includes(lk); }).length;
    const complexHits = (lower.match(/\b(which|although|because|whereas|while|that|since|unless|despite)\b/g) || []).length;

    // Collect actionable sentence-level edits
    const edits = [];
    sentences.forEach(function (sent) {
      if (edits.length >= 5) return;
      for (let i = 0; i < COMMON_TRAPS.length; i++) {
        const trap = COMMON_TRAPS[i];
        if (trap.re.test(sent)) {
          edits.push({
            original: sent,
            revised: sent.replace(trap.re, trap.fix),
            reason: trap.reason,
            category: trap.cat
          });
          return;
        }
      }
      const sWords = countWords(sent);
      if (sWords > 38 && edits.length < 5) {
        edits.push({
          original: sent,
          revised: sent.replace(/,\s*(and|so|but)\s+/i, '. Furthermore, '),
          reason: '单句过长（' + sWords + ' 词）易出现逗号粘连与主谓错位；建议拆成两句清晰主从句，降低语法失误率。',
          category: 'GRA'
        });
      } else if (/^[a-z]/.test(sent) && edits.length < 5) {
        edits.push({
          original: sent,
          revised: sent[0].toUpperCase() + sent.slice(1),
          reason: '句首首字母未大写，考场细节丢分点，务必修正。',
          category: 'GRA'
        });
      }
    });

    if (!edits.length && sentences.length) {
      edits.push({
        original: sentences[0],
        revised: sentences[0] + ' (建议进一步用精准同义动词/学术短语替换重复基础词，并补充具体因果展开)',
        reason: '未检出明显基础拼写硬伤；冲刺 6.5+ 建议在首段或主题句强化同义改写与具体例证，配置灵枢 AI 后可获得更深度的逐句润色。',
        category: 'LR'
      });
    }

    // Conservative offline heuristic scores strictly capped at Band 6.0 (never replaces AI examiner!)
    const capOff = function (val) { return Math.min(OFFLINE_BAND_CAP, clampBand(val, 5.0)); };
    const lengthScore = wc >= minTarget ? 6.0 : (wc >= minTarget * 0.75 ? 5.5 : (wc >= minTarget * 0.5 ? 5.0 : 4.5));
    const TR = capOff(lengthScore + (paragraphs.length >= 3 ? 0.0 : -0.5));
    const CC = capOff(4.5 + (paragraphs.length >= 3 ? 0.5 : 0) + (linkerHits >= 3 ? 1.0 : (linkerHits >= 1 ? 0.5 : 0)));
    const LR = capOff(4.5 + (uniqueRatio >= 0.52 ? 1.0 : (uniqueRatio >= 0.44 ? 0.5 : 0)) + (wc >= minTarget ? 0.5 : 0) - (edits.filter(function (e) { return e.category === 'LR'; }).length * 0.25));
    const GRA = capOff(4.5 + (complexHits >= 4 ? 1.0 : (complexHits >= 2 ? 0.5 : 0)) + (edits.filter(function (e) { return e.category === 'GRA'; }).length <= 1 ? 0.5 : -0.5));
    const overall = capOff((TR + CC + LR + GRA) / 4);

    const strengths = [];
    if (wc >= minTarget) strengths.push('字数达标（' + wc + ' 词），任务完整度基础扎实。');
    if (paragraphs.length >= 3) strengths.push('段落切分清晰（共 ' + paragraphs.length + ' 段），具备雅思学术文章框架。');
    if (linkerHits >= 2) strengths.push('使用了 ' + linkerHits + ' 处自然逻辑衔接词，段内过渡较顺畅。');
    if (!strengths.length) strengths.push('已完成真实动笔产出，迈出了突破写作 5.0 瓶颈的关键一步！');

    const fixes = [];
    if (wc < minTarget) fixes.push('补足字数至 ' + minTarget + ' 词以上，避免 Task Response 被直接压分。');
    if (paragraphs.length < 3) fixes.push('拆分为“引言 + 2 个主题明确的主体段 + 结论”四段结构。');
    if (linkerHits < 2) fixes.push('增加逻辑连接词（However / Consequently / Whereas / For instance）串联因果链。');
    if (complexHits < 3) fixes.push('在主体段中加入 2–3 句定语/让步从句，提升 GRA 句式多样性。');

    const deltaNote = (isRewrite && prevFeedback && overall > prevFeedback.overallBand)
      ? ('（较初稿提升 +' + (overall - prevFeedback.overallBand).toFixed(1) + ' Band！）')
      : '';

    return sanitizeFeedback({
      source: 'local_fallback',
      overallBand: overall,
      scores: { TR: TR, CC: CC, LR: LR, GRA: GRA },
      summary: '【离线估算 · Band ' + overall.toFixed(1) + '（封顶 6.0，不写入正式写作水平）】' + deltaNote + ' 字数 ' + wc + ' 词、分 ' + paragraphs.length + ' 段、衔接词 ' + linkerHits + ' 处。配置右上角 AI 接口后可获得官方四项深度精批。',
      strengths: strengths,
      priorityFixes: fixes,
      sentenceEdits: edits,
      problemParagraphTip: paragraphs.length >= 2
        ? '重修重点：优先对照上方逐句批改重写你的主体段（强化 Topic Sentence + 因果解释 + 具体例子，并替换重复基础词）。'
        : '重修重点：把当前草稿拆成清晰分段，并按逐句批改修正语法和用词后重新提交。'
    });
  }

  /* ==================== Grade & Record Version History ==================== */
  async function gradeEssay(taskType, promptObj, essayText, isRewrite, prevFeedback, signal) {
    const canAi = Boolean(global.SpireAPI && global.SpireAPI.isReady && global.SpireAPI.isReady() && global.SpireAPI.evaluateWritingEssay);
    if (canAi) {
      try {
        const aiRes = await global.SpireAPI.evaluateWritingEssay({
          taskType: taskType,
          prompt: promptObj.prompt + (promptObj.dataTable ? ('\nData: ' + JSON.stringify(promptObj.dataTable)) : ''),
          essay: essayText,
          version: isRewrite ? 2 : 1,
          previousFeedback: prevFeedback || null,
          signal: signal
        });
        const cleanAi = sanitizeFeedback(Object.assign({ source: 'ai' }, aiRes));
        // Verify AI sentenceEdits.original quotes actually come from the candidate's essay (prevents skipping rewrite check via hallucinated quotes!)
        const normEssay = normalizeSentenceForMatch(essayText);
        const groundedEdits = (cleanAi.sentenceEdits || []).filter(function (ed) {
          const orig = normalizeSentenceForMatch(ed && ed.original);
          return orig.length >= 10 && normEssay.includes(orig);
        });
        if (!groundedEdits.length) {
          const fbFallback = evaluateLocally(taskType, promptObj, essayText, isRewrite, prevFeedback);
          fbFallback.summary = '（AI 返回的逐句引文未能在原文中定位，已自动切回本地规则精诊） ' + fbFallback.summary;
          return fbFallback;
        }
        cleanAi.sentenceEdits = groundedEdits;
        return cleanAi;
      } catch (err) {
        if (err && err.name === 'AbortError') throw err;
        const fb = evaluateLocally(taskType, promptObj, essayText, isRewrite, prevFeedback);
        fb.summary = '（AI 批改临时不可用：' + (err && err.message ? err.message : '网络异常') + '，已自动切回本地规则精诊） ' + fb.summary;
        return fb;
      }
    }
    return evaluateLocally(taskType, promptObj, essayText, isRewrite, prevFeedback);
  }

  function archiveCompletedEssay(draft) {
    if (!draft || !draft.v1Feedback || !draft.v2Feedback) return { ok: false };
    const st = loadStore();
    const prompt = getPromptById(draft.promptId, draft.taskType, draft.date);
    const entry = {
      id: 'essay_' + Date.now().toString(36),
      date: draft.date || formatDateKey(new Date()),
      taskType: draft.taskType,
      promptId: prompt.id,
      promptTitle: prompt.title,
      versions: [
        {
          version: 1,
          text: draft.v1Text,
          wordCount: countWords(draft.v1Text),
          band: draft.v1Feedback.overallBand,
          scores: Object.assign({}, draft.v1Feedback.scores),
          source: draft.v1Feedback.source,
          ts: draft.updatedAt || new Date().toISOString()
        },
        {
          version: 2,
          text: draft.v2Text,
          wordCount: countWords(draft.v2Text),
          band: draft.v2Feedback.overallBand,
          scores: Object.assign({}, draft.v2Feedback.scores),
          source: draft.v2Feedback.source,
          ts: new Date().toISOString()
        }
      ],
      latestBand: draft.v2Feedback.overallBand,
      latestSource: draft.v2Feedback.source,
      improvedDelta: Number((draft.v2Feedback.overallBand - draft.v1Feedback.overallBand).toFixed(1))
    };
    st.essays.unshift(entry);
    if (st.essays.length > 40) st.essays.length = 40;
    const slotKey = getDraftSlotKey(Boolean(draft.fromDaily));
    st[slotKey] = Object.assign({}, draft, { phase: 'done', updatedAt: new Date().toISOString() });
    const saveRes = saveStore(st);
    return { ok: saveRes.ok, entry: entry, essaysCount: st.essays.length };
  }

  function getScoreCurve() {
    const st = loadStore();
    const pts = [];
    // Oldest -> newest for left-to-right curve plotting
    const chron = st.essays.slice().reverse();
    chron.forEach(function (essay) {
      (essay.versions || []).forEach(function (v) {
        pts.push({
          date: essay.date,
          taskType: essay.taskType,
          promptTitle: essay.promptTitle,
          version: v.version,
          band: v.band,
          source: v.source,
          scores: v.scores
        });
      });
    });
    return pts;
  }

  function getSummary() {
    const st = loadStore();
    const latest = st.essays[0] || null;
    const latestAi = st.essays.find(function (e) { return e.latestSource === 'ai'; }) || null;
    const totalImproved = st.essays.filter(function (e) { return e.improvedDelta > 0; }).length;
    return {
      totalEssays: st.essays.length,
      latestBand: latest ? latest.latestBand : null,
      latestSource: latest ? latest.latestSource : null,
      latestAiBand: latestAi ? latestAi.latestBand : null,
      latestDelta: latest ? latest.improvedDelta : 0,
      improvedCount: totalImproved,
      essays: st.essays,
      curve: getScoreCurve(),
      activeDraft: st.activeStandaloneDraft || st.activeDailyDraft || null,
      activeDailyDraft: st.activeDailyDraft,
      activeStandaloneDraft: st.activeStandaloneDraft
    };
  }

  global.SpireWriting = {
    STORAGE_KEY: STORAGE_KEY,
    SCHEMA_VERSION: SCHEMA_VERSION,
    MIN_DRAFT_WORDS: MIN_DRAFT_WORDS,
    OFFLINE_BAND_CAP: OFFLINE_BAND_CAP,
    TASK1_PROMPTS: TASK1_PROMPTS,
    TASK2_PROMPTS: TASK2_PROMPTS,
    setStorageErrorHandler: setStorageErrorHandler,
    formatDateKey: formatDateKey,
    countWords: countWords,
    getPromptsByType: getPromptsByType,
    getPromptById: getPromptById,
    loadStore: loadStore,
    saveStore: saveStore,
    getActiveDraft: getActiveDraft,
    getOrCreateDraft: getOrCreateDraft,
    updateActiveDraft: updateActiveDraft,
    validateDraftSubmission: validateDraftSubmission,
    computeRevisionStats: computeRevisionStats,
    validateRewriteSubmission: validateRewriteSubmission,
    evaluateLocally: evaluateLocally,
    gradeEssay: gradeEssay,
    archiveCompletedEssay: archiveCompletedEssay,
    getScoreCurve: getScoreCurve,
    getSummary: getSummary
  };
})(window);
