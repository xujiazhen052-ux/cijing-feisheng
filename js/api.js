(function (global) {
  'use strict';

  const STORAGE_KEY = 'synonym_spire_api_cfg_v1';

  const GEMINI_MODELS = [
    { value: 'gemini-helium', label: 'gemini-helium · 极速轻量默认（推荐实时出题）' },
    { value: 'gemini-4-neon', label: 'gemini-4-neon · 旗舰推理与高质量精析' },
    { value: 'gemini-4-carbon', label: 'gemini-4-carbon · 深度学术出题' },
    { value: 'gemini-3.5-flash-lite', label: 'gemini-3.5-flash-lite · 超低成本高频刷题' },
    { value: 'gemini-3.1-flash-lite', label: 'gemini-3.1-flash-lite · 轻快经济' }
  ];

  const AGY_MODELS = [
    { value: '', label: '默认模型（跟随本地 agy 设置）' },
    { value: 'gemini-4-hydrogen-low', label: 'Gemini 4 Hydrogen (Low) · 极速出题' },
    { value: 'gemini-4-hydrogen-medium', label: 'Gemini 4 Hydrogen (Medium) · 均衡快速' },
    { value: 'gemini-4-carbon-medium', label: 'Gemini 4 Carbon (Medium) · 深度剖析' },
    { value: 'gemini-4-neon-medium', label: 'Gemini 4 Neon (Medium) · 旗舰推理' }
  ];

  const DEFAULT_CFG = {
    protocol: 'gemini', // 'gemini' | 'openai' | 'antigravity'
    apiKey: '',
    baseUrl: 'https://generativelanguage.googleapis.com',
    model: 'gemini-helium',
    agyModel: '',
    autoAiRooms: false,
    targetBand: '6.5',
    customTopic: '学术随机（环境/科技/历史/校园/生物）'
  };

  function loadConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return Object.assign({}, DEFAULT_CFG);
      const parsed = JSON.parse(raw);
      return Object.assign({}, DEFAULT_CFG, parsed);
    } catch (e) {
      return Object.assign({}, DEFAULT_CFG);
    }
  }

  function saveConfig(partial) {
    const cur = loadConfig();
    const next = Object.assign({}, cur, partial);
    if (!['gemini', 'openai', 'antigravity'].includes(next.protocol)) {
      next.protocol = 'gemini';
    }
    next.apiKey = String(next.apiKey || '').trim();
    next.baseUrl = String(next.baseUrl || '').trim().replace(/\/+$/, '');
    next.model = String(next.model || 'gemini-helium').trim();
    next.agyModel = String(next.agyModel || '').trim();
    next.autoAiRooms = Boolean(next.autoAiRooms);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return next;
  }

  function isReady(cfgOverride) {
    const cfg = cfgOverride || loadConfig();
    if (cfg.protocol === 'antigravity') return !isStaticWebMode();
    return Boolean(cfg.apiKey && cfg.model && (cfg.protocol === 'gemini' || cfg.baseUrl));
  }

  function extractJson(rawText) {
    const text = String(rawText || '').trim();
    const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidate = fence ? fence[1].trim() : text;
    try {
      return JSON.parse(candidate);
    } catch (e) {
      const startObj = candidate.indexOf('{');
      const endObj = candidate.lastIndexOf('}');
      if (startObj >= 0 && endObj > startObj) {
        return JSON.parse(candidate.slice(startObj, endObj + 1));
      }
      throw new Error('模型返回的不是合法 JSON，请重试或更换更稳定的模型。');
    }
  }

  async function callGeminiInteractions(cfg, systemPrompt, userPrompt, jsonMode) {
    const base = (cfg.baseUrl || 'https://generativelanguage.googleapis.com').replace(/\/+$/, '');
    const endpoint = /\/v1(beta)?\/interactions$/.test(base)
      ? base
      : (/\/v1(beta)?$/.test(base) ? base + '/interactions' : base + '/v1/interactions');

    const body = {
      model: cfg.model || 'gemini-helium',
      input: userPrompt,
      store: false
    };
    if (systemPrompt) body.system_instruction = systemPrompt;
    if (jsonMode) {
      body.response_format = { type: 'text', mime_type: 'application/json' };
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': cfg.apiKey
      },
      body: JSON.stringify(body)
    });

    const data = await res.json().catch(function () { return {}; });
    if (!res.ok) {
      const errMsg = (data && data.error && data.error.message) ? data.error.message : ('Gemini HTTP ' + res.status);
      throw new Error(errMsg);
    }

    if (Array.isArray(data.steps)) {
      const chunks = [];
      for (let i = data.steps.length - 1; i >= 0; i--) {
        const st = data.steps[i];
        if (st && st.type === 'model_output' && Array.isArray(st.content)) {
          const t = st.content.filter(function (c) { return c && c.type === 'text' && c.text; }).map(function (c) { return c.text; }).join('');
          if (t) {
            chunks.unshift(t);
            break;
          }
        }
      }
      if (chunks.length) return chunks.join('\n').trim();
    }
    if (typeof data.output_text === 'string' && data.output_text.trim()) {
      return data.output_text.trim();
    }
    throw new Error('Gemini API 未返回有效文本内容，请检查模型名与配额。');
  }

  async function callOpenAICompat(cfg, systemPrompt, userPrompt, jsonMode) {
    const base = (cfg.baseUrl || 'https://api.openai.com').replace(/\/+$/, '');
    const endpoint = /\/chat\/completions$/.test(base)
      ? base
      : (/\/v1$/.test(base) ? base + '/chat/completions' : base + '/v1/chat/completions');

    const messages = [];
    if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
    messages.push({ role: 'user', content: userPrompt });

    const payload = {
      model: cfg.model,
      messages: messages,
      temperature: 0.6
    };
    if (jsonMode) {
      payload.response_format = { type: 'json_object' };
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + cfg.apiKey
      },
      body: JSON.stringify(payload)
    });

    const data = await res.json().catch(function () { return {}; });
    if (!res.ok) {
      const errMsg = (data && data.error && data.error.message) ? data.error.message : ('OpenAI 兼容接口 HTTP ' + res.status);
      throw new Error(errMsg);
    }
    const text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (!text) throw new Error('接口未返回有效内容。');
    return String(text).trim();
  }

  function getSpireToken() {
    try {
      const m = document.querySelector('meta[name="spire-token"]');
      const val = m ? String(m.getAttribute('content') || '').trim() : '';
      return val && val !== '<!--SPIRE_TOKEN-->' ? val : '';
    } catch (e) {
      return '';
    }
  }

  async function callAntigravityBridge(cfg, systemPrompt, userPrompt) {
    const origin = (window.location && /^https?:\/\//.test(window.location.origin))
      ? window.location.origin
      : 'http://127.0.0.1:4188';
    const headers = { 'Content-Type': 'application/json' };
    const tok = getSpireToken();
    if (tok) headers['X-Spire-Token'] = tok;
    const res = await fetch(origin + '/api/antigravity/chat', {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({
        systemPrompt: systemPrompt,
        prompt: userPrompt,
        agyModel: cfg.agyModel || ''
      })
    });
    const data = await res.json().catch(function () { return {}; });
    if (!res.ok) {
      throw new Error((data && data.message) ? data.message : ('本地桥接错误 HTTP ' + res.status));
    }
    return String(data.text || '').trim();
  }

  async function requestText(systemPrompt, userPrompt, opts) {
    const options = opts || {};
    const cfg = options.configOverride || loadConfig();
    const jsonMode = Boolean(options.jsonMode);

    if (cfg.protocol === 'antigravity') {
      return await callAntigravityBridge(cfg, systemPrompt, userPrompt);
    }
    if (!cfg.apiKey) {
      throw new Error('尚未填写 API Key，请先点击右上角「API 设置」完成配置。');
    }
    if (cfg.protocol === 'openai') {
      return await callOpenAICompat(cfg, systemPrompt, userPrompt, jsonMode);
    }
    return await callGeminiInteractions(cfg, systemPrompt, userPrompt, jsonMode);
  }

  function isHttpOrigin() {
    return Boolean(window.location && /^https?:\/\//.test(window.location.origin));
  }

  function isStaticWebMode() {
    return Boolean(global.SPIRE_CONFIG && global.SPIRE_CONFIG.deployMode === 'web');
  }

  async function checkServerHealth() {
    if (isStaticWebMode() || !isHttpOrigin()) {
      return { server: false, staticWeb: isStaticWebMode(), agyInstalled: false, audioCount: 0, mistakeBookOk: false, ttsReady: false, ttsVoice: '' };
    }
    try {
      const res = await fetch('/api/health', { method: 'GET' });
      if (!res.ok) return { server: false, agyInstalled: false, audioCount: 0, mistakeBookOk: false };
      const data = await res.json();
      return {
        server: true,
        agyInstalled: Boolean(data.agyInstalled),
        version: data.version || '',
        audioCount: Number(data.audioCount || 0),
        mistakeBookOk: Boolean(data.mistakeBookOk),
        ttsReady: Boolean(data.ttsReady),
        ttsVoice: String(data.ttsVoice || '')
      };
    } catch (e) {
      return { server: false, agyInstalled: false, audioCount: 0, mistakeBookOk: false };
    }
  }

  async function fetchCambridgeLibrary() {
    if (isStaticWebMode() || !isHttpOrigin()) return [];
    try {
      const res = await fetch('/api/library/books');
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data.books) ? data.books : [];
    } catch (e) {
      return [];
    }
  }

  async function fetchCambridgeAudioList() {
    if (isStaticWebMode() || !isHttpOrigin()) return [];
    try {
      const res = await fetch('/api/audio/list');
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data.tracks) ? data.tracks : [];
    } catch (e) {
      return [];
    }
  }

  async function syncMistakesToNotebook(markdown) {
    const headers = { 'Content-Type': 'application/json' };
    const tok = getSpireToken();
    if (tok) headers['X-Spire-Token'] = tok;
    const res = await fetch('/api/mistakes/sync', {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({ markdown: markdown })
    });
    const data = await res.json().catch(function () { return {}; });
    if (!res.ok || !data.ok) {
      throw new Error(data.message || '同步失败，请确认通过本地脚本启动游戏。');
    }
    return data;
  }

  async function testConnection(cfgOverride) {
    const reply = await requestText(
      'You are an IELTS exam engine check. Reply in 1 short JSON object: {"status":"ok","note":"ready"}',
      'Ping test for Synonym Spire.',
      { configOverride: cfgOverride, jsonMode: true }
    );
    return reply;
  }

  async function generateEncounter(mode, options) {
    const cfg = loadConfig();
    const band = (options && options.band) || cfg.targetBand || '6.5';
    const topic = (options && options.topic) || cfg.customTopic || '学术随机';
    const weakWords = (options && options.weakWords) ? options.weakWords.slice(0, 6).join(', ') : '';

    const system = 'You are an expert IELTS Academic Listening & Reading test writer. Output strictly valid JSON matching the exact schema requested, with no markdown prose outside JSON. Explanations must be concise Chinese with exact English paraphrase citations.';

    let prompt = '';
    if (mode === 'listening_dictation') {
      prompt = [
        `Create 1 authentic IELTS Listening Part 1 or Part 4 dictation item for target Band ${band}. Topic preference: ${topic}.`,
        weakWords ? `Try to incorporate or test a similar trap to these past mistakes: ${weakWords}.` : '',
        'Include a realistic IELTS trap (double consonant, plural -s, distractor correction, or academic spelling).',
        'Return JSON ONLY with exact keys:',
        '{"part":"Part 1 or Part 4","topic":"短中文话题","band":6.5,"sentenceBefore":"English text before blank ","sentenceAfter":" English text after blank.","wordLimit":"ONE WORD ONLY","spoken":"Natural 20-35 word IELTS spoken audio sentence containing the exact answer plus a subtle paraphrase or distractor.","answers":["exactanswer"],"displayAnswer":"ExactAnswer","trapType":"短中文标签如双写字母/单复数/干扰修正","hint":"一句话拼写提示（不直接泄露答案）","explanation":"简明中文解析+同义替换","paraphrase":{"stem":"question stem phrase","match":"spoken paraphrase"}}'
      ].join('\n');
    } else if (mode === 'listening_distractor') {
      prompt = [
        `Create 1 authentic IELTS Listening Part 2 or Part 3 distractor-trap multiple choice question for target Band ${band}. Topic: ${topic}.`,
        'Must have 3 spoken lines where the first 1-2 lines mention bait options and the final line uses a clear IELTS turn signal (Actually / However / Rather than / On second thought) to reveal the true paraphrased answer.',
        'Return JSON ONLY with exact keys:',
        '{"part":"Part 3","topic":"短中文话题","band":6.5,"question":"Clear IELTS MCQ stem?","lines":[{"speaker":"Speaker A","text":"...","isTurnSignal":false},{"speaker":"Speaker B","text":"...","isTurnSignal":false},{"speaker":"Speaker A","text":"...","isTurnSignal":true}],"options":["Option A","Option B","Option C","Option D"],"correctIndex":2,"turnSignalWord":"However / Actually","trapExplanation":"简明中文拆解前两个干扰项为何错、最终替换是什么","paraphrase":{"stem":"correct option phrase","match":"spoken phrase"}}'
      ].join('\n');
    } else if (mode === 'reading_tfng') {
      prompt = [
        `Create 1 authentic IELTS Academic Reading mini-passage (exactly 5 numbered sentences, 110-145 words total) with 3 statements (1 TRUE, 1 FALSE, 1 NOT GIVEN in shuffled order) for target Band ${band}. Topic: ${topic}.`,
        'FALSE must directly contradict a sentence; NOT GIVEN must introduce an unmentioned comparison/motive.',
        'Return JSON ONLY with exact keys:',
        '{"topic":"短中文话题","title":"Academic Passage Title","band":6.5,"sentences":[{"idx":1,"text":"..."},{"idx":2,"text":"..."},{"idx":3,"text":"..."},{"idx":4,"text":"..."},{"idx":5,"text":"..."}],"claims":[{"statement":"...","verdict":"TRUE","evidenceIdx":2,"stemTerm":"...","passageTerm":"...","explanation":"简明中文解析"},{"statement":"...","verdict":"FALSE","evidenceIdx":4,"stemTerm":"...","passageTerm":"...","explanation":"简明中文解析"},{"statement":"...","verdict":"NOT GIVEN","evidenceIdx":null,"stemTerm":"...","passageTerm":"未提及","explanation":"简明中文解析"}]}'
      ].join('\n');
    } else if (mode === 'reading_heading') {
      prompt = [
        `Create 1 authentic IELTS Academic Reading "List of Headings / Main Idea Match" paragraph (85-115 words) for target Band ${band}. Topic: ${topic}.`,
        'Include 4 heading options (1 exact main-idea match, 3 tempting detail/misleading distractors).',
        'Return JSON ONLY with exact keys:',
        '{"topic":"段落主旨 · 短中文话题","band":6.5,"paragraph":"Academic English paragraph...","options":["Heading A","Heading B","Heading C","Heading D"],"correctIndex":0,"anchorQuote":"Key phrase from paragraph","explanation":"简明中文解析","paraphrase":{"stem":"heading key phrase","match":"paragraph key phrase"}}'
      ].join('\n');
    } else if (mode === 'reading_summary') {
      prompt = [
        `Create 1 authentic IELTS Academic Reading Summary Completion (with 6-word box) item for target Band ${band}. Topic: ${topic}.`,
        'Include 3 short academic paragraphs labelled A, B, C (total 110-145 words) and 2 summary-completion blanks with a 6-word wordBank each.',
        'Return JSON ONLY with exact keys:',
        '{"subtype":"summary_fill","inputMode":"wordbank","topic":"摘要填空 · 短中文话题","title":"Academic Title","band":6.5,"paragraphs":[{"label":"A","text":"..."},{"label":"B","text":"..."},{"label":"C","text":"..."}],"tasks":[{"prompt":"从词库选词填入摘要空格：","summaryBefore":"... ","summaryAfter":" ...","wordBank":["ans1","d1","d2","d3","d4","d5"],"displayAnswer":"ans1","evidencePara":"B","stemTerm":"...","passageTerm":"...","explanation":"简明中文解析","analysis":{"locate":"...","paraphrase":"...","trap":"..."}},{"prompt":"完成摘要第二空：","summaryBefore":"... ","summaryAfter":" ...","wordBank":["ans2","d1","d2","d3","d4","d5"],"displayAnswer":"ans2","evidencePara":"C","stemTerm":"...","passageTerm":"...","explanation":"简明中文解析","analysis":{"locate":"...","paraphrase":"...","trap":"..."}}]}'
      ].join('\n');
    } else {
      prompt = [
        `Create 1 IELTS Listening & Reading high-frequency synonym-paraphrase set (exactly 4 distinct pairs) for target Band ${band}. Topic: ${topic}.`,
        weakWords ? `Bonus if thematically related to: ${weakWords}.` : '',
        'Return JSON ONLY with exact keys:',
        '{"topic":"短中文话题","band":6.5,"pairs":[{"stem":"exam question phrase","match":"passage/audio paraphrase","note":"简短中文释义"},{"stem":"...","match":"...","note":"..."},{"stem":"...","match":"...","note":"..."},{"stem":"...","match":"...","note":"..."}]}'
      ].join('\n');
    }

    const raw = await requestText(system, prompt, { jsonMode: true });
    const parsed = extractJson(raw);
    const stamp = 'ai_' + Date.now() + '_' + Math.floor(Math.random() * 999);
    parsed.id = stamp;
    parsed.isAiGenerated = true;

    if (mode === 'listening_dictation') {
      if (!parsed.spoken || !Array.isArray(parsed.answers) || !parsed.answers.length) {
        throw new Error('AI 听写题缺少必要字段');
      }
    } else if (mode === 'listening_distractor') {
      if (!Array.isArray(parsed.lines) || !Array.isArray(parsed.options) || typeof parsed.correctIndex !== 'number') {
        throw new Error('AI 干扰选择题结构不完整');
      }
    } else if (mode === 'reading_tfng') {
      if (!Array.isArray(parsed.sentences) || !Array.isArray(parsed.claims) || !parsed.claims.length) {
        throw new Error('AI 阅读 T/F/NG 结构不完整');
      }
      parsed.claims.forEach(function (c, idx) {
        c.id = stamp + '_c' + idx;
        c.verdict = String(c.verdict || '').toUpperCase().trim();
        if (!['TRUE', 'FALSE', 'NOT GIVEN'].includes(c.verdict)) c.verdict = 'NOT GIVEN';
      });
    } else if (mode === 'reading_summary') {
      if (!Array.isArray(parsed.paragraphs) || !Array.isArray(parsed.tasks) || !parsed.tasks.length) {
        throw new Error('AI 摘要精填结构不完整');
      }
      parsed.subtype = parsed.subtype || 'summary_fill';
      parsed.inputMode = parsed.inputMode || 'wordbank';
      parsed.tasks.forEach(function (t, idx) { t.id = stamp + '_t' + idx; });
    } else if (mode === 'reading_synonym') {
      if (!Array.isArray(parsed.pairs) || parsed.pairs.length < 3) {
        throw new Error('AI 同义替换组不足 3 对');
      }
      parsed.pairs = parsed.pairs.slice(0, 4);
    }

    return parsed;
  }

  async function diagnoseMistake(contextObj) {
    const system = '你是专攻雅思听读 5.5 冲 6.5 的教练。请用极其精炼的中文给出 3 点微诊断：1. 掉坑原因（不超过 35 字）2. 核心同义替换或拼写锚点 3. 考场避坑口诀（1 句话）。不要写废话和客套。';
    const userPrompt = [
      '题型：' + (contextObj.modeLabel || ''),
      '题目/原文：' + (contextObj.prompt || ''),
      '考生答案：' + (contextObj.userAnswer || ''),
      '正确答案：' + (contextObj.correctAnswer || ''),
      '已有备注：' + (contextObj.note || '')
    ].join('\n');
    return await requestText(system, userPrompt, { jsonMode: false });
  }

  global.SpireAPI = {
    GEMINI_MODELS: GEMINI_MODELS,
    AGY_MODELS: AGY_MODELS,
    loadConfig: loadConfig,
    saveConfig: saveConfig,
    isReady: isReady,
    isStaticWebMode: isStaticWebMode,
    checkServerHealth: checkServerHealth,
    fetchCambridgeLibrary: fetchCambridgeLibrary,
    fetchCambridgeAudioList: fetchCambridgeAudioList,
    syncMistakesToNotebook: syncMistakesToNotebook,
    testConnection: testConnection,
    generateEncounter: generateEncounter,
    diagnoseMistake: diagnoseMistake
  };
})(window);
