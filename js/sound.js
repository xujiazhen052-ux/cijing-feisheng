(function (global) {
  'use strict';

  let audioCtx = null;
  let muted = false;
  let speechQueueToken = 0;
  let speakingState = false;
  let preferredVoices = [];
  let activeUtterance = null;
  let activeHtmlAudio = null;
  let activeClipTimer = null;
  const activeCancelHooks = new Set();
  let serverTtsReady = null; // null = auto-detect on http, true/false once known
  let serverTtsVoice = '';
  let availableAudioIds = new Set();
  const ttsBlobCache = new Map();
  const clipAudioPool = new Map();
  let stateListeners = [];

  // Chinese Pentatonic frequencies (宫商角徵羽: C5, D5, E5, G5, A5, C6, D6, E6)
  const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

  function notifySpeaking(flag, info) {
    speakingState = Boolean(flag);
    stateListeners.forEach(function (fn) {
      try { fn(speakingState, info || null); } catch (e) {}
    });
  }

  function ensureCtx() {
    if (muted) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(function () {});
    return audioCtx;
  }

  function playPluck(freq, duration, volume, delay, endFreq) {
    const ctx = ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 2, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
      osc2.frequency.exponentialRampToValueAtTime(endFreq * 2, now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume || 0.11, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now); osc2.start(now);
    osc.stop(now + duration + 0.03); osc2.stop(now + duration + 0.03);
  }

  function playNoise(duration, volume, highpassFreq, delay) {
    const ctx = ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + (delay || 0);
    const bufSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = highpassFreq || 2000;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume || 0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter); filter.connect(gain); gain.connect(ctx.destination);
    src.start(now);
  }

  const SFX = {
    click: function () { playPluck(659.25, 0.09, 0.06, 0); },
    cardDraw: function () { playNoise(0.06, 0.05, 2400, 0); playPluck(587.33, 0.09, 0.05, 0.01); },
    cardPlay: function (type) {
      playNoise(0.08, 0.06, 1600, 0);
      if (type === 'attack') { playPluck(523.25, 0.14, 0.09, 0, 783.99); playPluck(783.99, 0.22, 0.09, 0.05); }
      else if (type === 'defense') { playPluck(523.25, 0.18, 0.08, 0); playPluck(659.25, 0.24, 0.09, 0.06); }
      else if (type === 'power') { [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { playPluck(f, 0.34, 0.09, i * 0.06); }); }
      else { playPluck(659.25, 0.14, 0.08, 0); playPluck(880.0, 0.2, 0.08, 0.05); }
    },
    stamp: function () { playNoise(0.08, 0.08, 700, 0); playPluck(261.6, 0.16, 0.12, 0, 146.8); },
    hit: function (combo) {
      const note = PENTA[Math.min(PENTA.length - 1, Math.max(0, combo || 0))];
      playNoise(0.07, 0.06, 1500, 0);
      playPluck(note, 0.22, 0.11, 0);
      playPluck(note * 1.5, 0.24, 0.07, 0.045);
    },
    crit: function () {
      playNoise(0.09, 0.08, 1200, 0);
      [587.33, 783.99, 1046.5, 1318.51].forEach(function (f, i) { playPluck(f, 0.3, 0.1, i * 0.045); });
    },
    shatter: function (layer) {
      const f = PENTA[Math.min(PENTA.length - 1, (layer || 0) + 1)];
      playNoise(0.07, 0.06, 2600, 0);
      playPluck(f, 0.2, 0.1, 0);
    },
    hurt: function () { playNoise(0.11, 0.09, 450, 0); playPluck(220, 0.22, 0.12, 0, 110); },
    shield: function () { playPluck(523.25, 0.2, 0.08, 0); playPluck(783.99, 0.26, 0.09, 0.06); },
    heal: function () { [523.25, 659.25, 880.0].forEach(function (f, i) { playPluck(f, 0.26, 0.08, i * 0.07); }); },
    coin: function () { playPluck(880.0, 0.14, 0.08, 0); playPluck(1174.66, 0.22, 0.08, 0.06); },
    alert: function () { playPluck(880.0, 0.14, 0.1, 0); playPluck(1046.5, 0.22, 0.1, 0.09); },
    breakthrough: function () {
      [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1318.51].forEach(function (f, i) {
        playPluck(f, 0.45, 0.1, i * 0.065);
      });
    },
    victory: function () { [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { playPluck(f, 0.35, 0.1, i * 0.09); }); },
    defeat: function () { [392.0, 329.63, 293.66, 261.63].forEach(function (f, i) { playPluck(f, 0.34, 0.09, i * 0.12); }); }
  };

  /* ==================== Voice Discovery (Strictly Prefer Offline Local Voices) ==================== */
  function refreshVoices() {
    if (!('speechSynthesis' in window)) return;
    const all = window.speechSynthesis.getVoices() || [];
    const english = all.filter(function (v) { return /^en(-|_)/i.test(v.lang); });
    const localEn = english.filter(function (v) { return v.localService; });
    const localGb = localEn.filter(function (v) { return /GB|AU/i.test(v.lang); });
    const remoteEn = english.filter(function (v) { return !v.localService; });
    preferredVoices = localGb.concat(localEn.filter(function (v) { return !localGb.includes(v); })).concat(remoteEn);
  }
  if ('speechSynthesis' in window) {
    refreshVoices();
    window.speechSynthesis.onvoiceschanged = refreshVoices;
  }
  function pickBrowserVoice(idx) {
    if (!preferredVoices.length) refreshVoices();
    return preferredVoices.length ? preferredVoices[idx % preferredVoices.length] : null;
  }

  /* ==================== Stop Any Active Speech or Real MP3 Clip ==================== */
  function clearClipTimer() {
    if (activeClipTimer) {
      clearInterval(activeClipTimer);
      activeClipTimer = null;
    }
  }

  function registerCancelHook(fn) {
    activeCancelHooks.add(fn);
    return function unregister() { activeCancelHooks.delete(fn); };
  }

  function stopSpeech() {
    speechQueueToken++;
    clearClipTimer();
    const hooks = Array.from(activeCancelHooks);
    activeCancelHooks.clear();
    hooks.forEach(function (fn) { try { fn(); } catch (e) {} });
    if (activeHtmlAudio) {
      try {
        activeHtmlAudio.onended = null;
        activeHtmlAudio.onerror = null;
        activeHtmlAudio.onplaying = null;
        activeHtmlAudio.ontimeupdate = null;
        activeHtmlAudio.pause();
      } catch (e) {}
      activeHtmlAudio = null;
    }
    activeUtterance = null;
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
    notifySpeaking(false);
  }

  /* ==================== Layer 0: Authentic Cambridge MP3 Slice Playback (/api/audio/file) ==================== */
  function isHttpOrigin() {
    return Boolean(window.location && /^https?:\/\//.test(window.location.origin));
  }

  function hasAudioClip(audioId) {
    return Boolean(audioId && isHttpOrigin() && availableAudioIds.has(String(audioId)));
  }

  function getPooledClipAudio(audioId) {
    const id = String(audioId);
    if (clipAudioPool.has(id)) return clipAudioPool.get(id);
    if (clipAudioPool.size >= 5) {
      const oldest = clipAudioPool.keys().next().value;
      const oldEl = clipAudioPool.get(oldest);
      try { if (oldEl) { oldEl.pause(); oldEl.removeAttribute('src'); oldEl.load(); } } catch (e) {}
      clipAudioPool.delete(oldest);
    }
    const audio = new Audio('/api/audio/file?id=' + encodeURIComponent(id));
    audio.preload = 'auto';
    clipAudioPool.set(id, audio);
    return audio;
  }

  function waitForMetadata(audio, token) {
    return new Promise(function (resolve, reject) {
      if (token !== speechQueueToken) { resolve('canceled'); return; }
      if (audio.readyState >= 1 && isFinite(audio.duration) && audio.duration > 0) {
        resolve('ready');
        return;
      }
      let settled = false;
      const cleanup = function () {
        audio.removeEventListener('loadedmetadata', onMeta);
        audio.removeEventListener('canplay', onMeta);
        audio.removeEventListener('error', onErr);
        clearTimeout(timeout);
        unregisterCancel();
      };
      const onMeta = function () { if (settled) return; settled = true; cleanup(); resolve('ready'); };
      const onErr = function () { if (settled) return; settled = true; cleanup(); reject(new Error('CLIP_LOAD_ERROR')); };
      const onCancel = function () { if (settled) return; settled = true; cleanup(); resolve('canceled'); };
      const unregisterCancel = registerCancelHook(onCancel);
      const timeout = setTimeout(function () { if (settled) return; settled = true; cleanup(); reject(new Error('CLIP_TIMEOUT')); }, 4500);
      audio.addEventListener('loadedmetadata', onMeta);
      audio.addEventListener('canplay', onMeta);
      audio.addEventListener('error', onErr);
      try { audio.load(); } catch (e) {}
    });
  }

  function seekAudioTo(audio, targetSec, token) {
    return new Promise(function (resolve) {
      if (token !== speechQueueToken) { resolve('canceled'); return; }
      const clamped = Math.max(0, Math.min(Math.max(0, (audio.duration || targetSec + 1) - 0.5), Number(targetSec) || 0));
      if (Math.abs((audio.currentTime || 0) - clamped) < 0.25) {
        resolve('seeked');
        return;
      }
      let settled = false;
      const done = function (status) {
        if (settled) return;
        settled = true;
        audio.removeEventListener('seeked', onSeeked);
        clearTimeout(timer);
        unregisterCancel();
        resolve(status || 'seeked');
      };
      const onSeeked = function () { done('seeked'); };
      const unregisterCancel = registerCancelHook(function () { done('canceled'); });
      const timer = setTimeout(function () { done('seeked'); }, 1200);
      audio.addEventListener('seeked', onSeeked);
      try { audio.currentTime = clamped; } catch (e) { done('seeked'); }
    });
  }

  async function speakClip(audioId, startSec, endSec, options) {
    const opts = options || {};
    if (!hasAudioClip(audioId)) return false;

    stopSpeech();
    const token = speechQueueToken;
    const rate = Math.max(0.55, Math.min(1.6, Number(opts.rate) || 1.0));
    const sSec = Math.max(0, Number(startSec) || 0);
    const eSec = Math.max(sSec + 1.5, Number(endSec) || (sSec + 12));

    try {
      const audio = getPooledClipAudio(audioId);
      activeHtmlAudio = audio;
      const metaState = await waitForMetadata(audio, token);
      if (metaState === 'canceled' || token !== speechQueueToken) return true;

      audio.playbackRate = rate;
      audio.volume = 1.0;
      await seekAudioTo(audio, sSec, token);
      if (token !== speechQueueToken) return true;

      await new Promise(function (resolve, reject) {
        if (token !== speechQueueToken) { resolve('canceled'); return; }

        let settled = false;
        let lastLineIdx = -1;
        const lines = Array.isArray(opts.lines) ? opts.lines : null;
        const clipSpan = Math.max(1, eSec - sSec);

        const finishClip = function (status) {
          if (settled) return;
          settled = true;
          clearClipTimer();
          unregisterCancel();
          audio.onended = null;
          audio.onerror = null;
          audio.onplaying = null;
          audio.ontimeupdate = null;
          try { audio.pause(); } catch (e) {}
          if (activeHtmlAudio === audio) activeHtmlAudio = null;
          resolve(status || 'ended');
        };
        const unregisterCancel = registerCancelHook(function () { finishClip('canceled'); });

        const checkProgress = function () {
          if (token !== speechQueueToken) { finishClip('canceled'); return; }
          const cur = audio.currentTime || 0;
          if (lines && lines.length && opts.onLineStart) {
            const frac = Math.max(0, Math.min(0.999, (cur - sSec) / clipSpan));
            const idx = Math.min(lines.length - 1, Math.floor(frac * lines.length));
            if (idx !== lastLineIdx) {
              lastLineIdx = idx;
              opts.onLineStart(idx, lines[idx]);
            }
          }
          if (opts.onProgress) {
            try { opts.onProgress(Math.max(0, cur - sSec), clipSpan); } catch (e) {}
          }
          if (cur >= eSec) {
            finishClip('ended');
          }
        };

        audio.onplaying = function () {
          if (token !== speechQueueToken) return;
          notifySpeaking(true, { source: 'real_mp3', audioId: audioId });
          if (opts.onStart) opts.onStart('real_mp3');
        };
        audio.ontimeupdate = checkProgress;
        audio.onended = function () { finishClip('ended'); };
        audio.onerror = function () {
          if (settled) return;
          settled = true;
          clearClipTimer();
          unregisterCancel();
          if (activeHtmlAudio === audio) activeHtmlAudio = null;
          reject(new Error('CLIP_PLAY_ERROR'));
        };

        activeClipTimer = setInterval(checkProgress, 90);
        const p = audio.play();
        if (p && typeof p.then === 'function') {
          p.catch(function (err) {
            if (settled) return;
            settled = true;
            clearClipTimer();
            unregisterCancel();
            if (activeHtmlAudio === audio) activeHtmlAudio = null;
            reject(err);
          });
        }
      });

      if (token === speechQueueToken) {
        notifySpeaking(false);
        if (opts.onEnd) opts.onEnd();
        if (opts.onComplete) opts.onComplete();
      }
      return true;
    } catch (err) {
      if (token !== speechQueueToken) return true;
      notifySpeaking(false);
      if (err && err.name === 'NotAllowedError') {
        if (opts.onAutoplayBlocked) opts.onAutoplayBlocked();
        return true; // Do not double-play TTS when autoplay was merely blocked by gesture policy
      }
      // Remove broken track id from available cache so fallback takes over cleanly
      availableAudioIds.delete(String(audioId));
      clipAudioPool.delete(String(audioId));
      return false;
    }
  }

  /* ==================== Layer 1: Native Windows WAV TTS (/api/tts) ==================== */
  function canUseServerTts() {
    if (global.SPIRE_CONFIG && global.SPIRE_CONFIG.deployMode === 'web') return false;
    if (serverTtsReady === false) return false;
    if (!isHttpOrigin()) return false;
    return true;
  }

  async function fetchServerTtsUrl(text, rate, speaker) {
    const clean = String(text || '').trim();
    const r = Number(rate || 1.0).toFixed(2);
    const sp = Number(speaker || 0);
    const key = r + '|' + sp + '|' + clean;
    if (ttsBlobCache.has(key)) return ttsBlobCache.get(key);

    const headers = { 'Content-Type': 'application/json' };
    try {
      const m = document.querySelector('meta[name="spire-token"]');
      const tok = m ? String(m.getAttribute('content') || '').trim() : '';
      if (tok && tok !== '<!--SPIRE_TOKEN-->') headers['X-Spire-Token'] = tok;
    } catch (e) {}

    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({ text: clean, rate: Number(r), speaker: sp })
    });
    if (!res.ok) {
      if (res.status === 503 || res.status === 404) serverTtsReady = false;
      throw new Error('Server TTS HTTP ' + res.status);
    }
    serverTtsReady = true;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    if (ttsBlobCache.size > 60) {
      const oldestKey = ttsBlobCache.keys().next().value;
      try { URL.revokeObjectURL(ttsBlobCache.get(oldestKey)); } catch (e) {}
      ttsBlobCache.delete(oldestKey);
    }
    ttsBlobCache.set(key, url);
    return url;
  }

  function playHtmlAudioUrl(url, token, opts) {
    return new Promise(function (resolve, reject) {
      if (token !== speechQueueToken) { resolve('canceled'); return; }
      const audio = new Audio(url);
      activeHtmlAudio = audio;
      audio.volume = 1.0;
      let settled = false;

      const finish = function (status, err) {
        if (settled) return;
        settled = true;
        unregisterCancel();
        audio.onplaying = null;
        audio.onended = null;
        audio.onerror = null;
        if (status === 'canceled') { try { audio.pause(); } catch (e) {} }
        if (activeHtmlAudio === audio) activeHtmlAudio = null;
        if (err) reject(err);
        else resolve(status || 'ended');
      };
      const unregisterCancel = registerCancelHook(function () { finish('canceled'); });

      audio.onplaying = function () {
        if (token !== speechQueueToken) return;
        notifySpeaking(true, { source: 'tts' });
        if (opts && opts.onStart) opts.onStart('tts');
      };
      audio.onended = function () { finish('ended'); };
      audio.onerror = function () { finish('error', new Error('Audio element decode/play error')); };

      const p = audio.play();
      if (p && typeof p.then === 'function') {
        p.catch(function (err) { finish('error', err); });
      }
    });
  }

  /* ==================== Layer 2: Hardened Browser speechSynthesis Fallback ==================== */
  function speakViaBrowserTts(text, token, opts) {
    return new Promise(function (resolve, reject) {
      if (!('speechSynthesis' in window)) { reject(new Error('NO_BROWSER_TTS')); return; }
      let settled = false;
      let startDelayId = null;
      let watchdog = null;
      let utt = null;

      const finish = function (status, err) {
        if (settled) return;
        settled = true;
        unregisterCancel();
        if (startDelayId) { clearTimeout(startDelayId); startDelayId = null; }
        if (watchdog) { clearTimeout(watchdog); watchdog = null; }
        if (utt && activeUtterance === utt) activeUtterance = null;
        if (err) reject(err);
        else resolve(status || 'ended');
      };
      const unregisterCancel = registerCancelHook(function () { finish('canceled'); });

      startDelayId = setTimeout(function () {
        startDelayId = null;
        if (settled || token !== speechQueueToken) { finish('canceled'); return; }
        utt = new SpeechSynthesisUtterance(String(text || ''));
        activeUtterance = utt;
        const voice = pickBrowserVoice((opts && opts.voiceIndex) || 0);
        if (voice) utt.voice = voice;
        utt.lang = (voice && voice.lang) || 'en-US';
        utt.rate = (opts && opts.rate) || 0.96;
        utt.pitch = (opts && opts.pitch) || 1.0;

        let started = false;
        watchdog = setTimeout(function () {
          if (!started && token === speechQueueToken) {
            finish('error', new Error('TTS_TIMEOUT'));
          }
        }, 1600);

        utt.onstart = function () {
          started = true;
          if (watchdog) { clearTimeout(watchdog); watchdog = null; }
          if (token !== speechQueueToken) return;
          notifySpeaking(true, { source: 'browser_tts' });
          if (opts && opts.onStart) opts.onStart('browser_tts');
        };
        utt.onend = function () { finish('ended'); };
        utt.onerror = function (ev) {
          if (token !== speechQueueToken) { finish('canceled'); return; }
          finish('error', new Error('Browser TTS error: ' + ((ev && ev.error) || 'unknown')));
        };

        try {
          window.speechSynthesis.resume();
          window.speechSynthesis.speak(utt);
        } catch (err) {
          finish('error', err);
        }
      }, 70);
    });
  }

  /* ==================== Public Speak APIs ==================== */
  async function speakText(text, options) {
    const opts = options || {};
    stopSpeech();
    const token = speechQueueToken;
    const rate = opts.rate || 0.96;
    const speaker = opts.voiceIndex || 0;

    if (canUseServerTts()) {
      try {
        const url = await fetchServerTtsUrl(text, rate, speaker);
        if (token !== speechQueueToken) return;
        await playHtmlAudioUrl(url, token, opts);
        if (token === speechQueueToken) {
          notifySpeaking(false);
          if (opts.onEnd) opts.onEnd();
        }
        return;
      } catch (err) {
        if (token !== speechQueueToken) return;
        if (err && err.name === 'NotAllowedError') {
          notifySpeaking(false);
          if (opts.onAutoplayBlocked) opts.onAutoplayBlocked();
          return;
        }
      }
    }

    try {
      await speakViaBrowserTts(text, token, opts);
      if (token === speechQueueToken) {
        notifySpeaking(false);
        if (opts.onEnd) opts.onEnd();
      }
    } catch (err) {
      if (token === speechQueueToken) {
        notifySpeaking(false);
        if (opts.onError) opts.onError(err);
        else if (opts.onEnd) opts.onEnd();
      }
    }
  }

  async function speakDialogue(lines, options) {
    const opts = options || {};
    stopSpeech();
    if (!Array.isArray(lines) || !lines.length) {
      if (opts.onComplete) opts.onComplete();
      return;
    }

    const token = speechQueueToken;
    const rate = opts.rate || 0.96;
    const speakers = {};
    let spCount = 0;
    const speakerIds = lines.map(function (ln) {
      if (!(ln.speaker in speakers)) speakers[ln.speaker] = spCount++;
      return speakers[ln.speaker] % 2;
    });

    const useServer = canUseServerTts();
    let prefetchedUrls = null;

    if (useServer) {
      try {
        prefetchedUrls = await Promise.all(lines.map(function (ln, idx) {
          return fetchServerTtsUrl(ln.text, rate, speakerIds[idx]);
        }));
      } catch (e) {
        prefetchedUrls = null;
      }
    }

    for (let i = 0; i < lines.length; i++) {
      if (token !== speechQueueToken) return;
      const line = lines[i];
      if (opts.onLineStart) opts.onLineStart(i, line);

      try {
        if (prefetchedUrls && prefetchedUrls[i]) {
          await playHtmlAudioUrl(prefetchedUrls[i], token, {});
        } else {
          await speakViaBrowserTts(line.text, token, {
            voiceIndex: speakerIds[i],
            rate: rate,
            pitch: speakerIds[i] === 0 ? 1.0 : 0.92
          });
        }
      } catch (err) {
        if (token !== speechQueueToken) return;
        notifySpeaking(false);
        if (err && err.name === 'NotAllowedError') {
          if (opts.onAutoplayBlocked) opts.onAutoplayBlocked();
        } else if (opts.onError) {
          opts.onError(err);
        }
        return;
      }

      if (token !== speechQueueToken) return;
      if (i + 1 < lines.length) {
        await new Promise(function (r) {
          let done = false;
          const finishDelay = function () { if (done) return; done = true; clearTimeout(tid); unregister(); r(); };
          const unregister = registerCancelHook(finishDelay);
          const tid = setTimeout(finishDelay, 260);
        });
      }
    }

    if (token === speechQueueToken) {
      notifySpeaking(false);
      if (opts.onComplete) opts.onComplete();
    }
  }

  global.SpireSound = {
    SFX: SFX,
    speakClip: speakClip,
    speakText: speakText,
    speakDialogue: speakDialogue,
    stopSpeech: stopSpeech,
    setAvailableAudioIds: function (ids) {
      availableAudioIds = new Set(Array.isArray(ids) ? ids.map(String) : []);
    },
    hasAudioClip: hasAudioClip,
    getAvailableAudioCount: function () { return availableAudioIds.size; },
    setServerTts: function (ready, voiceName) {
      serverTtsReady = Boolean(ready);
      serverTtsVoice = String(voiceName || '');
    },
    canUseServerTts: canUseServerTts,
    getTtsEngineLabel: function () {
      if (serverTtsReady) return '离线语音 · ' + (serverTtsVoice || 'Windows SAPI');
      return '浏览器语音合成';
    },
    onSpeakingChange: function (fn) {
      if (typeof fn === 'function') stateListeners.push(fn);
    },
    setMuted: function (f) { muted = Boolean(f); return muted; },
    isMuted: function () { return muted; },
    isSpeaking: function () { return speakingState; }
  };
})(window);
