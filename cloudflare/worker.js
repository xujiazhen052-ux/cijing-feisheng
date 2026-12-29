/**
 * 《词境飞升》Cloudflare Worker + Static Assets + D1 Telemetry Backend
 *
 * Routes:
 *   POST /api/telemetry/attempt    - Record one attempt row (idempotent upsert)
 *   POST /api/telemetry/error-tag  - Attach 1-second metacognitive error tag
 *   GET  /api/telemetry/stats      - Protected JSON summary (requires ADMIN_EXPORT_KEY)
 *   GET  /api/telemetry/export     - Protected UTF-8 BOM CSV export (requires ADMIN_EXPORT_KEY)
 *   *                              - Serve static files from ../public via env.ASSETS
 */

const MAX_BODY_BYTES = 8192;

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
    headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, corsHeaders(request, env))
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

async function handleAttempt(request, env) {
  let body;
  try {
    body = await readJsonBody(request);
  } catch (err) {
    return jsonRes({ error: err.message || 'Invalid JSON' }, 400, request, env);
  }

  const attemptId = clampStr(body.attempt_id, 80);
  const participantId = clampStr(body.participant_id, 32);
  const mode = clampStr(body.mode, 32);
  const errorTag = clampStr(body.error_tag, 40);
  if (!/^[A-Za-z0-9_.:#-]{4,80}$/.test(attemptId) || !/^S-[23456789A-HJ-NP-Z]{4,12}$/.test(participantId)) {
    return jsonRes({ error: 'Invalid attempt_id or participant_id format' }, 400, request, env);
  }
  if (!Object.prototype.hasOwnProperty.call(ALLOWED_MODES, mode)) {
    return jsonRes({ error: 'Invalid mode' }, 400, request, env);
  }
  if (!ALLOWED_ERROR_TAGS.has(errorTag)) {
    return jsonRes({ error: 'Invalid error_tag' }, 400, request, env);
  }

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

  await env.DB.prepare(`
    INSERT INTO spire_attempts (
      attempt_id, study_cohort, participant_id, participant_alias, assigned_group,
      ts, run_id, floor, play_mode, mode, skill, item_id, source_tag,
      correct, time_ms, target_sec, overtime, overtime_shield, used_hint,
      error_tag, player_elo_before, player_elo_after, sub_elo_after, item_elo_after,
      updated_at
    ) VALUES (
      ?1, ?2, ?3, ?4, ?5,
      ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13,
      ?14, ?15, ?16, ?17, ?18, ?19,
      ?20, ?21, ?22, ?23, ?24,
      datetime('now')
    )
    ON CONFLICT(attempt_id) DO UPDATE SET
      participant_alias = excluded.participant_alias,
      error_tag = CASE WHEN excluded.error_tag <> '' THEN excluded.error_tag ELSE spire_attempts.error_tag END,
      updated_at = datetime('now')
    WHERE spire_attempts.participant_id = excluded.participant_id
  `).bind(
    attemptId,
    clampStr(body.study_cohort || '2026-ielts-ab', 48),
    participantId,
    clampStr(body.participant_alias, 32),
    (body.assigned_group === 'focus' || body.assigned_group === 'roguelike') ? body.assigned_group : '',
    clampStr(body.ts || new Date().toISOString(), 40),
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
    clampInt(body.item_elo_after, 850, 1950, 1200)
  ).run();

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
  const errorTag = clampStr(body.error_tag, 40);
  if (!attemptId || !participantId || !errorTag) {
    return jsonRes({ error: 'attempt_id, participant_id, and error_tag are required' }, 400, request, env);
  }

  await env.DB.prepare(`
    UPDATE spire_attempts
    SET error_tag = ?1, updated_at = datetime('now')
    WHERE attempt_id = ?2 AND participant_id = ?3
  `).bind(errorTag, attemptId, participantId).run();

  return jsonRes({ ok: true }, 200, request, env);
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
    GROUP BY study_cohort, play_mode
    ORDER BY study_cohort, play_mode
  `).all();

  const tagRows = await env.DB.prepare(`
    SELECT study_cohort, error_tag, COUNT(*) AS tag_count
    FROM spire_attempts
    WHERE error_tag <> ''
    GROUP BY study_cohort, error_tag
    ORDER BY study_cohort, tag_count DESC
  `).all();

  return new Response(JSON.stringify({
    abComparison: abRows.results || [],
    errorTags: tagRows.results || []
  }), {
    status: 200,
    headers: Object.assign({
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }, corsHeaders(request, env))
  });
}

async function handleExport(request, url, env) {
  if (!isAdminAuthorized(request, env)) {
    return jsonRes({ error: 'Unauthorized: invalid export key' }, 401, request, env);
  }
  const cohort = clampStr(url.searchParams.get('cohort'), 48);
  const stmt = cohort
    ? env.DB.prepare('SELECT * FROM spire_attempts WHERE study_cohort = ?1 ORDER BY ts ASC').bind(cohort)
    : env.DB.prepare('SELECT * FROM spire_attempts ORDER BY ts ASC');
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
      if (url.pathname === '/api/telemetry/stats' && request.method === 'GET') {
        return handleStats(request, url, env);
      }
      if (url.pathname === '/api/telemetry/export' && request.method === 'GET') {
        return handleExport(request, url, env);
      }
      return jsonRes({ error: 'Not found' }, 404, request, env);
    }

    // Serve static public web app
    const assetRes = await env.ASSETS.fetch(request);
    const out = new Response(assetRes.body, assetRes);
    out.headers.set('X-Content-Type-Options', 'nosniff');
    out.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    return out;
  }
};
