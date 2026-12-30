(function (global) {
  'use strict';

  const STORAGE_KEY = 'synonym_spire_vocab_v1';
  const VOLUME_SIZE = 50;

  // IELTS accepts both US and UK spellings seamlessly
  const SPELL_VARIANTS = [
    ['labor', 'labour'], ['favor', 'favour'], ['honor', 'honour'], ['flavor', 'flavour'],
    ['behavior', 'behaviour'], ['neighborhood', 'neighbourhood'], ['color', 'colour'],
    ['humor', 'humour'], ['rumor', 'rumour'], ['harbor', 'harbour'], ['vigor', 'vigour'],
    ['organization', 'organisation'], ['organize', 'organise'], ['analyze', 'analyse'],
    ['recognize', 'recognise'], ['apologize', 'apologise'], ['criticize', 'criticise'],
    ['emphasize', 'emphasise'], ['prioritize', 'prioritise'], ['socialize', 'socialise'],
    ['characterize', 'characterise'], ['maximize', 'maximise'], ['realize', 'realise'],
    ['civilization', 'civilisation'], ['defense', 'defence'], ['offense', 'offence'],
    ['fiber', 'fibre'], ['kilometer', 'kilometre'], ['center', 'centre'], ['meter', 'metre'],
    ['enroll', 'enrol'], ['fulfill', 'fulfil'], ['traveler', 'traveller'], ['aging', 'ageing'],
    ['adviser', 'advisor'], ['pediatrician', 'paediatrician'], ['program', 'programme'],
    ['catalog', 'catalogue'], ['dialog', 'dialogue'], ['gray', 'grey'], ['practice', 'practise'],
    ['license', 'licence'], ['canceled', 'cancelled'], ['labeled', 'labelled'],
    ['modeling', 'modelling'], ['counselor', 'counsellor'], ['jewelry', 'jewellery'],
    ['tire', 'tyre'], ['airplane', 'aeroplane'], ['artifact', 'artefact'], ['skeptical', 'sceptical']
  ];

  const VARIANT_MAP = {};
  SPELL_VARIANTS.forEach(function (pair) {
    const a = pair[0], b = pair[1];
    if (!VARIANT_MAP[a]) VARIANT_MAP[a] = [];
    if (!VARIANT_MAP[b]) VARIANT_MAP[b] = [];
    VARIANT_MAP[a].push(b);
    VARIANT_MAP[b].push(a);
  });

  // IELTS Listening High-Frequency Scenario Weighting Dictionary (Part 1-4 core spelling/auditory traps)
  const LISTENING_SCENARIOS = [
    { name: '租房与设施', words: ['accommodation','apartment','available','balcony','basement','budget','cash','deposit','district','electricity','equipment','facility','furniture','heating','household','housing','insurance','kitchen','lease','local','location','maintenance','neighborhood','parking','property','quiet','rent','repair','resident','security','shared','suburb','tenant','utilities'] },
    { name: '校园与课程', words: ['academic','application','assignment','assistant','attend','certificate','colleague','course','credit','curriculum','deadline','degree','department','dictionary','discussion','education','educational','enrollment','essay','exam','feedback','graduate','journal','laboratory','lecture','library','material','module','online','orientation','participant','professor','project','qualification','reading','recommend','recommendation','register','registration','research','researcher','schedule','seminar','session','textbook','tuition','tutorial','workshop'] },
    { name: '交通与旅游', words: ['adventure','airport','arrival','avenue','bicycle','booking','branch','bridge','cancel','cancellation','coach','commute','delay','departure','destination','distance','exhibition','flight','gallery','guide','harbor','hotel','information','insurance','itinerary','journey','lane','luggage','museum','passenger','passport','platform','railway','reception','reserve','route','schedule','sightseeing','station','subway','ticket','tour','tourism','traffic','transfer','transport','travel','vehicle','visitor'] },
    { name: '医疗与健康', words: ['allergy','anxiety','appointment','balance','calorie','clinic','condition','depression','diet','disease','doctor','emergency','emotional','energy','exercise','fitness','habit','health','healthy','hospital','illness','injury','medical','medicine','mental','muscle','nutrition','obesity','patient','pharmacy','physical','prescription','protein','recovery','relax','sleep','stress','symptom','therapy','treatment','vitamin','weight'] },
    { name: '职场与财务', words: ['account','agency','agent','annual','apply','benefit','bonus','budget','business','career','charge','client','company','consumer','contact','contract','cost','customer','demand','discount','economy','economic','employee','employer','entrepreneur','executive','expense','experience','fee','finance','financial','firm','fund','hire','income','industry','interview','investment','invoice','labor','management','manager','manufacturer','market','marketing','meeting','office','opportunity','organization','partner','payment','performance','policy','price','product','productivity','professional','profit','promote','purchase','quality','receipt','refund','salary','saving','service','shift','staff','strategy','supply','tax','training','volunteer','workplace'] },
    { name: '环境与学术', words: ['adapt','agriculture','analysis','analyze','animal','atmosphere','biodiversity','carbon','climate','coastal','community','conservation','consume','consumption','crisis','crop','current','damage','data','debate','decade','decline','destroy','development','diversity','ecology','ecosystem','effect','emission','endangered','energy','environment','environmental','evidence','experiment','explore','extinct','factor','finding','forest','fossil','fuel','genetic','global','growth','habitat','harm','harmful','impact','increase','innovation','interact','interaction','issue','landscape','marine','measure','method','migration','natural','nature','ocean','organic','outcome','pattern','planet','plant','plastic','pollution','population','potential','power','preserve','process','protection','rainfall','rare','recycle','reduce','region','release','renewable','resource','response','result','reveal','risk','river','sample','science','scientific','sea','season','significant','soil','solar','solution','source','species','statistics','structure','study','survey','sustainable','system','temperature','theory','threat','trend','urban','variety','water','weather','wild','wildlife'] }
  ];

  const SCENARIO_MAP = {};
  LISTENING_SCENARIOS.forEach(function (sc) {
    sc.words.forEach(function (w) {
      const k = w.toLowerCase();
      if (!SCENARIO_MAP[k]) SCENARIO_MAP[k] = sc.name;
    });
  });

  function getListeningScenario(word) {
    return SCENARIO_MAP[String(word || '').toLowerCase()] || '';
  }

  function getListeningWeight(item) {
    if (!item || !item.w) return 1;
    const w = item.w.toLowerCase();
    let score = 1;
    if (SCENARIO_MAP[w]) score += 2.2;
    if (/([a-z])\1/.test(w)) score += 0.5; // Double-letter spelling traps (accommodation, recommend, committee...)
    if (item.c === 'B1' || item.c === 'B2') score += 0.4;
    if (progress.wrongMap[w] && progress.wrongMap[w].needReview) score += 2.5;
    return Number((score * (1 + Math.log10(Math.max(1, item.f || 1)))).toFixed(2));
  }

  function getBank() {
    return Array.isArray(global.SpireVocabBank) ? global.SpireVocabBank : [];
  }

  function defaultProgress() {
    return {
      mastered: {},        // { wordLower: true }
      wrongMap: {},        // { wordLower: { count, lastTyped, lastAt, needReview } }
      volumeIndex: 0,      // 0..32
      cefrFilter: 'ALL',   // 'ALL' | 'A1-A2' | 'B1' | 'B2' | 'C1-C2'
      mode: 'volume',      // 'volume' | 'cefr' | 'wrong'
      shuffle: false,
      skipMastered: false,
      showMeaning: true,
      flashMs: 2200,
      totalCorrect: 0,
      firstTryCorrect: 0,
      totalAttempts: 0,
      bestStreak: 0
    };
  }

  function loadProgress() {
    let raw = null;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultProgress();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        if (global.SpireEngine && global.SpireEngine.backupCorruptStorage) global.SpireEngine.backupCorruptStorage(STORAGE_KEY, raw);
        return defaultProgress();
      }
      const merged = Object.assign(defaultProgress(), parsed);
      merged.mastered = parsed.mastered && typeof parsed.mastered === 'object' ? parsed.mastered : {};
      merged.wrongMap = parsed.wrongMap && typeof parsed.wrongMap === 'object' ? parsed.wrongMap : {};
      return merged;
    } catch (e) {
      if (raw && global.SpireEngine && global.SpireEngine.backupCorruptStorage) global.SpireEngine.backupCorruptStorage(STORAGE_KEY, raw);
      return defaultProgress();
    }
  }

  function saveProgress(prog) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prog));
      return true;
    } catch (e) {
      if (hooks && hooks.showToast) hooks.showToast('听写进度写入本地存储失败，请检查浏览器存储空间');
      return false;
    }
  }

  function escapeHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function shuffleArr(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }

  function normalizeWord(str) {
    return String(str || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function checkWordMatch(userInput, targetWord) {
    const u = normalizeWord(userInput);
    const t = normalizeWord(targetWord);
    if (!u) return { ok: false, variant: false };
    if (u === t) return { ok: true, variant: false };
    const alts = VARIANT_MAP[t] || [];
    if (alts.includes(u)) return { ok: true, variant: true };
    return { ok: false, variant: false };
  }

  function buildCharDiffHtml(typed, target) {
    const u = String(typed || '').trim();
    const t = String(target || '').trim();
    const maxLen = Math.max(u.length, t.length);
    let uHtml = '';
    for (let i = 0; i < maxLen; i++) {
      const uc = u[i] || '';
      const tc = t[i] || '';
      if (uc && uc.toLowerCase() === tc.toLowerCase()) {
        uHtml += '<span class="diff-ok">' + escapeHtml(uc) + '</span>';
      } else if (uc) {
        uHtml += '<span class="diff-bad">' + escapeHtml(uc) + '</span>';
      } else {
        uHtml += '<span class="diff-miss">_</span>';
      }
    }
    return uHtml;
  }

  /* ==================== Runtime State ==================== */
  let mounted = false;
  let containerEl = null;
  let hooks = {};
  let progress = loadProgress();
  let subTab = 'practice'; // 'practice' | 'browse'
  let searchQuery = '';
  let browseScope = 'current'; // 'current' | 'wrong' | 'all'

  let queue = [];
  let cursor = 0;
  let sessionStreak = 0;
  let sessionFirstTry = 0;
  let sessionDone = 0;
  let sessionXp = 0;
  let sessionErrors = 0;
  let currentWordErrors = 0;
  let currentWordStartedAt = 0;
  let currentWordPendingAttemptId = '';
  let currentWordUsedSlow = false;
  let awaitingAdvance = false;
  let sessionFinished = false;

  let flashTimerId = null;
  let advanceTimerId = null;
  let waveAnimId = null;
  let keyListenerBound = null;

  function clearTimers() {
    if (flashTimerId) { clearTimeout(flashTimerId); flashTimerId = null; }
    if (advanceTimerId) { clearTimeout(advanceTimerId); advanceTimerId = null; }
    if (waveAnimId) { cancelAnimationFrame(waveAnimId); waveAnimId = null; }
  }

  function getVolumeCount() {
    return Math.max(1, Math.ceil(getBank().length / VOLUME_SIZE));
  }

  function getVolumeSlice(volIdx) {
    const bank = getBank();
    const start = volIdx * VOLUME_SIZE;
    return bank.slice(start, start + VOLUME_SIZE);
  }

  function getSrsDueWordsList() {
    const bank = getBank();
    if (!global.SpireSRS || typeof global.SpireSRS.getDueQueue !== 'function') return getWrongWordsList();
    const dueCards = global.SpireSRS.getDueQueue(null, { kind: 'vocab' });
    const byWord = {};
    bank.forEach(function (x) { byWord[x.w.toLowerCase()] = x; });
    const out = [];
    dueCards.forEach(function (c) {
      const key = String(c.word || c.itemId || '').toLowerCase();
      if (byWord[key]) out.push(byWord[key]);
    });
    return out;
  }

  function getListeningWeightedList() {
    const bank = getBank();
    const matched = bank.filter(function (x) { return Boolean(getListeningScenario(x.w)); });
    const pool = matched.length ? matched.slice() : bank.slice(0, 200);
    pool.sort(function (a, b) { return getListeningWeight(b) - getListeningWeight(a); });
    return pool.slice(0, 120);
  }

  function getWrongWordsList() {
    const bank = getBank();
    return bank.filter(function (item) {
      const rec = progress.wrongMap[item.w.toLowerCase()];
      return Boolean(rec && rec.needReview);
    });
  }

  function getCefrList(cefrCode) {
    const bank = getBank();
    if (cefrCode === 'A1-A2') return bank.filter(function (x) { return x.c === 'A1' || x.c === 'A2'; });
    if (cefrCode === 'B1') return bank.filter(function (x) { return x.c === 'B1'; });
    if (cefrCode === 'B2') return bank.filter(function (x) { return x.c === 'B2'; });
    if (cefrCode === 'C1-C2') return bank.filter(function (x) { return x.c === 'C1' || x.c === 'C2'; });
    return bank.slice();
  }

  function buildQueue(startAtWord) {
    clearTimers();
    awaitingAdvance = false;
    sessionFinished = false;
    currentWordErrors = 0;
    sessionDone = 0;
    sessionFirstTry = 0;
    sessionErrors = 0;
    sessionXp = 0;

    let pool = [];
    if (progress.mode === 'srs_due') {
      pool = getSrsDueWordsList();
    } else if (progress.mode === 'listening_scene') {
      pool = getListeningWeightedList();
    } else if (progress.mode === 'wrong') {
      pool = getWrongWordsList();
    } else if (progress.mode === 'cefr') {
      pool = getCefrList(progress.cefrFilter);
    } else {
      pool = getVolumeSlice(progress.volumeIndex);
    }

    if (progress.skipMastered && progress.mode !== 'wrong' && progress.mode !== 'srs_due') {
      const unmastered = pool.filter(function (item) { return !progress.mastered[item.w.toLowerCase()]; });
      if (unmastered.length) pool = unmastered;
    }

    queue = progress.shuffle ? shuffleArr(pool) : pool.slice();
    cursor = 0;

    if (startAtWord) {
      const idx = queue.findIndex(function (x) { return x.w.toLowerCase() === String(startAtWord).toLowerCase(); });
      if (idx >= 0) cursor = idx;
    }
    currentWordStartedAt = Date.now();
  }

  function getCurrentWord() {
    if (!queue.length || cursor >= queue.length) return null;
    return queue[cursor];
  }

  function speakCurrentWord(rate, isAuto) {
    const item = getCurrentWord();
    if (!item || !global.SpireSound) return;
    const speed = rate || 0.94;
    global.SpireSound.speakText(item.w, {
      rate: speed,
      onAutoplayBlocked: function () {
        if (isAuto && hooks.showToast) hooks.showToast('浏览器拦截了自动发声，请按 Alt+R（或 F2）或点击「▶ 播报单词」');
      },
      onError: function () {
        if (hooks.showToast) hooks.showToast('语音播报失败，请确认本地语音服务已开启');
      }
    });
  }

  function startWaveAnim() {
    if (waveAnimId) cancelAnimationFrame(waveAnimId);
    const canvas = document.getElementById('vocabWaveCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let phase = 0;
    function draw() {
      if (!mounted || subTab !== 'practice') return;
      const el = document.getElementById('vocabWaveCanvas');
      if (!el) return;
      const w = el.width = el.clientWidth || 220;
      const h = el.height = 38;
      ctx.clearRect(0, 0, w, h);
      const speaking = global.SpireSound && global.SpireSound.isSpeaking();
      const bars = 28;
      const step = w / bars;
      for (let i = 0; i < bars; i++) {
        const amp = speaking
          ? (0.26 + 0.68 * Math.abs(Math.sin(phase * 0.14 + i * 0.5) * Math.cos(phase * 0.06 + i * 0.22)))
          : 0.14;
        const barH = Math.max(4, amp * (h - 8));
        ctx.fillStyle = speaking ? '#148f77' : 'rgba(77,108,102,0.26)';
        ctx.fillRect(i * step + 2, (h - barH) / 2, Math.max(2, step - 4), barH);
      }
      phase++;
      waveAnimId = requestAnimationFrame(draw);
    }
    draw();
  }

  /* ==================== Flash-Once-Then-Vanish Error Hint ==================== */
  function hideFlashHint() {
    if (flashTimerId) { clearTimeout(flashTimerId); flashTimerId = null; }
    const box = document.getElementById('vocabFlashBox');
    if (box) {
      box.classList.remove('visible');
      box.innerHTML = '';
      box.hidden = true;
    }
  }

  function showFlashHintOnce(item, userTyped) {
    hideFlashHint();
    const box = document.getElementById('vocabFlashBox');
    if (!box) return;
    const ms = Number(progress.flashMs) || 2200;
    const secLabel = (ms / 1000).toFixed(1);

    box.hidden = false;
    box.className = 'vocab-flash-box is-wrong visible';
    box.innerHTML =
      '<div class="vocab-flash-head">' +
        '<span class="vocab-flash-badge">拼写有误 · 瞬时提示（' + secLabel + '秒后自动消失）</span>' +
        '<span class="vocab-flash-sub">请记住字形后重新拼写，直至正确进入下一词</span>' +
      '</div>' +
      '<div class="vocab-flash-word">' + escapeHtml(item.w) + '</div>' +
      '<div class="vocab-flash-diff">你的拼写：' + buildCharDiffHtml(userTyped, item.w) + '</div>' +
      '<div class="vocab-flash-meaning">' + escapeHtml(item.m) + '</div>' +
      '<div class="vocab-flash-timer-track"><div class="vocab-flash-timer-bar" style="animation-duration:' + ms + 'ms"></div></div>';

    flashTimerId = setTimeout(function () {
      const b = document.getElementById('vocabFlashBox');
      if (b) {
        b.classList.add('fading');
        setTimeout(function () { hideFlashHint(); }, 220);
      }
    }, ms);
  }

  function showCorrectBanner(item, xpGain, isVariant, rewardNote) {
    hideFlashHint();
    const box = document.getElementById('vocabFlashBox');
    if (!box) return;
    box.hidden = false;
    box.className = 'vocab-flash-box is-ok visible';
    const extraSuffix = (isVariant ? '（英美拼写均认可）' : '') + (rewardNote ? (' · ' + rewardNote) : '');
    box.innerHTML =
      '<div class="vocab-flash-head">' +
        '<span class="vocab-flash-badge ok">✓ 拼写正确 · +' + xpGain + ' 修为' + escapeHtml(extraSuffix) + '</span>' +
        '<span class="vocab-flash-sub">即将进入下一词…</span>' +
      '</div>' +
      '<div class="vocab-flash-word ok">' + escapeHtml(item.w) + ' <span class="vocab-cefr-pill">' + escapeHtml(item.c) + '</span></div>' +
      '<div class="vocab-flash-meaning">' + escapeHtml(item.m) + '</div>';
  }

  /* ==================== Submit Handler ==================== */
  function handleSubmit() {
    if (awaitingAdvance || sessionFinished) return;
    const item = getCurrentWord();
    const inp = document.getElementById('vocabInput');
    if (!item || !inp) return;

    const rawVal = inp.value.trim();
    if (!rawVal) {
      inp.classList.remove('vocab-shake');
      void inp.offsetWidth;
      inp.classList.add('vocab-shake');
      speakCurrentWord(0.94, false);
      inp.focus();
      return;
    }

    const res = checkWordMatch(rawVal, item.w);
    const key = item.w.toLowerCase();
    progress.totalAttempts = (progress.totalAttempts || 0) + 1;

    if (!res.ok) {
      // WRONG: flash hint once -> auto-vanish -> clear input -> stay on SAME word!
      currentWordErrors += 1;
      sessionErrors += 1;
      sessionStreak = 0;

      const prev = progress.wrongMap[key] || { count: 0, lastTyped: '', lastAt: '', needReview: true };
      prev.count += 1;
      prev.lastTyped = rawVal.slice(0, 40);
      prev.lastAt = (global.SpireEngine && global.SpireEngine.formatLocalDateKey) ? global.SpireEngine.formatLocalDateKey(new Date()) : new Date().toISOString().slice(0, 10);
      prev.needReview = true;
      progress.wrongMap[key] = prev;
      saveProgress(progress);
      if (!currentWordPendingAttemptId && global.SpireEngine && global.SpireEngine.addPendingErrorTag) {
        currentWordPendingAttemptId = 'vocab_err_' + key + '_' + Date.now().toString(36);
        global.SpireEngine.addPendingErrorTag({
          attemptId: currentWordPendingAttemptId,
          mode: 'listening_dictation',
          itemId: 'vocab:' + key,
          label: '听写词：' + item.w,
          userAnswer: rawVal.slice(0, 40),
          correctAnswer: item.w
        });
      }
      if (global.SpireSRS && typeof global.SpireSRS.recordReview === 'function') {
        global.SpireSRS.recordReview('vocab:' + key, {
          kind: 'vocab', mode: 'vocab', itemId: key, word: item.w, label: item.w,
          correct: false, errorType: 'spelling_err', trapBoost: true
        });
      }

      if (global.SpireSound) global.SpireSound.SFX.hurt();
      inp.classList.remove('vocab-shake');
      void inp.offsetWidth;
      inp.classList.add('vocab-shake');
      inp.value = '';
      inp.focus();

      showFlashHintOnce(item, rawVal);
      updateInlineStats();

      // Replay pronunciation softly so ear + visual memory reinforce together
      setTimeout(function () {
        if (mounted && !awaitingAdvance && getCurrentWord() === item) {
          speakCurrentWord(0.90, false);
        }
      }, 280);
      return;
    }

    // CORRECT: mark mastered/reviewed, apply anti-farm reward check, award Cultivation XP, advance to next word!
    awaitingAdvance = true;
    const cleanFirstTry = currentWordErrors === 0;
    const wasAlreadyMastered = Boolean(progress.mastered[key] && !(progress.wrongMap[key] && progress.wrongMap[key].needReview));
    sessionDone += 1;
    progress.totalCorrect = (progress.totalCorrect || 0) + 1;

    if (cleanFirstTry) {
      sessionFirstTry += 1;
      sessionStreak += 1;
      progress.firstTryCorrect = (progress.firstTryCorrect || 0) + 1;
      if (sessionStreak > (progress.bestStreak || 0)) progress.bestStreak = sessionStreak;
      progress.mastered[key] = true;
      if (progress.wrongMap[key]) progress.wrongMap[key].needReview = false;
    } else {
      // Spelled correctly after retry: clears current word to proceed, keeps in wrongMap for later spaced review
      progress.mastered[key] = true;
    }

    const rawXp = cleanFirstTry ? 3 : 1;
    const rf = (global.SpireDiscipline && global.SpireDiscipline.evaluateReward)
      ? global.SpireDiscipline.evaluateReward({
          itemKey: 'vocab:' + key,
          correct: true,
          alreadyMastered: wasAlreadyMastered,
          usedHint: !cleanFirstTry,
          usedSlow: currentWordUsedSlow,
          commit: true
        })
      : { factor: 1, reason: '' };
    const savedOk = saveProgress(progress);
    const xpGain = savedOk ? Math.round(rawXp * rf.factor) : 0;
    sessionXp += xpGain;
    let srsNote = '';
    const elapsedMs = Math.max(500, Date.now() - (currentWordStartedAt || Date.now()));
    if (global.SpireSRS && typeof global.SpireSRS.recordReview === 'function') {
      const srsRes = global.SpireSRS.recordReview('vocab:' + key, {
        kind: 'vocab', mode: 'vocab', itemId: key, word: item.w, label: item.w,
        correct: true, hadRetries: !cleanFirstTry, usedHint: !cleanFirstTry,
        fastClean: cleanFirstTry && !currentWordUsedSlow && elapsedMs <= 7000, errorType: 'spelling_err'
      });
      if (srsRes && srsRes.nextIntervalDays) srsNote = 'SM-2：' + srsRes.nextIntervalDays + ' 天后复测';
    }

    if (global.SpireSound) {
      if (sessionStreak > 0 && sessionStreak % 10 === 0) global.SpireSound.SFX.crit();
      else global.SpireSound.SFX.hit(Math.min(7, sessionStreak));
    }
    if (xpGain > 0 && hooks.awardCultivation) hooks.awardCultivation(xpGain, false);

    const combinedNote = [rf.reason, srsNote].filter(Boolean).join(' · ');
    showCorrectBanner(item, xpGain, res.variant, combinedNote);
    updateInlineStats();

    const advanceToNextWord = function () {
      if (!mounted) return;
      awaitingAdvance = false;
      currentWordErrors = 0;
      currentWordUsedSlow = false;
      currentWordPendingAttemptId = '';
      cursor += 1;
      if (cursor >= queue.length) {
        sessionFinished = true;
        if (global.SpireSound) global.SpireSound.SFX.victory();
        render();
      } else {
        currentWordStartedAt = Date.now();
        renderPracticeCardOnly();
        setTimeout(function () {
          if (mounted && subTab === 'practice' && !sessionFinished) speakCurrentWord(0.94, true);
        }, 120);
      }
    };

    // Mandatory Error-Cause Closure for misspelled words: 1-click tag (没听清 / 拼写错) before moving on!
    if (!cleanFirstTry && currentWordPendingAttemptId) {
      const box = document.getElementById('vocabFlashBox');
      const attToTag = currentWordPendingAttemptId;
      if (box) {
        const tagWrap = document.createElement('div');
        tagWrap.style.marginTop = '8px';
        tagWrap.innerHTML =
          '<span class="muted-note">必选错因（点一下立即进入下一词）：</span>' +
          '<button type="button" class="error-tag-chip" data-vocab-err-cause="missed_audio">没听清</button> ' +
          '<button type="button" class="error-tag-chip" data-vocab-err-cause="spelling_err">拼写错</button>';
        box.appendChild(tagWrap);
        tagWrap.querySelectorAll('[data-vocab-err-cause]').forEach(function (b) {
          b.addEventListener('click', function () {
            const cid = b.getAttribute('data-vocab-err-cause');
            if (global.SpireEngine && global.SpireEngine.tagAttemptError) global.SpireEngine.tagAttemptError(attToTag, cid);
            if (global.SpireSRS && global.SpireSRS.updateCardErrorType) global.SpireSRS.updateCardErrorType('vocab:' + key, cid);
            advanceToNextWord();
          });
        });
      }
      return;
    }

    advanceTimerId = setTimeout(advanceToNextWord, 760);
  }

  /* ==================== Rendering ==================== */
  function countMasteredIn(list) {
    let n = 0;
    for (let i = 0; i < list.length; i++) {
      if (progress.mastered[list[i].w.toLowerCase()]) n++;
    }
    return n;
  }

  function updateInlineStats() {
    const masteredTotal = Object.keys(progress.mastered).length;
    const wrongDue = getWrongWordsList().length;
    const elM = document.getElementById('vocabStatMastered');
    const elW = document.getElementById('vocabStatWrong');
    const elS = document.getElementById('vocabStatStreak');
    const elErr = document.getElementById('vocabCurAttemptNote');
    if (elM) elM.textContent = masteredTotal + ' / ' + getBank().length;
    if (elW) elW.textContent = String(wrongDue);
    if (elS) elS.textContent = String(sessionStreak);
    if (elErr) {
      elErr.textContent = currentWordErrors > 0
        ? ('本词已错 ' + currentWordErrors + ' 次 · 拼写正确后立即进入下一词')
        : '听音落笔 · 按 Enter 校验，Alt+R（或 F2）重播，Alt+S 慢读';
    }
  }

  function renderPracticeCardOnly() {
    const host = document.getElementById('vocabPracticeStage');
    if (!host) { render(); return; }
    host.innerHTML = buildPracticeCardHtml();
    bindPracticeCardEvents();
    startWaveAnim();
    const inp = document.getElementById('vocabInput');
    if (inp) setTimeout(function () { inp.focus(); }, 25);
  }

  function buildPracticeCardHtml() {
    const wrongDue = getWrongWordsList().length;

    if (!queue.length) {
      const emptyTitle = progress.mode === 'srs_due'
        ? 'SM-2 今日到期错词已全部清空！'
        : (progress.mode === 'wrong' ? '错词本已全部清空！' : '当前筛选条件下暂无待听写词汇');
      return '<div class="vocab-empty-box">' +
        '<h3>' + emptyTitle + '</h3>' +
        '<p class="muted-note">' + (progress.mode === 'wrong' || progress.mode === 'srs_due' ? '到期词汇已完成巩固并自动拉长复习间隔。可切换至「听力场景高频」或「按卷」继续精听。' : '请取消勾选「跳过已掌握」或切换其他词卷 / 难度等级。') + '</p>' +
        '<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:16px;">' +
          '<button type="button" class="primary-btn" id="vocabSwitchVolBtn">返回按卷精听</button>' +
          '<button type="button" class="ghost-btn" id="vocabDisableSkipBtn">取消跳过已掌握</button>' +
        '</div>' +
      '</div>';
    }

    if (sessionFinished) {
      const rate = sessionDone ? Math.round((sessionFirstTry / sessionDone) * 100) : 100;
      const hasNextVol = progress.mode === 'volume' && (progress.volumeIndex + 1) < getVolumeCount();
      return '<div class="vocab-complete-box">' +
        '<div class="vocab-complete-seal">听词圆满</div>' +
        '<h3>本轮 ' + sessionDone + ' 个高频词全部拼写过关！</h3>' +
        '<div class="summary-stats" style="margin:18px 0;">' +
          '<div><div class="sum-stat-label">本轮完成词数</div><div class="sum-stat-val">' + sessionDone + ' 词</div></div>' +
          '<div><div class="sum-stat-label">一次拼对率</div><div class="sum-stat-val">' + rate + '%</div></div>' +
          '<div><div class="sum-stat-label">累计纠错次数</div><div class="sum-stat-val">' + sessionErrors + ' 次</div></div>' +
          '<div><div class="sum-stat-label">收获修为</div><div class="sum-stat-val">+' + sessionXp + '</div></div>' +
        '</div>' +
        '<div class="title-actions" style="justify-content:center;">' +
          (hasNextVol ? '<button type="button" class="primary-btn" id="vocabNextVolBtn">进入下一卷（第 ' + (progress.volumeIndex + 2) + ' 卷）→</button>' : '') +
          (wrongDue > 0 ? '<button type="button" class="ghost-btn" id="vocabDrillWrongDoneBtn">专攻错词本（' + wrongDue + ' 词）</button>' : '') +
          '<button type="button" class="ghost-btn" id="vocabRestartQueueBtn">再听一遍本组</button>' +
        '</div>' +
      '</div>';
    }

    const item = getCurrentWord();
    const pct = Math.round((cursor / Math.max(1, queue.length)) * 100);
    const letterMask = item.w.split('').map(function (ch) { return ch === '-' || ch === ' ' ? ch : '·'; }).join(' ');

    return '<div class="vocab-progress-row">' +
        '<span>本组进度：<strong>' + (cursor + 1) + ' / ' + queue.length + '</strong></span>' +
        '<span class="muted-note">词频总榜 #' + item.r + ' · CEFR ' + escapeHtml(item.c) + ' · 真题句频 ' + item.f + ' 次</span>' +
      '</div>' +
      '<div class="vocab-progress-track"><div class="vocab-progress-fill" style="width:' + pct + '%"></div></div>' +

      '<div class="vocab-audio-bar">' +
        '<button type="button" class="primary-btn" id="vocabPlayBtn">▶ 播报单词 [Alt+R]</button>' +
        '<button type="button" class="ghost-btn" id="vocabSlowBtn">0.75× 慢读 [Alt+S]</button>' +
        '<canvas id="vocabWaveCanvas" class="wave-canvas"></canvas>' +
      '</div>' +

      '<div class="vocab-clue-panel">' +
        (progress.showMeaning
          ? '<div class="vocab-meaning-text">' + escapeHtml(item.m) + '</div>'
          : '<div class="vocab-blind-banner">纯盲听筑基模式：已隐藏中文释义，专注凭听觉锁定词形（共 ' + item.w.length + ' 个字母：<code>' + escapeHtml(letterMask) + '</code>）</div>') +
        '<div class="vocab-meta-chips">' +
          '<span class="vocab-meta-chip">字母数：' + item.w.length + '</span>' +
          '<span class="vocab-meta-chip">难度：' + escapeHtml(item.c) + '</span>' +
          (getListeningScenario(item.w) ? '<span class="vocab-meta-chip">听力场景高频 · ' + escapeHtml(getListeningScenario(item.w)) + '</span>' : '') +
          (progress.wrongMap[item.w.toLowerCase()] && progress.wrongMap[item.w.toLowerCase()].count
            ? '<span class="vocab-meta-chip warn">历史错拼 ' + progress.wrongMap[item.w.toLowerCase()].count + ' 次</span>'
            : '') +
        '</div>' +
      '</div>' +

      '<div id="vocabFlashBox" class="vocab-flash-box" aria-live="polite" hidden></div>' +

      '<form class="vocab-form" id="vocabForm" autocomplete="off">' +
        '<input type="text" id="vocabInput" class="vocab-input" placeholder="听音拼写英文单词，按 Enter 确认…" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">' +
        '<button type="submit" class="primary-btn vocab-submit-btn">确认拼写</button>' +
      '</form>' +

      '<div class="vocab-foot-note" id="vocabCurAttemptNote">' +
        (currentWordErrors > 0
          ? ('本词已错 ' + currentWordErrors + ' 次 · 拼写正确后立即进入下一词')
          : '听音落笔 · 按 Enter 校验，Alt+R（或 F2）重播，Alt+S 慢读') +
      '</div>';
  }

  function buildBrowseHtml() {
    const bank = getBank();
    let list = bank;
    if (browseScope === 'current') {
      list = progress.mode === 'cefr' ? getCefrList(progress.cefrFilter) : getVolumeSlice(progress.volumeIndex);
    } else if (browseScope === 'wrong') {
      list = getWrongWordsList();
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(function (x) {
        return x.w.toLowerCase().includes(q) || x.m.toLowerCase().includes(q) || String(x.r) === q;
      });
    }
    const capped = list.slice(0, 120);

    const rowsHtml = capped.length
      ? capped.map(function (item) {
          const key = item.w.toLowerCase();
          const isMastered = Boolean(progress.mastered[key]);
          const wRec = progress.wrongMap[key];
          const status = (wRec && wRec.needReview)
            ? '<span class="vocab-status-tag bad">待重听(错' + wRec.count + ')</span>'
            : (isMastered ? '<span class="vocab-status-tag ok">已掌握</span>' : '<span class="vocab-status-tag">未听写</span>');
          return '<tr>' +
            '<td class="num-cell">#' + item.r + '</td>' +
            '<td><strong>' + escapeHtml(item.w) + '</strong> <span class="vocab-cefr-pill">' + escapeHtml(item.c) + '</span></td>' +
            '<td class="meaning-cell">' + escapeHtml(item.m) + '</td>' +
            '<td class="num-cell">' + item.f + '</td>' +
            '<td>' + status + '</td>' +
            '<td class="act-cell">' +
              '<button type="button" class="ghost-btn vocab-mini-btn" data-speak-word="' + escapeHtml(item.w) + '" title="播报发音">🔊</button>' +
              '<button type="button" class="ghost-btn vocab-mini-btn" data-jump-word="' + escapeHtml(item.w) + '" data-jump-rank="' + item.r + '">听写</button>' +
            '</td>' +
          '</tr>';
        }).join('')
      : '<tr><td colspan="6" class="muted-note" style="text-align:center;padding:24px;">未匹配到符合条件的词汇</td></tr>';

    return '<div class="vocab-browse-bar">' +
        '<div class="segmented">' +
          '<button type="button" class="seg-tab' + (browseScope === 'current' ? ' active' : '') + '" data-browse-scope="current">当前词卷</button>' +
          '<button type="button" class="seg-tab' + (browseScope === 'wrong' ? ' active' : '') + '" data-browse-scope="wrong">错词本 (' + getWrongWordsList().length + ')</button>' +
          '<button type="button" class="seg-tab' + (browseScope === 'all' ? ' active' : '') + '" data-browse-scope="all">全库 1616 词</button>' +
        '</div>' +
        '<input type="search" id="vocabSearchInput" class="text-input vocab-search-input" value="' + escapeHtml(searchQuery) + '" placeholder="搜英文单词、中文释义或排名…">' +
      '</div>' +
      '<div class="vocab-table-wrap">' +
        '<table class="codex-table vocab-table"><thead><tr><th>#</th><th>单词</th><th>简明释义</th><th>句频</th><th>状态</th><th>操作</th></tr></thead><tbody>' + rowsHtml + '</tbody></table>' +
      '</div>' +
      (list.length > 120 ? '<p class="muted-note" style="margin-top:8px;">仅展示前 120 条（共匹配 ' + list.length + ' 词），输入关键词可精确过滤。</p>' : '');
  }

  function render() {
    if (!mounted || !containerEl) return;
    const bank = getBank();
    const volCount = getVolumeCount();
    const masteredTotal = Object.keys(progress.mastered).length;
    const wrongDue = getWrongWordsList().length;

    let volOptions = '';
    for (let v = 0; v < volCount; v++) {
      const slice = getVolumeSlice(v);
      const startRank = slice.length ? slice[0].r : (v * VOLUME_SIZE + 1);
      const endRank = slice.length ? slice[slice.length - 1].r : ((v + 1) * VOLUME_SIZE);
      const doneInVol = countMasteredIn(slice);
      volOptions += '<option value="' + v + '"' + (progress.volumeIndex === v ? ' selected' : '') + '>' +
        '第 ' + (v + 1) + ' 卷（#' + startRank + '–' + endRank + '）· 已掌握 ' + doneInVol + '/' + slice.length +
      '</option>';
    }

    const cefrOptions = [
      { v: 'ALL', l: '全部难度（1616 词）' },
      { v: 'A1-A2', l: 'A1–A2 基础词（' + getCefrList('A1-A2').length + ' 词）' },
      { v: 'B1', l: 'B1 核心高频（' + getCefrList('B1').length + ' 词）' },
      { v: 'B2', l: 'B2 进阶重点（' + getCefrList('B2').length + ' 词）' },
      { v: 'C1-C2', l: 'C1–C2 高难攻坚（' + getCefrList('C1-C2').length + ' 词）' }
    ].map(function (opt) {
      return '<option value="' + opt.v + '"' + (progress.cefrFilter === opt.v ? ' selected' : '') + '>' + opt.l + '</option>';
    }).join('');

    containerEl.innerHTML =
      '<div class="vocab-wrap">' +
        '<section class="vocab-header-card">' +
          '<div class="vocab-header-top">' +
            '<div>' +
              '<h1 class="vocab-title">听词筑基 · 高频词汇语音听写</h1>' +
              '<p class="vocab-lead">完整收录上传的 <strong>' + bank.length + '</strong> 个高频核心词（按真题句频降序）。播报语音后拼写：错拼瞬时提示一次并自动消失，直至拼写正确方进入下一词，同步增长修为。</p>' +
            '</div>' +
            '<div class="vocab-top-actions">' +
              '<div class="segmented">' +
                '<button type="button" class="seg-tab' + (subTab === 'practice' ? ' active' : '') + '" data-vocab-subtab="practice">听写道场</button>' +
                '<button type="button" class="seg-tab' + (subTab === 'browse' ? ' active' : '') + '" data-vocab-subtab="browse">词表与错词本</button>' +
              '</div>' +
            '</div>' +
          '</div>' +

          '<div class="vocab-kpi-strip">' +
            '<div class="vocab-kpi"><span class="vocab-kpi-label">已掌握词数</span><strong class="vocab-kpi-val" id="vocabStatMastered">' + masteredTotal + ' / ' + bank.length + '</strong></div>' +
            '<div class="vocab-kpi"><span class="vocab-kpi-label">待攻克错词</span><strong class="vocab-kpi-val warn" id="vocabStatWrong">' + wrongDue + '</strong></div>' +
            '<div class="vocab-kpi"><span class="vocab-kpi-label">本轮连对</span><strong class="vocab-kpi-val" id="vocabStatStreak">' + sessionStreak + '</strong></div>' +
            '<div class="vocab-kpi"><span class="vocab-kpi-label">历史最高连对</span><strong class="vocab-kpi-val">' + (progress.bestStreak || 0) + '</strong></div>' +
          '</div>' +
        '</section>' +

        '<div class="vocab-main-grid">' +
          '<section class="vocab-stage-card">' +
            (subTab === 'practice'
              ? '<div id="vocabPracticeStage">' + buildPracticeCardHtml() + '</div>'
              : buildBrowseHtml()) +
          '</section>' +

          '<aside class="vocab-side-card">' +
            '<h3>听写范围与修行设置</h3>' +
            '<div class="field-group">' +
              '<label class="field-label">听写模式</label>' +
              '<div class="segmented" style="width:100%;display:grid;grid-template-columns:repeat(3,1fr);">' +
                '<button type="button" class="seg-tab' + (progress.mode === 'listening_scene' ? ' active' : '') + '" data-vocab-mode="listening_scene">听力高频</button>' +
                '<button type="button" class="seg-tab' + (progress.mode === 'srs_due' ? ' active' : '') + '" data-vocab-mode="srs_due">到期(' + getSrsDueWordsList().length + ')</button>' +
                '<button type="button" class="seg-tab' + (progress.mode === 'wrong' ? ' active' : '') + '" data-vocab-mode="wrong">错词(' + wrongDue + ')</button>' +
              '</div>' +
              '<div class="segmented" style="width:100%;display:grid;grid-template-columns:repeat(2,1fr);margin-top:6px;">' +
                '<button type="button" class="seg-tab' + (progress.mode === 'volume' ? ' active' : '') + '" data-vocab-mode="volume">按卷</button>' +
                '<button type="button" class="seg-tab' + (progress.mode === 'cefr' ? ' active' : '') + '" data-vocab-mode="cefr">按难度</button>' +
              '</div>' +
            '</div>' +

            (progress.mode === 'volume'
              ? '<div class="field-group"><label class="field-label" for="vocabVolSelect">选择高频词卷（每卷 50 词）</label><select id="vocabVolSelect" class="text-input">' + volOptions + '</select></div>'
              : (progress.mode === 'cefr'
                  ? '<div class="field-group"><label class="field-label" for="vocabCefrSelect">选择 CEFR 难度</label><select id="vocabCefrSelect" class="text-input">' + cefrOptions + '</select></div>'
                  : (progress.mode === 'listening_scene'
                      ? '<p class="muted-note" style="margin:0 0 14px;">已按雅思听力 6 大高频场景（租房/校园/交通/医疗/职场/环境）+ 双写易错拼写加权排序。</p>'
                      : '<p class="muted-note" style="margin:0 0 14px;">由 SM-2 间隔重复算法自动生成今日到期错词队列；拼对自动拉长间隔，拼错次日高频重现。</p>'))) +

            '<div class="field-group">' +
              '<label class="field-label" for="vocabFlashDuration">错拼提示停留时长</label>' +
              '<select id="vocabFlashDuration" class="text-input">' +
                '<option value="1500"' + (progress.flashMs === 1500 ? ' selected' : '') + '>1.5 秒（极速瞬时记忆）</option>' +
                '<option value="2200"' + (progress.flashMs === 2200 ? ' selected' : '') + '>2.2 秒（均衡推荐）</option>' +
                '<option value="3200"' + (progress.flashMs === 3200 ? ' selected' : '') + '>3.2 秒（长难词缓冲）</option>' +
              '</select>' +
            '</div>' +

            '<label class="switch-row"><input type="checkbox" id="vocabShowMeaningCheck"' + (progress.showMeaning ? ' checked' : '') + '><span>显示中文释义（关闭即纯盲听）</span></label>' +
            '<label class="switch-row"><input type="checkbox" id="vocabShuffleCheck"' + (progress.shuffle ? ' checked' : '') + '><span>乱序抽词（打破位置记忆）</span></label>' +
            '<label class="switch-row"><input type="checkbox" id="vocabSkipMasteredCheck"' + (progress.skipMastered ? ' checked' : '') + '><span>跳过已掌握词</span></label>' +

            '<div class="divider-line"></div>' +
            '<div class="muted-note" style="line-height:1.65;">' +
              '<strong>快捷键：</strong><br>' +
              '• <code>Enter</code> 提交拼写校验<br>' +
              '• <code>Alt + R</code> 或 <code>F2</code> 常速重播当前词<br>' +
              '• <code>Alt + S</code> 或 <code>Shift + F2</code> 0.75× 慢速重播<br>' +
              '• <code>Tab</code> 正常切换按钮焦点（不劫持键盘导航）<br>' +
              '• 错拼提示期间开始输入会自动隐藏提示，强迫真回忆' +
            '</div>' +
          '</aside>' +
        '</div>' +
      '</div>';

    bindShellEvents();
    if (subTab === 'practice') {
      bindPracticeCardEvents();
      startWaveAnim();
      const inp = document.getElementById('vocabInput');
      if (inp) setTimeout(function () { inp.focus(); }, 30);
    } else {
      bindBrowseEvents();
    }
  }

  function setSubTab(nextTab, silent) {
    const clean = nextTab === 'browse' ? 'browse' : 'practice';
    subTab = clean;
    if (subTab !== 'practice' && global.SpireSound) global.SpireSound.stopSpeech();
    render();
    if (!silent && hooks.onSubTabChange) hooks.onSubTabChange(subTab);
    if (subTab === 'practice' && getCurrentWord() && !sessionFinished) {
      setTimeout(function () { speakCurrentWord(0.94, true); }, 180);
    }
  }

  function bindShellEvents() {
    document.querySelectorAll('[data-vocab-subtab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (global.SpireSound) global.SpireSound.SFX.click();
        setSubTab(btn.getAttribute('data-vocab-subtab'), false);
      });
    });

    document.querySelectorAll('[data-vocab-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (global.SpireSound) global.SpireSound.SFX.click();
        progress.mode = btn.getAttribute('data-vocab-mode');
        saveProgress(progress);
        subTab = 'practice';
        buildQueue();
        render();
        if (getCurrentWord()) setTimeout(function () { speakCurrentWord(0.94, true); }, 180);
      });
    });

    const volSel = document.getElementById('vocabVolSelect');
    if (volSel) volSel.addEventListener('change', function () {
      progress.volumeIndex = Number(volSel.value) || 0;
      saveProgress(progress);
      buildQueue();
      render();
      if (getCurrentWord()) setTimeout(function () { speakCurrentWord(0.94, true); }, 180);
    });

    const cefrSel = document.getElementById('vocabCefrSelect');
    if (cefrSel) cefrSel.addEventListener('change', function () {
      progress.cefrFilter = cefrSel.value || 'ALL';
      saveProgress(progress);
      buildQueue();
      render();
      if (getCurrentWord()) setTimeout(function () { speakCurrentWord(0.94, true); }, 180);
    });

    const flashSel = document.getElementById('vocabFlashDuration');
    if (flashSel) flashSel.addEventListener('change', function () {
      progress.flashMs = Number(flashSel.value) || 2200;
      saveProgress(progress);
    });

    const meanChk = document.getElementById('vocabShowMeaningCheck');
    if (meanChk) meanChk.addEventListener('change', function () {
      progress.showMeaning = meanChk.checked;
      saveProgress(progress);
      if (subTab === 'practice') renderPracticeCardOnly();
    });

    const shufChk = document.getElementById('vocabShuffleCheck');
    if (shufChk) shufChk.addEventListener('change', function () {
      progress.shuffle = shufChk.checked;
      saveProgress(progress);
      buildQueue();
      render();
      if (getCurrentWord()) setTimeout(function () { speakCurrentWord(0.94, true); }, 180);
    });

    const skipChk = document.getElementById('vocabSkipMasteredCheck');
    if (skipChk) skipChk.addEventListener('change', function () {
      progress.skipMastered = skipChk.checked;
      saveProgress(progress);
      buildQueue();
      render();
      if (getCurrentWord()) setTimeout(function () { speakCurrentWord(0.94, true); }, 180);
    });
  }

  function bindPracticeCardEvents() {
    const playBtn = document.getElementById('vocabPlayBtn');
    if (playBtn) playBtn.addEventListener('click', function () {
      speakCurrentWord(0.94, false);
      const inp = document.getElementById('vocabInput');
      if (inp) inp.focus();
    });

    const slowBtn = document.getElementById('vocabSlowBtn');
    if (slowBtn) slowBtn.addEventListener('click', function () {
      currentWordUsedSlow = true;
      speakCurrentWord(0.75, false);
      const inp = document.getElementById('vocabInput');
      if (inp) inp.focus();
    });

    const form = document.getElementById('vocabForm');
    if (form) form.addEventListener('submit', function (e) {
      e.preventDefault();
      handleSubmit();
    });

    const inp = document.getElementById('vocabInput');
    if (inp) {
      inp.addEventListener('input', function () {
        // As soon as the user starts retyping after an error, immediately dismiss the flash hint so they test real recall!
        const box = document.getElementById('vocabFlashBox');
        if (box && !box.hidden && box.classList.contains('is-wrong') && inp.value.length > 0) {
          hideFlashHint();
        }
      });
    }

    const swVol = document.getElementById('vocabSwitchVolBtn');
    if (swVol) swVol.addEventListener('click', function () {
      progress.mode = 'volume'; saveProgress(progress); buildQueue(); render();
      if (getCurrentWord()) setTimeout(function () { speakCurrentWord(0.94, true); }, 180);
    });

    const disSkip = document.getElementById('vocabDisableSkipBtn');
    if (disSkip) disSkip.addEventListener('click', function () {
      progress.skipMastered = false; saveProgress(progress); buildQueue(); render();
      if (getCurrentWord()) setTimeout(function () { speakCurrentWord(0.94, true); }, 180);
    });

    const nextVol = document.getElementById('vocabNextVolBtn');
    if (nextVol) nextVol.addEventListener('click', function () {
      progress.volumeIndex = Math.min(getVolumeCount() - 1, progress.volumeIndex + 1);
      saveProgress(progress); buildQueue(); render();
      if (getCurrentWord()) setTimeout(function () { speakCurrentWord(0.94, true); }, 180);
    });

    const drillWrong = document.getElementById('vocabDrillWrongDoneBtn');
    if (drillWrong) drillWrong.addEventListener('click', function () {
      progress.mode = 'wrong'; saveProgress(progress); buildQueue(); render();
      if (getCurrentWord()) setTimeout(function () { speakCurrentWord(0.94, true); }, 180);
    });

    const restartBtn = document.getElementById('vocabRestartQueueBtn');
    if (restartBtn) restartBtn.addEventListener('click', function () {
      buildQueue(); render();
      if (getCurrentWord()) setTimeout(function () { speakCurrentWord(0.94, true); }, 180);
    });
  }

  function bindBrowseEvents() {
    document.querySelectorAll('[data-browse-scope]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        browseScope = btn.getAttribute('data-browse-scope');
        render();
      });
    });

    const searchInp = document.getElementById('vocabSearchInput');
    if (searchInp) {
      searchInp.addEventListener('input', function () {
        searchQuery = searchInp.value;
        render();
        const fresh = document.getElementById('vocabSearchInput');
        if (fresh) {
          fresh.focus();
          fresh.setSelectionRange(fresh.value.length, fresh.value.length);
        }
      });
    }

    document.querySelectorAll('[data-speak-word]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const w = btn.getAttribute('data-speak-word');
        if (w && global.SpireSound) global.SpireSound.speakText(w, { rate: 0.94 });
      });
    });

    document.querySelectorAll('[data-jump-word]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const w = btn.getAttribute('data-jump-word');
        const r = Number(btn.getAttribute('data-jump-rank')) || 1;
        progress.mode = 'volume';
        progress.volumeIndex = Math.floor((r - 1) / VOLUME_SIZE);
        progress.skipMastered = false;
        progress.shuffle = false;
        saveProgress(progress);
        subTab = 'practice';
        buildQueue(w);
        render();
        if (hooks.onSubTabChange) hooks.onSubTabChange('practice');
        setTimeout(function () { speakCurrentWord(0.94, false); }, 160);
      });
    });
  }

  function onKeyDown(e) {
    if (!mounted || subTab !== 'practice' || sessionFinished) return;
    if (document.querySelector('dialog[open]')) return;
    if (e.ctrlKey || e.metaKey) return;
    const keyLower = String(e.key || '').toLowerCase();
    // Never hijack Tab / Shift+Tab so keyboard focus navigation stays fully accessible
    if (e.key === 'F2' || (e.altKey && (keyLower === 'r' || keyLower === 's'))) {
      e.preventDefault();
      const isSlow = (e.key === 'F2' && e.shiftKey) || (e.altKey && keyLower === 's');
      speakCurrentWord(isSlow ? 0.75 : 0.94, false);
      const inp = document.getElementById('vocabInput');
      if (inp) inp.focus();
    }
  }

  function mount(targetEl, options) {
    unmount();
    mounted = true;
    containerEl = targetEl;
    hooks = options || {};
    progress = loadProgress();
    subTab = 'practice';
    buildQueue();
    render();
    keyListenerBound = onKeyDown;
    document.addEventListener('keydown', keyListenerBound);
    if (getCurrentWord()) {
      setTimeout(function () {
        if (mounted && subTab === 'practice') speakCurrentWord(0.94, true);
      }, 240);
    }
  }

  function unmount() {
    mounted = false;
    clearTimers();
    if (global.SpireSound) global.SpireSound.stopSpeech();
    if (keyListenerBound) {
      document.removeEventListener('keydown', keyListenerBound);
      keyListenerBound = null;
    }
    containerEl = null;
  }

  function getStats() {
    const p = loadProgress();
    return {
      totalWords: getBank().length,
      masteredCount: Object.keys(p.mastered || {}).length,
      wrongCount: Object.keys(p.wrongMap || {}).filter(function (k) { return p.wrongMap[k] && p.wrongMap[k].needReview; }).length
    };
  }

  global.SpireVocabTrainer = {
    mount: mount,
    unmount: unmount,
    getListeningScenario: getListeningScenario,
    getListeningWeightedList: getListeningWeightedList,
    getSrsDueWordsList: getSrsDueWordsList,
    getSubTab: function () { return subTab; },
    setSubTab: setSubTab,
    getStats: getStats,
    checkWordMatch: checkWordMatch
  };
})(window);
