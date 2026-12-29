-- Cloudflare D1 (SQLite) schema for 《词境飞升》 cloud A/B telemetry (security parity with Supabase)
-- Apply remotely: npx wrangler d1 execute spire-telemetry --remote --file=schema.sql

CREATE TABLE IF NOT EXISTS spire_participants (
  participant_id TEXT PRIMARY KEY,
  token_hash     TEXT NOT NULL,
  revoked        INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_spire_participants_created ON spire_participants (created_at);

CREATE TABLE IF NOT EXISTS spire_attempts (
  attempt_id         TEXT PRIMARY KEY,
  study_cohort       TEXT NOT NULL DEFAULT '2026-ielts-ab',
  participant_id     TEXT NOT NULL,
  participant_alias  TEXT NOT NULL DEFAULT '',
  assigned_group     TEXT NOT NULL DEFAULT '',
  ts                 TEXT NOT NULL,
  run_id             TEXT NOT NULL DEFAULT '',
  floor              INTEGER NOT NULL DEFAULT 0,
  play_mode          TEXT NOT NULL DEFAULT 'roguelike',
  mode               TEXT NOT NULL DEFAULT '',
  skill              TEXT NOT NULL DEFAULT '',
  item_id            TEXT NOT NULL DEFAULT '',
  source_tag         TEXT NOT NULL DEFAULT '',
  correct            INTEGER NOT NULL DEFAULT 0,
  time_ms            INTEGER NOT NULL DEFAULT 0,
  target_sec         INTEGER NOT NULL DEFAULT 35,
  overtime           INTEGER NOT NULL DEFAULT 0,
  overtime_shield    INTEGER NOT NULL DEFAULT 0,
  used_hint          INTEGER NOT NULL DEFAULT 0,
  error_tag          TEXT NOT NULL DEFAULT '',
  player_elo_before  INTEGER NOT NULL DEFAULT 1200,
  player_elo_after   INTEGER NOT NULL DEFAULT 1200,
  sub_elo_after      INTEGER,
  item_elo_after     INTEGER NOT NULL DEFAULT 1200,
  deleted_at         TEXT,
  created_at         TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_spire_cohort_mode ON spire_attempts (study_cohort, play_mode);
CREATE INDEX IF NOT EXISTS idx_spire_participant_ts ON spire_attempts (participant_id, ts);
CREATE INDEX IF NOT EXISTS idx_spire_participant_created ON spire_attempts (participant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_spire_cohort_errtag ON spire_attempts (study_cohort, error_tag);
