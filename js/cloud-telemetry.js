(function (global) {
  'use strict';

  const PARTICIPANT_KEY = 'synonym_spire_participant_v1';
  const QUEUE_KEY = 'synonym_spire_sync_queue_v1';
  const SYNCED_COUNT_KEY = 'synonym_spire_synced_count_v1';

  let flushPromise = null;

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

  function isCloudEnabled() {
    const cfg = getCfg();
    if (cfg.provider === 'worker') return Boolean(cfg.workerEndpoint);
    if (cfg.provider === 'supabase') return Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey);
    return false;
  }

  function randomParticipantId() {
    const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    let code = 'S-';
    for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
    return code;
  }

  function loadParticipant() {
    try {
      const raw = localStorage.getItem(PARTICIPANT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.id) return parsed;
      }
    } catch (e) {}
    const created = {
      id: randomParticipantId(),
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
    } catch (e) {
      return [];
    }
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

  function bumpSyncedCount(delta) {
    try { localStorage.setItem(SYNCED_COUNT_KEY, String(getSyncedCount() + (Number(delta) || 0))); } catch (e) {}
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
        error_tag: String(tagId),
        ts: new Date().toISOString()
      }
    });
  }

  async function sendToWorker(cfg, evt) {
    const base = String(cfg.workerEndpoint || '').replace(/\/+$/, '');
    const path = evt.eventType === 'error_tag' ? '/error-tag' : '/attempt';
    const res = await fetch(base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(evt.payload)
    });
    if (!res.ok) throw new Error('Worker telemetry HTTP ' + res.status);
  }

  async function sendToSupabase(cfg, evt) {
    const base = String(cfg.supabaseUrl || '').replace(/\/+$/, '');
    const headers = {
      'Content-Type': 'application/json',
      'apikey': cfg.supabaseAnonKey,
      'Authorization': 'Bearer ' + cfg.supabaseAnonKey
    };
    if (evt.eventType === 'error_tag') {
      const res = await fetch(base + '/rest/v1/rpc/spire_tag_error', {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({
          p_attempt_id: evt.payload.attempt_id,
          p_participant_id: evt.payload.participant_id,
          p_error_tag: evt.payload.error_tag
        })
      });
      if (!res.ok) throw new Error('Supabase RPC tag HTTP ' + res.status);
      return;
    }
    const res = await fetch(base + '/rest/v1/rpc/spire_record_attempt', {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({ p_payload: evt.payload })
    });
    if (!res.ok) throw new Error('Supabase RPC attempt HTTP ' + res.status);
  }

  async function flushQueue() {
    if (!isCloudEnabled()) return { ok: false, pending: loadQueue().length, sent: 0 };
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { ok: false, pending: loadQueue().length, sent: 0 };
    }
    if (flushPromise) return flushPromise;

    flushPromise = (async function () {
      const cfg = getCfg();
      let sent = 0;
      try {
        while (true) {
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
            return { ok: false, pending: loadQueue().length, sent: sent };
          }
        }
        return { ok: true, pending: 0, sent: sent };
      } finally {
        flushPromise = null;
      }
    })();
    return flushPromise;
  }

  function getStatus() {
    const cfg = getCfg();
    const p = loadParticipant();
    return {
      enabled: isCloudEnabled(),
      provider: cfg.provider,
      studyCohort: cfg.studyCohort,
      workerEndpoint: cfg.workerEndpoint,
      participant: p,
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
    isCloudEnabled: isCloudEnabled,
    loadParticipant: loadParticipant,
    setParticipantAlias: setParticipantAlias,
    recordAttemptEvent: recordAttemptEvent,
    recordErrorTagEvent: recordErrorTagEvent,
    flushQueue: flushQueue,
    getStatus: getStatus
  };
})(window);
