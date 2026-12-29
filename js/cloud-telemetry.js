(function (global) {
  'use strict';

  const PARTICIPANT_KEY = 'synonym_spire_participant_v1';
  const CONSENT_KEY = 'synonym_spire_telemetry_consent_v1';
  const QUEUE_KEY = 'synonym_spire_sync_queue_v1';
  const SYNCED_COUNT_KEY = 'synonym_spire_synced_count_v1';

  let flushPromise = null;
  let deletePromise = null;
  let erasing = false; // true while deleteMyCloudData runs: blocks enqueue/flush so no old-ID upload can land after erasure

  function getCfg() {
    const root = global.SPIRE_CONFIG || {};
    return Object.assign({
      provider: 'none',
      workerEndpoint: '',
      supabaseUrl: '',
      supabaseAnonKey: '',
      studyCohort: '2026-ielts-ab',
      autoRandomizeAB: false
    }, root.telemetry || {});
  }

  function isCloudConfigured() {
    const cfg = getCfg();
    if (cfg.provider === 'worker') return Boolean(cfg.workerEndpoint);
    if (cfg.provider === 'supabase') return Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey);
    return false;
  }

  function getConsent() {
    try {
      const v = localStorage.getItem(CONSENT_KEY);
      if (v === 'granted' || v === 'declined') return v;
    } catch (e) {}
    return '';
  }

  function setConsent(val) {
    const prev = getConsent();
    const clean = val === 'granted' ? 'granted' : 'declined';
    if (clean === 'declined' || prev !== 'granted') {
      // Never retroactively upload pre-consent / stale queued records when opting in
      saveQueue([]);
    }
    try { localStorage.setItem(CONSENT_KEY, clean); } catch (e) {}
    if (clean === 'granted' && isCloudConfigured()) {
      flushQueue();
    }
    return clean;
  }

  function needsConsentPrompt() {
    return isCloudConfigured() && getConsent() === '';
  }

  function isCloudEnabled() {
    return !erasing && isCloudConfigured() && getConsent() === 'granted';
  }

  function randomParticipantId() {
    const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    const len = 10; // 10 * 5 = 50 bits of entropy (~39M users for 50% collision)
    let code = 'S-';
    try {
      if (global.crypto && typeof global.crypto.getRandomValues === 'function') {
        const bytes = new Uint8Array(len);
        global.crypto.getRandomValues(bytes);
        for (let i = 0; i < len; i++) code += chars[bytes[i] & 31];
        return code;
      }
    } catch (e) {}
    for (let i = 0; i < len; i++) code += chars[Math.floor(Math.random() * chars.length)];
    return code;
  }

  function randomOwnerToken() {
    try {
      if (global.crypto && typeof global.crypto.getRandomValues === 'function') {
        const bytes = new Uint8Array(16);
        global.crypto.getRandomValues(bytes);
        return Array.from(bytes).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
      }
    } catch (e) {}
    const chars = '0123456789abcdef';
    let out = '';
    for (let i = 0; i < 32; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }

  function isHighEntropyParticipantId(id) {
    return /^S-[23456789A-HJ-NP-Z]{10,}$/.test(String(id || ''));
  }

  function loadParticipant() {
    try {
      const raw = localStorage.getItem(PARTICIPANT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.id) {
          let mutated = false;
          if (!isHighEntropyParticipantId(parsed.id)) {
            // Auto-migrate legacy 4-char low-entropy IDs (~20-bit) to 10-char 50-bit IDs + fresh owner token
            parsed.id = randomParticipantId();
            parsed.token = randomOwnerToken();
            parsed.migratedAt = new Date().toISOString();
            saveQueue([]);
            mutated = true;
          } else if (!parsed.token || String(parsed.token).length < 16) {
            parsed.token = randomOwnerToken();
            mutated = true;
          }
          if (mutated) saveParticipant(parsed);
          return parsed;
        }
      }
    } catch (e) {}
    const created = {
      id: randomParticipantId(),
      token: randomOwnerToken(),
      alias: '',
      assignedGroup: '',
      createdAt: new Date().toISOString()
    };
    saveParticipant(created);
    return created;
  }

  function saveParticipant(p) {
    try { localStorage.setItem(PARTICIPANT_KEY, JSON.stringify(p)); } catch (e) {}
  }

  function setParticipantAlias(alias) {
    const p = loadParticipant();
    p.alias = String(alias || '').trim().slice(0, 32);
    saveParticipant(p);
    return p;
  }

  function loadQueue() {
    try {
      const raw = localStorage.getItem(QUEUE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }

  function saveQueue(arr) {
    try {
      const trimmed = arr.length > 300 ? arr.slice(arr.length - 300) : arr;
      localStorage.setItem(QUEUE_KEY, JSON.stringify(trimmed));
    } catch (e) {}
  }

  function getSyncedCount() {
    try { return Number(localStorage.getItem(SYNCED_COUNT_KEY) || 0) || 0; } catch (e) { return 0; }
  }

  function setSyncedCount(val) {
    try { localStorage.setItem(SYNCED_COUNT_KEY, String(Math.max(0, Number(val) || 0))); } catch (e) {}
  }

  function bumpSyncedCount(delta) {
    setSyncedCount(getSyncedCount() + (Number(delta) || 0));
  }

  function enqueue(item) {
    if (!isCloudEnabled()) return;
    const q = loadQueue();
    q.push(item);
    saveQueue(q);
    flushQueue();
  }

  function recordAttemptEvent(logEntry) {
    if (!logEntry || !isCloudEnabled()) return;
    const cfg = getCfg();
    const p = loadParticipant();
    enqueue({
      eventType: 'attempt',
      payload: {
        attempt_id: String(logEntry.attemptId || ''),
        study_cohort: String(cfg.studyCohort || 'default'),
        participant_id: p.id,
        participant_token: p.token,
        participant_alias: p.alias || '',
        assigned_group: p.assignedGroup || '',
        ts: logEntry.ts || new Date().toISOString(),
        run_id: String(logEntry.runId || ''),
        floor: Number(logEntry.floor) || 0,
        play_mode: logEntry.playMode === 'focus' ? 'focus' : 'roguelike',
        mode: String(logEntry.mode || ''),
        skill: String(logEntry.skill || ''),
        item_id: String(logEntry.itemId || ''),
        source_tag: String(logEntry.sourceTag || ''),
        correct: Boolean(logEntry.correct),
        time_ms: Number(logEntry.timeMs) || 0,
        target_sec: Number(logEntry.targetSec) || 35,
        overtime: Boolean(logEntry.overtime),
        overtime_shield: Number(logEntry.overtimeShield) || 0,
        used_hint: Boolean(logEntry.usedHint),
        error_tag: String(logEntry.errorTag || ''),
        player_elo_before: Number(logEntry.playerEloBefore) || 1200,
        player_elo_after: Number(logEntry.playerEloAfter) || 1200,
        sub_elo_after: typeof logEntry.subEloAfter === 'number' ? logEntry.subEloAfter : null,
        item_elo_after: Number(logEntry.itemEloAfter) || 1200
      }
    });
  }

  function recordErrorTagEvent(attemptId, tagId) {
    if (!attemptId || !tagId || !isCloudEnabled()) return;
    const cfg = getCfg();
    const p = loadParticipant();
    enqueue({
      eventType: 'error_tag',
      payload: {
        attempt_id: String(attemptId),
        study_cohort: String(cfg.studyCohort || 'default'),
        participant_id: p.id,
        participant_token: p.token,
        error_tag: String(tagId),
        ts: new Date().toISOString()
      }
    });
  }

  function makeHttpError(label, status) {
    const err = new Error(label + ' HTTP ' + status);
    err.httpStatus = status;
    return err;
  }

  function isPermanentClientStatus(status) {
    return status === 400 || status === 401 || status === 403 || status === 404 || status === 422;
  }

  async function sendToWorker(cfg, evt) {
    const base = String(cfg.workerEndpoint || '').replace(/\/+$/, '');
    const path = evt.eventType === 'error_tag' ? '/error-tag' : '/attempt';
    const res = await fetch(base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(evt.payload)
    });
    if (!res.ok) throw makeHttpError('Worker telemetry', res.status);
  }

  async function sendToSupabase(cfg, evt) {
    const base = String(cfg.supabaseUrl || '').replace(/\/+$/, '');
    const headers = {
      'Content-Type': 'application/json',
      'apikey': cfg.supabaseAnonKey,
      'Authorization': 'Bearer ' + cfg.supabaseAnonKey
    };
    if (evt.eventType === 'error_tag') {
      const res = await fetch(base + '/rest/v1/rpc/spire_tag_error_v2', {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({
          p_attempt_id: evt.payload.attempt_id,
          p_participant_id: evt.payload.participant_id,
          p_error_tag: evt.payload.error_tag,
          p_participant_token: evt.payload.participant_token || loadParticipant().token
        })
      });
      if (!res.ok) throw makeHttpError('Supabase RPC tag', res.status);
      return;
    }
    const payload = Object.assign({}, evt.payload);
    if (!payload.participant_token) payload.participant_token = loadParticipant().token;
    const res = await fetch(base + '/rest/v1/rpc/spire_record_attempt', {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({ p_payload: payload })
    });
    if (!res.ok) throw makeHttpError('Supabase RPC attempt', res.status);
  }

  const MAX_TRANSIENT_RETRIES = 5;

  async function flushQueue() {
    if (!isCloudEnabled()) return { ok: false, pending: loadQueue().length, sent: 0, dropped: 0 };
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { ok: false, pending: loadQueue().length, sent: 0, dropped: 0 };
    }
    if (flushPromise) return flushPromise;
    if (!loadQueue().length) return { ok: true, pending: 0, sent: 0, dropped: 0 };

    const active = (async function () {
      const cfg = getCfg();
      let sent = 0;
      let dropped = 0;
      while (true) {
        if (!isCloudEnabled()) break;
        const q = loadQueue();
        if (!q.length) break;
        const head = q[0];
        try {
          if (cfg.provider === 'worker') await sendToWorker(cfg, head);
          else if (cfg.provider === 'supabase') await sendToSupabase(cfg, head);
          const latest = loadQueue();
          latest.shift();
          saveQueue(latest);
          sent++;
          bumpSyncedCount(1);
        } catch (err) {
          const status = err && Number(err.httpStatus) || 0;
          const latest = loadQueue();
          if (!latest.length) break;
          if (isPermanentClientStatus(status)) {
            // Permanent client rejection (e.g. invalid schema / revoked ID): drop poison item so tail is never blocked
            latest.shift();
            saveQueue(latest);
            dropped++;
            continue;
          }
          const retries = (Number(latest[0]._retries) || 0) + 1;
          if (retries >= MAX_TRANSIENT_RETRIES) {
            latest.shift();
            saveQueue(latest);
            dropped++;
            continue;
          }
          latest[0]._retries = retries;
          saveQueue(latest);
          return { ok: false, pending: latest.length, sent: sent, dropped: dropped };
        }
      }
      const rem = loadQueue().length;
      return { ok: rem === 0, pending: rem, sent: sent, dropped: dropped };
    })();

    flushPromise = active;
    active.finally(function () {
      if (flushPromise === active) flushPromise = null;
    });
    return active;
  }

  function deleteMyCloudData() {
    if (deletePromise) return deletePromise; // de-dupe concurrent clicks: one erasure at a time
    deletePromise = performDeleteMyCloudData();
    deletePromise.then(
      function () { deletePromise = null; },
      function () { deletePromise = null; }
    );
    return deletePromise;
  }

  async function performDeleteMyCloudData() {
    if (!isCloudConfigured()) {
      saveQueue([]);
      setSyncedCount(0);
      return { ok: true, deleted: 0 };
    }
    const cfg = getCfg();
    const p = loadParticipant();
    let deleted = 0;
    // Freeze reporting BEFORE erasing: erasing makes isCloudEnabled() false, so
    // recordAttemptEvent/recordErrorTagEvent/enqueue/flushQueue all stop, and an
    // in-flight flush loop breaks after its current request. Clearing the queue
    // discards not-yet-sent records for the old ID (they are part of what the
    // user asked to erase, so they must not be uploaded after deletion).
    erasing = true;
    saveQueue([]);
    try {
      // Let any in-flight upload land first; the delete request below then
      // scrubs it server-side. Without this wait it could arrive after the
      // delete and resurrect rows under the old ID.
      if (flushPromise) {
        try { await flushPromise; } catch (e) {}
        saveQueue([]);
      }
    if (cfg.provider === 'supabase') {
      const base = String(cfg.supabaseUrl || '').replace(/\/+$/, '');
      const res = await fetch(base + '/rest/v1/rpc/spire_delete_participant_data', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': cfg.supabaseAnonKey,
          'Authorization': 'Bearer ' + cfg.supabaseAnonKey
        },
        body: JSON.stringify({
          p_participant_id: p.id,
          p_participant_token: p.token
        })
      });
      if (!res.ok) throw new Error('删除云端数据失败 (HTTP ' + res.status + ')');
      const data = await res.json().catch(function () { return 0; });
      deleted = Number(data) || 0;
    } else if (cfg.provider === 'worker') {
      const base = String(cfg.workerEndpoint || '').replace(/\/+$/, '');
      const res = await fetch(base + '/delete-participant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ participant_id: p.id, participant_token: p.token })
      });
      if (!res.ok) throw new Error('删除云端数据失败 (HTTP ' + res.status + ')');
      const data = await res.json().catch(function () { return {}; });
      deleted = Number(data && data.deleted) || 0;
    }
    } catch (err) {
      // Erasure failed: identity and consent are untouched, erasing is cleared
      // in finally, so reporting resumes and the user can retry the delete.
      throw err;
    } finally {
      erasing = false;
    }
    // Rotate local anonymous ID after erasure so if user opts back in later they get a fresh non-revoked identity
    saveParticipant({
      id: randomParticipantId(),
      token: randomOwnerToken(),
      alias: '',
      assignedGroup: '',
      createdAt: new Date().toISOString()
    });
    saveQueue([]);
    setSyncedCount(0);
    setConsent('declined');
    return { ok: true, deleted: deleted };
  }

  function getStatus() {
    const cfg = getCfg();
    const p = loadParticipant();
    const consent = getConsent();
    return {
      configured: isCloudConfigured(),
      enabled: isCloudEnabled(),
      consent: consent,
      needsConsent: needsConsentPrompt(),
      provider: cfg.provider,
      studyCohort: cfg.studyCohort,
      workerEndpoint: cfg.workerEndpoint,
      participant: { id: p.id, alias: p.alias || '', assignedGroup: p.assignedGroup || '' },
      pendingCount: loadQueue().length,
      syncedCount: getSyncedCount()
    };
  }

  function init() {
    const cfg = getCfg();
    const p = loadParticipant();
    if (cfg.autoRandomizeAB && !p.assignedGroup && global.SpireEngine) {
      const assigned = Math.random() < 0.5 ? 'focus' : 'roguelike';
      p.assignedGroup = assigned;
      saveParticipant(p);
      global.SpireEngine.setPlayMode(assigned);
    }
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('online', function () { flushQueue(); });
    }
    if (isCloudEnabled() && loadQueue().length) {
      setTimeout(function () { flushQueue(); }, 1200);
    }
  }

  global.SpireTelemetry = {
    init: init,
    getCfg: getCfg,
    isCloudConfigured: isCloudConfigured,
    isCloudEnabled: isCloudEnabled,
    getConsent: getConsent,
    setConsent: setConsent,
    needsConsentPrompt: needsConsentPrompt,
    loadParticipant: loadParticipant,
    setParticipantAlias: setParticipantAlias,
    recordAttemptEvent: recordAttemptEvent,
    recordErrorTagEvent: recordErrorTagEvent,
    flushQueue: flushQueue,
    deleteMyCloudData: deleteMyCloudData,
    getStatus: getStatus
  };
})(window);
