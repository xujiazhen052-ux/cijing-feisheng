-- =============================================================================
-- 《词境飞升》Supabase 云端实验数据采集表结构 + 防刷鉴权 RPC + 用户自助删除
-- 特点：
--   1. 国内校园网/手机直连可用（无需梯子）
--   2. 匿名客户端先征得用户同意才上传；通过 per-browser 令牌 SHA-256 哈希绑定
--      participant_id，防止冒充他人编号、篡改他人标签或删除他人数据
--   3. 严格枚举白名单、时间范围校验、突发频控（30次/分钟）与单人上限（2000条）
--   4. 提供 spire_delete_participant_data RPC，同学可随时一键清空自己的云端记录
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.spire_participants (
  participant_id TEXT PRIMARY KEY,
  token_hash     TEXT NOT NULL,
  revoked        BOOLEAN NOT NULL DEFAULT FALSE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.spire_participants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.spire_participants FROM anon, authenticated;

CREATE INDEX IF NOT EXISTS idx_spire_participants_created_at
  ON public.spire_participants (created_at DESC);

CREATE TABLE IF NOT EXISTS public.spire_attempts (
  attempt_id         TEXT PRIMARY KEY,
  study_cohort       TEXT NOT NULL DEFAULT '2026-ielts-ab',
  participant_id     TEXT NOT NULL,
  participant_alias  TEXT NOT NULL DEFAULT '',
  assigned_group     TEXT NOT NULL DEFAULT '',
  ts                 TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  run_id             TEXT NOT NULL DEFAULT '',
  floor              INTEGER NOT NULL DEFAULT 0,
  play_mode          TEXT NOT NULL DEFAULT 'roguelike' CHECK (play_mode IN ('roguelike', 'focus')),
  mode               TEXT NOT NULL DEFAULT '',
  skill              TEXT NOT NULL DEFAULT '',
  item_id            TEXT NOT NULL DEFAULT '',
  source_tag         TEXT NOT NULL DEFAULT '',
  correct            BOOLEAN NOT NULL DEFAULT FALSE,
  time_ms            INTEGER NOT NULL DEFAULT 0,
  target_sec         INTEGER NOT NULL DEFAULT 35,
  overtime           BOOLEAN NOT NULL DEFAULT FALSE,
  overtime_shield    INTEGER NOT NULL DEFAULT 0,
  used_hint          BOOLEAN NOT NULL DEFAULT FALSE,
  error_tag          TEXT NOT NULL DEFAULT '',
  player_elo_before  INTEGER NOT NULL DEFAULT 1200,
  player_elo_after   INTEGER NOT NULL DEFAULT 1200,
  sub_elo_after      INTEGER,
  item_elo_after     INTEGER NOT NULL DEFAULT 1200,
  deleted_at         TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_spire_attempts_cohort_mode
  ON public.spire_attempts (study_cohort, play_mode);

CREATE INDEX IF NOT EXISTS idx_spire_attempts_participant_ts
  ON public.spire_attempts (participant_id, ts DESC);

CREATE INDEX IF NOT EXISTS idx_spire_attempts_participant_created
  ON public.spire_attempts (participant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_spire_attempts_cohort_errtag
  ON public.spire_attempts (study_cohort, error_tag)
  WHERE error_tag <> '';

ALTER TABLE public.spire_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.spire_attempts FROM anon, authenticated;

-- 1) 写入单道作答日志（令牌 SHA-256 鉴权、严格枚举白名单、服务端推导 skill/target_sec/overtime、Elo 步幅钳位、幂等归属保护与频控）
CREATE OR REPLACE FUNCTION public.spire_record_attempt(p_payload JSONB)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_attempt_id     TEXT := LEFT(TRIM(COALESCE(p_payload->>'attempt_id', '')), 80);
  v_participant_id TEXT := LEFT(TRIM(COALESCE(p_payload->>'participant_id', '')), 32);
  v_token          TEXT := TRIM(COALESCE(p_payload->>'participant_token', ''));
  v_study_cohort   TEXT := LEFT(TRIM(COALESCE(p_payload->>'study_cohort', '2026-ielts-ab')), 48);
  v_token_hash     TEXT;
  v_existing_hash  TEXT;
  v_revoked        BOOLEAN;
  v_play_mode      TEXT := TRIM(COALESCE(p_payload->>'play_mode', ''));
  v_mode           TEXT := TRIM(COALESCE(p_payload->>'mode', ''));
  v_skill          TEXT;
  v_error_tag      TEXT := LEFT(TRIM(COALESCE(p_payload->>'error_tag', '')), 40);
  v_correct        BOOLEAN := COALESCE((p_payload->>'correct')::BOOLEAN, FALSE);
  v_time_ms        INTEGER;
  v_target_sec     INTEGER;
  v_overtime       BOOLEAN;
  v_elo_before     INTEGER;
  v_elo_after      INTEGER;
  v_sub_elo        INTEGER;
  v_item_elo       INTEGER;
  v_ts             TIMESTAMPTZ;
  v_existing_owner TEXT;
  v_existing_del   TIMESTAMPTZ;
  v_recent_count   INTEGER;
  v_total_count    INTEGER;
  v_hourly_users   INTEGER;
BEGIN
  -- 1. Participant ID (4-12 base32 chars; new clients generate 10 chars = 50 bits) & ownership token validation
  IF v_participant_id !~ '^S-[23456789A-HJ-NP-Z]{4,12}$' THEN
    RAISE EXCEPTION 'invalid participant_id format';
  END IF;
  IF v_attempt_id !~ '^[A-Za-z0-9_.:#-]{4,80}$' THEN
    RAISE EXCEPTION 'invalid attempt_id format';
  END IF;
  IF LENGTH(v_token) < 16 OR LENGTH(v_token) > 128 THEN
    RAISE EXCEPTION 'valid participant_token is required';
  END IF;
  IF v_study_cohort !~ '^[A-Za-z0-9._-]{1,48}$' THEN
    v_study_cohort := '2026-ielts-ab';
  END IF;

  -- 2. Mode, skill, play_mode, target_sec & error_tag strict server-side whitelists & derivation
  IF v_play_mode NOT IN ('roguelike', 'focus') THEN
    RAISE EXCEPTION 'invalid play_mode';
  END IF;
  IF v_mode NOT IN (
    'listening_dictation', 'listening_distractor', 'listening_map',
    'reading_tfng', 'reading_synonym', 'reading_heading', 'reading_summary'
  ) THEN
    RAISE EXCEPTION 'invalid mode';
  END IF;
  v_skill := CASE WHEN v_mode LIKE 'listening_%' THEN 'listening' ELSE 'reading' END;
  v_target_sec := CASE v_mode
    WHEN 'listening_dictation'  THEN 25
    WHEN 'listening_distractor' THEN 30
    WHEN 'listening_map'        THEN 30
    WHEN 'reading_tfng'         THEN 45
    WHEN 'reading_synonym'      THEN 40
    WHEN 'reading_heading'      THEN 55
    WHEN 'reading_summary'      THEN 50
    ELSE 35
  END;

  IF v_error_tag <> '' AND v_error_tag NOT IN (
    'miss_turn', 'spell_plural', 'speed_blur', 'trap_bait', 'direction_lost',
    'over_infer_ng', 'synonym_gap', 'locate_miss', 'detail_trap', 'time_rush', 'vocab_unknown'
  ) THEN
    RAISE EXCEPTION 'invalid error_tag';
  END IF;

  -- 3. Register or verify participant ownership token (SHA-256) with row/advisory locking against concurrency races
  v_token_hash := encode(sha256(convert_to(v_token, 'UTF8')), 'hex');
  SELECT token_hash, revoked INTO v_existing_hash, v_revoked
  FROM public.spire_participants
  WHERE participant_id = v_participant_id
  FOR UPDATE;

  IF v_existing_hash IS NULL THEN
    -- Serialize new-participant registration check against concurrent bursts under 200/hr cap
    PERFORM pg_advisory_xact_lock(hashtext('spire_new_participant_gate'));
    SELECT token_hash, revoked INTO v_existing_hash, v_revoked
    FROM public.spire_participants
    WHERE participant_id = v_participant_id
    FOR UPDATE;
  END IF;

  IF v_existing_hash IS NULL THEN
    SELECT COUNT(*) INTO v_hourly_users
    FROM public.spire_participants
    WHERE created_at > NOW() - INTERVAL '1 hour';
    IF v_hourly_users >= 200 THEN
      RAISE EXCEPTION 'new participant rate limit exceeded';
    END IF;
    INSERT INTO public.spire_participants (participant_id, token_hash)
    VALUES (v_participant_id, v_token_hash)
    ON CONFLICT (participant_id) DO NOTHING;
    SELECT token_hash, revoked INTO v_existing_hash, v_revoked
    FROM public.spire_participants
    WHERE participant_id = v_participant_id
    FOR UPDATE;
  END IF;

  IF v_existing_hash IS DISTINCT FROM v_token_hash THEN
    RAISE EXCEPTION 'participant ownership mismatch';
  END IF;
  IF COALESCE(v_revoked, FALSE) THEN
    RAISE EXCEPTION 'participant data was erased';
  END IF;

  -- 4. Attempt ID ownership / idempotency check (reject hijacking another user's attempt_id)
  SELECT participant_id, deleted_at INTO v_existing_owner, v_existing_del
  FROM public.spire_attempts
  WHERE attempt_id = v_attempt_id;

  IF v_existing_owner IS NOT NULL THEN
    IF v_existing_owner <> v_participant_id OR v_existing_del IS NOT NULL THEN
      RAISE EXCEPTION 'attempt_id ownership conflict';
    END IF;
  ELSE
    -- 5. Burst rate limit (max 30 new attempts/min) & total row cap (max 2000/participant)
    SELECT COUNT(*) INTO v_recent_count
    FROM public.spire_attempts
    WHERE participant_id = v_participant_id
      AND created_at > NOW() - INTERVAL '1 minute';
    IF v_recent_count >= 30 THEN
      RAISE EXCEPTION 'rate limit exceeded';
    END IF;

    SELECT COUNT(*) INTO v_total_count
    FROM public.spire_attempts
    WHERE participant_id = v_participant_id;
    IF v_total_count >= 2000 THEN
      RAISE EXCEPTION 'participant quota exceeded';
    END IF;
  END IF;

  -- 6. Server-side numeric clamping, overtime derivation & Elo per-attempt delta sanity bounds
  v_time_ms := GREATEST(200, LEAST(600000, COALESCE((p_payload->>'time_ms')::INTEGER, 1000)));
  v_overtime := (v_time_ms > v_target_sec * 1000);
  v_elo_before := GREATEST(850, LEAST(1950, COALESCE((p_payload->>'player_elo_before')::INTEGER, 1200)));
  v_elo_after := GREATEST(850, LEAST(1950, COALESCE((p_payload->>'player_elo_after')::INTEGER, v_elo_before)));
  -- Enforce Elo step <= 40 and directional consistency with correctness
  IF v_correct THEN
    v_elo_after := GREATEST(v_elo_before, LEAST(v_elo_before + 40, v_elo_after));
  ELSE
    v_elo_after := LEAST(v_elo_before, GREATEST(v_elo_before - 40, v_elo_after));
  END IF;
  v_sub_elo := CASE WHEN p_payload ? 'sub_elo_after' AND jsonb_typeof(p_payload->'sub_elo_after') = 'number'
                    THEN GREATEST(850, LEAST(1950, (p_payload->>'sub_elo_after')::INTEGER)) ELSE NULL END;
  v_item_elo := GREATEST(850, LEAST(1950, COALESCE((p_payload->>'item_elo_after')::INTEGER, 1200)));

  -- 7. Timestamp clamping (prevent forged historic/future timestamps)
  BEGIN
    v_ts := COALESCE((p_payload->>'ts')::TIMESTAMPTZ, NOW());
  EXCEPTION WHEN OTHERS THEN
    v_ts := NOW();
  END;
  IF v_ts < NOW() - INTERVAL '7 days' OR v_ts > NOW() + INTERVAL '10 minutes' THEN
    v_ts := NOW();
  END IF;

  INSERT INTO public.spire_attempts (
    attempt_id, study_cohort, participant_id, participant_alias, assigned_group,
    ts, run_id, floor, play_mode, mode, skill, item_id, source_tag,
    correct, time_ms, target_sec, overtime, overtime_shield, used_hint,
    error_tag, player_elo_before, player_elo_after, sub_elo_after, item_elo_after,
    updated_at
  ) VALUES (
    v_attempt_id,
    v_study_cohort,
    v_participant_id,
    LEFT(COALESCE(p_payload->>'participant_alias', ''), 32),
    CASE WHEN COALESCE(p_payload->>'assigned_group', '') IN ('roguelike', 'focus') THEN p_payload->>'assigned_group' ELSE '' END,
    v_ts,
    LEFT(COALESCE(p_payload->>'run_id', ''), 64),
    GREATEST(0, LEAST(10, COALESCE((p_payload->>'floor')::INTEGER, 0))),
    v_play_mode,
    v_mode,
    v_skill,
    LEFT(COALESCE(p_payload->>'item_id', ''), 64),
    LEFT(COALESCE(p_payload->>'source_tag', ''), 64),
    v_correct,
    v_time_ms,
    v_target_sec,
    v_overtime,
    GREATEST(0, LEAST(40, COALESCE((p_payload->>'overtime_shield')::INTEGER, 0))),
    COALESCE((p_payload->>'used_hint')::BOOLEAN, FALSE),
    v_error_tag,
    v_elo_before,
    v_elo_after,
    v_sub_elo,
    v_item_elo,
    NOW()
  )
  ON CONFLICT (attempt_id) DO UPDATE SET
    participant_alias = EXCLUDED.participant_alias,
    error_tag         = CASE WHEN EXCLUDED.error_tag <> '' THEN EXCLUDED.error_tag ELSE public.spire_attempts.error_tag END,
    updated_at        = NOW()
  WHERE public.spire_attempts.participant_id = EXCLUDED.participant_id
    AND public.spire_attempts.deleted_at IS NULL;
END;
$$;

-- 2) 补写 1 秒元认知错因标签（强校验令牌与合法标签枚举；兼容全新库幂等撤销旧函数）
DO $$
BEGIN
  IF to_regprocedure('public.spire_tag_error(text,text,text)') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.spire_tag_error(TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated';
  END IF;
END;
$$;
CREATE OR REPLACE FUNCTION public.spire_tag_error_v2(
  p_attempt_id        TEXT,
  p_participant_id    TEXT,
  p_error_tag         TEXT,
  p_participant_token TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tag           TEXT := LEFT(TRIM(COALESCE(p_error_tag, '')), 40);
  v_token_hash    TEXT;
  v_existing_hash TEXT;
  v_revoked       BOOLEAN;
BEGIN
  IF TRIM(COALESCE(p_attempt_id, '')) = '' OR TRIM(COALESCE(p_participant_id, '')) = '' THEN
    RAISE EXCEPTION 'attempt_id and participant_id are required';
  END IF;
  IF LENGTH(TRIM(COALESCE(p_participant_token, ''))) < 16 THEN
    RAISE EXCEPTION 'valid participant_token is required';
  END IF;
  IF v_tag NOT IN (
    'miss_turn', 'spell_plural', 'speed_blur', 'trap_bait', 'direction_lost',
    'over_infer_ng', 'synonym_gap', 'locate_miss', 'detail_trap', 'time_rush', 'vocab_unknown'
  ) THEN
    RAISE EXCEPTION 'invalid error_tag';
  END IF;

  v_token_hash := encode(sha256(convert_to(TRIM(p_participant_token), 'UTF8')), 'hex');
  -- Lock the participant row (same lock order as record/delete) so a tag
  -- cannot interleave with erasure: it either lands before the scrub or
  -- observes revoked = TRUE afterwards and is rejected.
  SELECT token_hash, revoked INTO v_existing_hash, v_revoked
  FROM public.spire_participants
  WHERE participant_id = LEFT(TRIM(p_participant_id), 32)
  FOR UPDATE;

  IF v_existing_hash IS NULL OR v_existing_hash IS DISTINCT FROM v_token_hash OR COALESCE(v_revoked, FALSE) THEN
    RAISE EXCEPTION 'participant ownership mismatch';
  END IF;

  UPDATE public.spire_attempts
  SET error_tag = v_tag,
      updated_at = NOW()
  WHERE attempt_id = LEFT(TRIM(p_attempt_id), 80)
    AND participant_id = LEFT(TRIM(p_participant_id), 32)
    AND deleted_at IS NULL;
END;
$$;

-- 3) 用户自助清除本人云端记录（验证令牌哈希后清洗字段、标记 deleted_at 并吊销该编号）
CREATE OR REPLACE FUNCTION public.spire_delete_participant_data(
  p_participant_id    TEXT,
  p_participant_token TEXT
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pid           TEXT := LEFT(TRIM(COALESCE(p_participant_id, '')), 32);
  v_token         TEXT := TRIM(COALESCE(p_participant_token, ''));
  v_token_hash    TEXT;
  v_existing_hash TEXT;
  v_erased        INTEGER := 0;
BEGIN
  IF v_pid = '' OR LENGTH(v_token) < 16 THEN
    RAISE EXCEPTION 'valid participant_id and participant_token are required';
  END IF;

  v_token_hash := encode(sha256(convert_to(v_token, 'UTF8')), 'hex');
  -- Lock the participant row for the whole erasure. spire_record_attempt and
  -- spire_tag_error_v2 take the same row lock before writing, so a concurrent
  -- upload is serialized either entirely before this delete (and is scrubbed
  -- below) or entirely after it (and then sees revoked = TRUE and is
  -- rejected). Without the lock an upload could insert after the scrub and
  -- resurrect rows under an ID the client has already rotated away.
  SELECT token_hash INTO v_existing_hash
  FROM public.spire_participants
  WHERE participant_id = v_pid
  FOR UPDATE;

  IF v_existing_hash IS NULL THEN
    RETURN 0;
  END IF;
  IF v_existing_hash IS DISTINCT FROM v_token_hash THEN
    RAISE EXCEPTION 'participant ownership mismatch';
  END IF;

  UPDATE public.spire_attempts
  SET deleted_at = NOW(),
      participant_alias = '',
      run_id = '',
      item_id = '',
      source_tag = '',
      error_tag = '',
      updated_at = NOW()
  WHERE participant_id = v_pid
    AND deleted_at IS NULL;
  GET DIAGNOSTICS v_erased = ROW_COUNT;

  UPDATE public.spire_participants
  SET revoked = TRUE
  WHERE participant_id = v_pid;

  RETURN v_erased;
END;
$$;

REVOKE ALL ON FUNCTION public.spire_record_attempt(JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.spire_tag_error_v2(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.spire_delete_participant_data(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.spire_record_attempt(JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.spire_tag_error_v2(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.spire_delete_participant_data(TEXT, TEXT) TO anon, authenticated;

-- 课题分析快捷视图（仅供管理员查看，开启 security_invoker，严格排除已软删除记录）
CREATE OR REPLACE VIEW public.v_ab_comparison
WITH (security_invoker = true) AS
SELECT
  study_cohort,
  play_mode,
  COUNT(DISTINCT participant_id)                                        AS participants,
  COUNT(*)                                                              AS total_attempts,
  ROUND(100.0 * AVG(CASE WHEN correct THEN 1 ELSE 0 END), 1)            AS accuracy_pct,
  ROUND(AVG(time_ms) / 1000.0, 2)                                       AS avg_sec,
  ROUND(100.0 * AVG(CASE WHEN overtime THEN 1 ELSE 0 END), 1)           AS overtime_pct,
  ROUND(AVG(player_elo_after), 1)                                       AS avg_elo
FROM public.spire_attempts
WHERE deleted_at IS NULL
GROUP BY study_cohort, play_mode
ORDER BY study_cohort, play_mode;

CREATE OR REPLACE VIEW public.v_error_tag_summary
WITH (security_invoker = true) AS
SELECT
  study_cohort,
  error_tag,
  COUNT(*) AS tag_count,
  ROUND(100.0 * COUNT(*) / NULLIF(SUM(COUNT(*)) OVER (PARTITION BY study_cohort), 0), 1) AS share_pct
FROM public.spire_attempts
WHERE deleted_at IS NULL
  AND error_tag <> ''
GROUP BY study_cohort, error_tag
ORDER BY study_cohort, tag_count DESC;

REVOKE ALL ON public.v_ab_comparison FROM anon, authenticated;
REVOKE ALL ON public.v_error_tag_summary FROM anon, authenticated;
