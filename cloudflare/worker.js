/**
 * 《词境飞升》Cloudflare Worker + Static Assets + D1 Telemetry Backend
 * Security parity with Supabase RPCs:
 *   - Per-browser participant_token SHA-256 ownership binding (prevents spoofing/overwriting)
 *   - Strict participant_id (4-12 Base32), attempt_id, study_cohort, mode & error_tag whitelists
 *   - Server-derived skill, target_sec, overtime & Elo step sanity bounds (<= 40, directional)
 *   - Rate limiting (200 new users/hr, 30 attempts/min/user, 2000 attempts/user cap)
 *   - Self-service erasure: POST /api/telemetry/delete-participant (scrubs rows & revokes ID)
 *   - Header-only admin export (X-Admin-Key) with CSV formula neutralization
 *   - Strict Content-Security-Policy on static assets
 *
 * Routes:
 *   POST /api/telemetry/attempt            - Record one attempt row (token-bound, idempotent)
 *   POST /api/telemetry/error-tag          - Attach 1-second metacognitive error tag (token-bound)
 *   POST /api/telemetry/delete-participant - Self-service cloud data erasure (token-bound)
 *   GET  /api/telemetry/stats              - Protected JSON summary (X-Admin-Key header only)
 *   GET  /api/telemetry/export             - Protected UTF-8 BOM CSV export (X-Admin-Key header only)
 *   *                                      - Serve static files from ../public via env.ASSETS
 */

const MAX_BODY_BYTES = 8192;

const STATIC_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob: data:",
  "connect-src 'self' https: http://127.0.0.1:* http://localhost:*",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'"
].join('; ');

const ALLOWED_MODES = {
  listening_dictation: 25,
  listening_distractor: 30,
  listening_map: 30,
  reading_tfng: 45,
  reading_synonym: 40,
  reading_heading: 55,
  reading_summary: 50
};

const ALLOWED_ERROR_TAGS = new Set([
  '', 'miss_turn', 'spell_plural', 'speed_blur', 'trap_bait', 'direction_lost',
  'over_infer_ng', 'synonym_gap', 'locate_miss', 'detail_trap', 'time_rush', 'vocab_unknown'
]);

function clampStr(val, maxLen) {
  return String(val == null ? '' : val).trim().slice(0, maxLen);
}

function clampInt(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function timingSafeEqual(a, b) {
  const sa = String(a || '');
  const sb = String(b || '');
  if (!sa || sa.length !== sb.length) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i++) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(String(text || ''));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest)).map(function (b) {
    return b.toString(16).padStart(2, '0');
  }).join('');
}

function corsHeaders(request, env) {
  const headers = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin'
  };
  const reqOrigin = request.headers.get('Origin') || '';
  const allowed = clampStr(env.ALLOWED_ORIGIN, 200);
  const selfOrigin = new URL(request.url).origin;
  if (reqOrigin && (reqOrigin === selfOrigin || (allowed && reqOrigin === allowed))) {
    headers['Access-Control-Allow-Origin'] = reqOrigin;
    headers['Vary'] = 'Origin';
    headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type, X-Admin-Key';
  }
  return headers;
}

function jsonRes(body, status, request, env) {
  return new Response(JSON.stringify(body), {
    status: status,
    headers: Object.assign({
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }, corsHeaders(request, env))
  });
}

async function readJsonBody(request) {
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    throw new Error('Payload too large');
  }
  return raw ? JSON.parse(raw) : {};
}

function isAdminAuthorized(request, env) {
  const expected = String(env.ADMIN_EXPORT_KEY || '').trim();
  if (!expected) return false;
  // Require X-Admin-Key header strictly (never accept secrets in URL query parameters)
  const provided = request.headers.get('X-Admin-Key') || '';
  return timingSafeEqual(provided.trim(), expected);
}

function csvCell(val) {
  let s = String(val == null ? '' : val);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

function clampTimestampIso(rawTs) {
  const now = Date.now();
  const parsed = rawTs ? Date.parse(String(rawTs)) : NaN;
  if (!Number.isFinite(parsed)) return new Date(now).toISOString();
  if (parsed < now - 7 * 86400 * 1000 || parsed > now + 10 * 60 * 1000) {
    return new Date(now).toISOString();
  }
  return new Date(parsed).toISOString();
}

async function verifyOrRegisterParticipant(env, participantId, token, allowRegister, allowRevoked) {
  if (!/^S-[23456789A-HJ-NP-Z]{4,12}$/.test(participantId)) {
    return { ok: false, status: 400, error: 'Invalid participant_id format' };
  }
  if (!token || token.length < 16 || token.length > 128) {
    return { ok: false, status: 400, error: 'Valid participant_token (16-128 chars) is required' };
  }

  const tokenHash = await sha256Hex(token);
  let row = await env.DB.prepare(
    'SELECT token_hash, revoked FROM spire_participants WHERE participant_id = ?1'
  ).bind(participantId).first();

  if (!row) {
    if (!allowRegister) {
      return { ok: false, status: 404, notFound: true, error: 'Participant not found' };
    }
    const hourly = await env.DB.prepare(
      "SELECT COUNT(*) AS cnt FROM spire_participants WHERE created_at > datetime('now', '-1 hour')"
    ).first();
    if (Number(hourly && hourly.cnt) >= 200) {
      return { ok: false, status: 429, error: 'New participant rate limit exceeded' };
    }
    await env.DB.prepare(
      'INSERT OR IGNORE INTO spire_participants (participant_id, token_hash, revoked) VALUES (?1, ?2, 0)'
    ).bind(participantId, tokenHash).run();
    row = await env.DB.prepare(
      'SELECT token_hash, revoked FROM spire_participants WHERE participant_id = ?1'
    ).bind(participantId).first();
  }

  if (!row || !timingSafeEqual(row.token_hash, tokenHash)) {
    return { ok: false, status: 403, error: 'Participant ownership mismatch' };
  }
  if (Number(row.revoked) === 1 && !allowRevoked) {
    return { ok: false, status: 403, error: 'Participant data was erased' };
  }
  return { ok: true, tokenHash: tokenHash };
}

async function handleAttempt(request, env) {
  let body;
  try {
    body = await readJsonBody(request);
  } catch (err) {
    return jsonRes({ error: err.message || 'Invalid JSON' }, 400, request, env);
  }

  const attemptId = clampStr(body.attempt_id, 80);
  const participantId = clampStr(body.participant_id, 32);
  const participantToken = clampStr(body.participant_token, 128);
  const mode = clampStr(body.mode, 32);
  const errorTag = clampStr(body.error_tag, 40);
  if (!/^[A-Za-z0-9_.:#-]{4,80}$/.test(attemptId)) {
    return jsonRes({ error: 'Invalid attempt_id format' }, 400, request, env);
  }
  if (!Object.prototype.hasOwnProperty.call(ALLOWED_MODES, mode)) {
    return jsonRes({ error: 'Invalid mode' }, 400, request, env);
  }
  if (!ALLOWED_ERROR_TAGS.has(errorTag)) {
    return jsonRes({ error: 'Invalid error_tag' }, 400, request, env);
  }

  const auth = await verifyOrRegisterParticipant(env, participantId, participantToken, true);
  if (!auth.ok) {
    return jsonRes({ error: auth.error }, auth.status, request, env);
  }

  // Idempotency & attempt_id ownership check
  const existing = await env.DB.prepare(
    'SELECT participant_id, deleted_at FROM spire_attempts WHERE attempt_id = ?1'
  ).bind(attemptId).first();
  if (existing) {
    if (existing.participant_id !== participantId || existing.deleted_at !== null) {
      return jsonRes({ error: 'attempt_id ownership conflict' }, 409, request, env);
    }
  } else {
    // Burst rate limit (30/min) & per-participant quota (2000 rows)
    const burst = await env.DB.prepare(
      "SELECT COUNT(*) AS cnt FROM spire_attempts WHERE participant_id = ?1 AND created_at > datetime('now', '-1 minute')"
    ).bind(participantId).first();
    if (Number(burst && burst.cnt) >= 30) {
      return jsonRes({ error: 'Rate limit exceeded' }, 429, request, env);
    }
    const total = await env.DB.prepare(
      'SELECT COUNT(*) AS cnt FROM spire_attempts WHERE participant_id = ?1'
    ).bind(participantId).first();
    if (Number(total && total.cnt) >= 2000) {
      return jsonRes({ error: 'Participant quota exceeded' }, 429, request, env);
    }
  }

  const rawCohort = clampStr(body.study_cohort || '2026-ielts-ab', 48);
  const studyCohort = /^[A-Za-z0-9._-]{1,48}$/.test(rawCohort) ? rawCohort : '2026-ielts-ab';
  const playMode = body.play_mode === 'focus' ? 'focus' : 'roguelike';
  const skill = mode.startsWith('listening_') ? 'listening' : 'reading';
  const targetSec = ALLOWED_MODES[mode];
  const timeMs = clampInt(body.time_ms, 200, 600000, 1000);
  const overtime = timeMs > targetSec * 1000 ? 1 : 0;
  const correct = body.correct ? 1 : 0;
  const eloBefore = clampInt(body.player_elo_before, 850, 1950, 1200);
  let eloAfter = clampInt(body.player_elo_after, 850, 1950, eloBefore);
  eloAfter = correct
    ? Math.max(eloBefore, Math.min(eloBefore + 40, eloAfter))
    : Math.min(eloBefore, Math.max(eloBefore - 40, eloAfter));
  const subElo = (typeof body.sub_elo_after === 'number' && Number.isFinite(body.sub_elo_after))
    ? clampInt(body.sub_elo_after, 850, 1950, 1200)
    : null;

  const insertRes = await env.DB.prepare(`
    INSERT INTO spire_attempts (
      attempt_id, study_cohort, participant_id, participant_alias, assigned_group,
      ts, run_id, floor, play_mode, mode, skill, item_id, source_tag,
      correct, time_ms, target_sec, overtime, overtime_shield, used_hint,
      error_tag, player_elo_before, player_elo_after, sub_elo_after, item_elo_after,
      updated_at
    ) SELECT
      ?1, ?2, ?3, ?4, ?5,
      ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13,
      ?14, ?15, ?16, ?17, ?18, ?19,
      ?20, ?21, ?22, ?23, ?24,
      datetime('now')
    WHERE EXISTS (
      -- Re-check ownership/revocation atomically with the insert: if erasure
      -- committed after verifyOrRegisterParticipant, this writes nothing
      -- instead of resurrecting rows under the erased ID.
      SELECT 1 FROM spire_participants
      WHERE participant_id = ?25 AND token_hash = ?26 AND revoked = 0
    )
    ON CONFLICT(attempt_id) DO UPDATE SET
      participant_alias = excluded.participant_alias,
      error_tag = CASE WHEN excluded.error_tag <> '' THEN excluded.error_tag ELSE spire_attempts.error_tag END,
      updated_at = datetime('now')
    WHERE spire_attempts.participant_id = excluded.participant_id
      AND spire_attempts.deleted_at IS NULL
  `).bind(
    attemptId,
    studyCohort,
    participantId,
    clampStr(body.participant_alias, 32),
    (body.assigned_group === 'focus' || body.assigned_group === 'roguelike') ? body.assigned_group : '',
    clampTimestampIso(body.ts),
    clampStr(body.run_id, 64),
    clampInt(body.floor, 0, 10, 0),
    playMode,
    mode,
    skill,
    clampStr(body.item_id, 64),
    clampStr(body.source_tag, 64),
    correct,
    timeMs,
    targetSec,
    overtime,
    clampInt(body.overtime_shield, 0, 40, 0),
    body.used_hint ? 1 : 0,
    errorTag,
    eloBefore,
    eloAfter,
    subElo,
    clampInt(body.item_elo_after, 850, 1950, 1200),
    participantId,
    auth.tokenHash
  ).run();
  if (!insertRes || !insertRes.meta || Number(insertRes.meta.changes) === 0) {
    return jsonRes({ error: 'Participant data was erased' }, 403, request, env);
  }

  return jsonRes({ ok: true }, 200, request, env);
}

async function handleErrorTag(request, env) {
  let body;
  try {
    body = await readJsonBody(request);
  } catch (err) {
    return jsonRes({ error: err.message || 'Invalid JSON' }, 400, request, env);
  }
  const attemptId = clampStr(body.attempt_id, 80);
  const participantId = clampStr(body.participant_id, 32);
  const participantToken = clampStr(body.participant_token, 128);
  const errorTag = clampStr(body.error_tag, 40);
  if (!attemptId || !errorTag || !ALLOWED_ERROR_TAGS.has(errorTag)) {
    return jsonRes({ error: 'Valid attempt_id and error_tag are required' }, 400, request, env);
  }

  const auth = await verifyOrRegisterParticipant(env, participantId, participantToken, false);
  if (!auth.ok) {
    return jsonRes({ error: auth.error }, auth.status, request, env);
  }

  await env.DB.prepare(`
    UPDATE spire_attempts
    SET error_tag = ?1, updated_at = datetime('now')
    WHERE attempt_id = ?2 AND participant_id = ?3 AND deleted_at IS NULL
      AND EXISTS (
        SELECT 1 FROM spire_participants
        WHERE participant_id = ?3 AND token_hash = ?4 AND revoked = 0
      )
  `).bind(errorTag, attemptId, participantId, auth.tokenHash).run();

  return jsonRes({ ok: true }, 200, request, env);
}

async function handleDeleteParticipant(request, env) {
  let body;
  try {
    body = await readJsonBody(request);
  } catch (err) {
    return jsonRes({ error: err.message || 'Invalid JSON' }, 400, request, env);
  }
  const participantId = clampStr(body.participant_id, 32);
  const participantToken = clampStr(body.participant_token, 128);
  // allowRevoked: erasure is idempotent (parity with Supabase returning 0).
  // A repeat delete with the correct token succeeds with deleted=0 instead
  // of 403, so a lost first response cannot wedge the client's ID rotation.
  const auth = await verifyOrRegisterParticipant(env, participantId, participantToken, false, true);
  if (!auth.ok) {
    if (auth.notFound) return jsonRes({ ok: true, deleted: 0 }, 200, request, env);
    return jsonRes({ error: auth.error }, auth.status, request, env);
  }

  // Scrub + revoke in one D1 batch (single transaction): no window where rows
  // are scrubbed but the ID is still writable, or vice versa. Combined with
  // the conditional writes in attempt/error-tag, an upload racing this delete
  // either lands first (and is scrubbed here) or writes nothing afterwards.
  const batchRes = await env.DB.batch([
    env.DB.prepare(`
      UPDATE spire_attempts
      SET deleted_at = datetime('now'),
          participant_alias = '',
          run_id = '',
          item_id = '',
          source_tag = '',
          error_tag = '',
          updated_at = datetime('now')
      WHERE participant_id = ?1 AND deleted_at IS NULL
    `).bind(participantId),
    env.DB.prepare(
      'UPDATE spire_participants SET revoked = 1 WHERE participant_id = ?1'
    ).bind(participantId)
  ]);

  const deleted = Number(batchRes && batchRes[0] && batchRes[0].meta && batchRes[0].meta.changes) || 0;
  return jsonRes({ ok: true, deleted: deleted }, 200, request, env);
}

async function handleStats(request, url, env) {
  if (!isAdminAuthorized(request, env)) {
    return jsonRes({ error: 'Unauthorized: set ADMIN_EXPORT_KEY and pass X-Admin-Key header' }, 401, request, env);
  }
  const abRows = await env.DB.prepare(`
    SELECT study_cohort, play_mode,
           COUNT(DISTINCT participant_id) AS participants,
           COUNT(*) AS total_attempts,
           ROUND(100.0 * AVG(correct), 1) AS accuracy_pct,
           ROUND(AVG(time_ms) / 1000.0, 2) AS avg_sec,
           ROUND(100.0 * AVG(overtime), 1) AS overtime_pct,
           ROUND(AVG(player_elo_after), 1) AS avg_elo
    FROM spire_attempts
    WHERE deleted_at IS NULL
    GROUP BY study_cohort, play_mode
    ORDER BY study_cohort, play_mode
  `).all();

  const tagRows = await env.DB.prepare(`
    SELECT study_cohort, error_tag, COUNT(*) AS tag_count
    FROM spire_attempts
    WHERE deleted_at IS NULL AND error_tag <> ''
    GROUP BY study_cohort, error_tag
    ORDER BY study_cohort, tag_count DESC
  `).all();

  return jsonRes({
    abComparison: abRows.results || [],
    errorTags: tagRows.results || []
  }, 200, request, env);
}

async function handleExport(request, url, env) {
  if (!isAdminAuthorized(request, env)) {
    return jsonRes({ error: 'Unauthorized: invalid export key' }, 401, request, env);
  }
  const cohort = clampStr(url.searchParams.get('cohort'), 48);
  const stmt = cohort
    ? env.DB.prepare('SELECT * FROM spire_attempts WHERE deleted_at IS NULL AND study_cohort = ?1 ORDER BY ts ASC').bind(cohort)
    : env.DB.prepare('SELECT * FROM spire_attempts WHERE deleted_at IS NULL ORDER BY ts ASC');
  const res = await stmt.all();
  const rows = res.results || [];

  const cols = [
    'attempt_id', 'study_cohort', 'participant_id', 'participant_alias', 'assigned_group',
    'ts', 'run_id', 'floor', 'play_mode', 'mode', 'skill', 'item_id', 'source_tag',
    'correct', 'time_ms', 'target_sec', 'overtime', 'overtime_shield', 'used_hint',
    'error_tag', 'player_elo_before', 'player_elo_after', 'sub_elo_after', 'item_elo_after'
  ];

  const lines = [cols.join(',')];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    lines.push(cols.map(function (c) { return csvCell(r[c]); }).join(','));
  }

  const csv = '\uFEFF' + lines.join('\r\n');
  const dateTag = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    status: 200,
    headers: Object.assign({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="spire-class-attempts-' + dateTag + '.csv"',
      'Cache-Control': 'no-store'
    }, corsHeaders(request, env))
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/telemetry/')) {
      if (request.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: corsHeaders(request, env) });
      }
      if (!env.DB) {
        return jsonRes({ error: 'D1 database binding DB is not configured' }, 500, request, env);
      }
      if (url.pathname === '/api/telemetry/attempt' && request.method === 'POST') {
        return handleAttempt(request, env);
      }
      if (url.pathname === '/api/telemetry/error-tag' && request.method === 'POST') {
        return handleErrorTag(request, env);
      }
      if (url.pathname === '/api/telemetry/delete-participant' && request.method === 'POST') {
        return handleDeleteParticipant(request, env);
      }
      if (url.pathname === '/api/telemetry/stats' && request.method === 'GET') {
        return handleStats(request, url, env);
      }
      if (url.pathname === '/api/telemetry/export' && request.method === 'GET') {
        return handleExport(request, url, env);
      }
      return jsonRes({ error: 'Not found' }, 404, request, env);
    }

    // Serve static public web app with strict CSP & security headers
    const assetRes = await env.ASSETS.fetch(request);
    const out = new Response(assetRes.body, assetRes);
    out.headers.set('X-Content-Type-Options', 'nosniff');
    out.headers.set('X-Frame-Options', 'SAMEORIGIN');
    out.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    out.headers.set('Content-Security-Policy', STATIC_CSP);
    return out;
  }
};
