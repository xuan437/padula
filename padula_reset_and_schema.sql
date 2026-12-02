-- ============================================================================
-- SECTION 1: HEADER
-- ============================================================================
-- BACK UP THE DATABASE BEFORE RUNNING. This script deletes all existing data.
--
-- Target Database : PostgreSQL / Supabase (14+)
-- System          : Padula Sports - Tournament Analytics (Asian College Athletics, Dumaguete)
-- Purpose         : Atomically reset all tournament data and rebuild the exact
--                   Padula schema, indexes, and bracket calculation function
--                   used by src/context/AppContext.tsx.
--
-- Assumptions:
--   1. All 21 tables listed in SECTION 2 already exist in the target `public`
--      schema when running the full reset; on a brand-new empty database, run
--      SECTION 3 first or omit SECTION 2.
--   2. `TEXT` primary keys are used across all tables to match the Padula
--      frontend IDs (e.g., `d1`, `t1`, `m1`, `ev-1`, `off-sk-1`).
--   3. `users.email` and `staff.email` enforce `@asiancollege.edu.ph` institutional
--      access, matching the Google sign-in and staff portal rules.
--   4. `matches.team_a` and `matches.team_b` store team/department names (with
--      `'TBD'` / `'BYE'` placeholders allowed before advancement) and `matches.status`
--      supports `'scheduled' | 'live' | 'submitted' | 'finished' | 'cancelled'`.
-- ============================================================================

BEGIN;

-- ============================================================================
-- SECTION 2: RESET
-- ============================================================================
TRUNCATE TABLE
  match_score_audits,
  bracket_predictions,
  bracket_votes,
  ladder_challenges,
  ladder_entries,
  email_send_logs,
  staff_invitations,
  access_requests,
  announcements,
  audit_logs,
  matches,
  players,
  teams,
  officials,
  tournament_events,
  divisions,
  venues,
  departments,
  staff,
  users,
  system_settings
RESTART IDENTITY CASCADE;

-- ============================================================================
-- SECTION 3: SCHEMA
-- ============================================================================

CREATE TABLE IF NOT EXISTS departments (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL UNIQUE,
  short_name TEXT NOT NULL UNIQUE,
  color      TEXT NOT NULL DEFAULT '#0284c7',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS venues (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL UNIQUE,
  capacity   INTEGER DEFAULT 0,
  location   TEXT,
  sports     JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS divisions (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  sport_id   TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_divisions_name_sport UNIQUE (name, sport_id)
);

CREATE TABLE IF NOT EXISTS users (
  id                      TEXT PRIMARY KEY,
  name                    TEXT NOT NULL,
  role                    TEXT NOT NULL DEFAULT 'guest',
  username                TEXT,
  email                   TEXT UNIQUE,
  assigned_sport          TEXT,
  assigned_competition_id TEXT,
  department              TEXT REFERENCES departments(id) ON DELETE SET NULL,
  avatar_initials         TEXT,
  gmail_verified          BOOLEAN NOT NULL DEFAULT false,
  status                  TEXT NOT NULL DEFAULT 'active',
  is_active               BOOLEAN NOT NULL DEFAULT true,
  password                TEXT,
  is_default_password     BOOLEAN NOT NULL DEFAULT false,
  invitation_status       TEXT,
  invitation_id           TEXT,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_users_email_domain
    CHECK (email IS NULL OR lower(email) LIKE '%@asiancollege.edu.ph'),
  CONSTRAINT chk_users_role
    CHECK (role IN ('director', 'coordinator', 'scorer', 'guest')),
  CONSTRAINT chk_users_status
    CHECK (status IN ('active', 'disabled'))
);

CREATE TABLE IF NOT EXISTS staff (
  id                      TEXT PRIMARY KEY,
  email                   TEXT NOT NULL UNIQUE,
  name                    TEXT NOT NULL,
  role                    TEXT NOT NULL,
  assigned_sport          TEXT,
  assigned_competition_id TEXT,
  department              TEXT REFERENCES departments(id) ON DELETE SET NULL,
  status                  TEXT NOT NULL DEFAULT 'active',
  password                TEXT,
  must_change_password    BOOLEAN NOT NULL DEFAULT false,
  invitation_status       TEXT,
  invitation_id           TEXT,
  added_by                TEXT,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_staff_email_domain
    CHECK (lower(email) LIKE '%@asiancollege.edu.ph'),
  CONSTRAINT chk_staff_role
    CHECK (role IN ('director', 'coordinator', 'scorer')),
  CONSTRAINT chk_staff_status
    CHECK (status IN ('active', 'disabled', 'pending'))
);

CREATE TABLE IF NOT EXISTS officials (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  role        TEXT NOT NULL,
  sport       TEXT,
  affiliation TEXT,
  license_id  TEXT,
  contact     TEXT,
  is_active   BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_officials_role
    CHECK (role IN ('scorekeeper', 'referee', 'coach', 'manager'))
);

CREATE TABLE IF NOT EXISTS teams (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  sport      TEXT NOT NULL,
  department TEXT REFERENCES departments(id) ON DELETE SET NULL,
  division   TEXT,
  coach      TEXT,
  trainer    TEXT,
  seed       INTEGER,
  color      TEXT DEFAULT '#0284c7',
  players    JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active  BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS players (
  id                     TEXT PRIMARY KEY,
  name                   TEXT NOT NULL,
  student_id             TEXT,
  email                  TEXT,
  department             TEXT REFERENCES departments(id) ON DELETE SET NULL,
  sport                  TEXT NOT NULL,
  team_id                TEXT REFERENCES teams(id) ON DELETE SET NULL,
  team_name              TEXT,
  jersey_number          TEXT,
  position               TEXT,
  gwa                    NUMERIC(3,2),
  medical_cleared        BOOLEAN NOT NULL DEFAULT false,
  date_of_birth          TEXT,
  place_of_birth         TEXT,
  manager                TEXT,
  int_matches            INTEGER NOT NULL DEFAULT 0,
  int_goals              INTEGER NOT NULL DEFAULT 0,
  current_season_goals   INTEGER NOT NULL DEFAULT 0,
  current_season_assists INTEGER NOT NULL DEFAULT 0,
  roster_status          TEXT NOT NULL DEFAULT 'in_play',
  fouls                  INTEGER NOT NULL DEFAULT 0,
  foul_breakdown         JSONB NOT NULL DEFAULT '{}'::jsonb,
  foul_logs              JSONB NOT NULL DEFAULT '[]'::jsonb,
  sport_stats            JSONB NOT NULL DEFAULT '{}'::jsonb,
  performance_trend      JSONB NOT NULL DEFAULT '[]'::jsonb,
  career_history         JSONB NOT NULL DEFAULT '[]'::jsonb,
  match_stats            JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active              BOOLEAN NOT NULL DEFAULT true,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_players_roster_status
    CHECK (roster_status IN ('in_play', 'reserved'))
);

CREATE TABLE IF NOT EXISTS tournament_events (
  id                          TEXT PRIMARY KEY,
  name                        TEXT NOT NULL,
  sport                       TEXT NOT NULL,
  division                    TEXT,
  format                      TEXT NOT NULL DEFAULT 'single_elimination',
  category                    TEXT,
  dates                       TEXT,
  start_date                  TEXT,
  end_date                    TEXT,
  start_time                  TEXT,
  venue                       TEXT,
  referee                     TEXT,
  status                      TEXT NOT NULL DEFAULT 'published',
  archived                    BOOLEAN NOT NULL DEFAULT false,
  archived_at                 TIMESTAMPTZ,
  bracket                     JSONB NOT NULL DEFAULT '[]'::jsonb,
  advancing_teams_count       INTEGER DEFAULT 4,
  seeding_mode                TEXT DEFAULT 'seeded',
  season_year                 INTEGER,
  group_count                 INTEGER DEFAULT 2,
  advancing_per_group         INTEGER DEFAULT 2,
  swiss_rounds                INTEGER DEFAULT 3,
  double_elim_reset           BOOLEAN DEFAULT true,
  lower_bracket_enabled       BOOLEAN DEFAULT true,
  allow_changes_after_start   BOOLEAN DEFAULT false,
  enable_prediction_bracket   BOOLEAN DEFAULT false,
  enable_voting_bracket       BOOLEAN DEFAULT false,
  voting_closes_at            TIMESTAMPTZ,
  enable_custom_bracket_media BOOLEAN DEFAULT false,
  created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_tournament_events_format
    CHECK (format IN (
      'single_elimination', 'double_elimination', 'round_robin',
      'group_stage', 'swiss', 'ladder', 'point_system',
      'combined_rr_elim', 'combined_pts_elim', 'pool_play_knockout'
    )),
  CONSTRAINT chk_tournament_events_status
    CHECK (status IN ('draft', 'published', 'ongoing', 'finished', 'archived'))
);

CREATE TABLE IF NOT EXISTS matches (
  id                    TEXT PRIMARY KEY,
  event_id              TEXT REFERENCES tournament_events(id) ON DELETE CASCADE,
  sport                 TEXT NOT NULL,
  division              TEXT,
  format                TEXT DEFAULT 'single_elimination',
  stage                 TEXT DEFAULT 'elimination',
  bracket_side          TEXT,
  group_name            TEXT,
  swiss_round           INTEGER,
  is_bracket_reset      BOOLEAN NOT NULL DEFAULT false,
  team_a                TEXT NOT NULL,
  team_b                TEXT NOT NULL,
  score_a               INTEGER NOT NULL DEFAULT 0 CHECK (score_a >= 0),
  score_b               INTEGER NOT NULL DEFAULT 0 CHECK (score_b >= 0),
  votes_a               INTEGER NOT NULL DEFAULT 0 CHECK (votes_a >= 0),
  votes_b               INTEGER NOT NULL DEFAULT 0 CHECK (votes_b >= 0),
  status                TEXT NOT NULL DEFAULT 'scheduled',
  winner                TEXT,
  venue                 TEXT,
  round                 TEXT,
  round_number          INTEGER,
  slot                  INTEGER,
  match_number          INTEGER,
  next_match_id         TEXT,
  next_slot             TEXT CHECK (next_slot IS NULL OR next_slot IN ('A', 'B')),
  loser_next_match_id   TEXT,
  loser_next_slot       TEXT CHECK (loser_next_slot IS NULL OR loser_next_slot IN ('A', 'B')),
  is_bye                BOOLEAN NOT NULL DEFAULT false,
  best_of               INTEGER NOT NULL DEFAULT 1 CHECK (best_of IN (1, 2, 3, 5)),
  series_wins_a         INTEGER NOT NULL DEFAULT 0,
  series_wins_b         INTEGER NOT NULL DEFAULT 0,
  advancing_teams_count INTEGER,
  seeding_mode          TEXT,
  scheduled_time        TEXT,
  referee               TEXT,
  scorekeeper           TEXT,
  coach_a               TEXT,
  coach_b               TEXT,
  manager               TEXT,
  submitted_by          TEXT,
  finalized_by          TEXT,
  period_scores         JSONB NOT NULL DEFAULT '[]'::jsonb,
  timeline              JSONB NOT NULL DEFAULT '[]'::jsonb,
  player_match_fouls    JSONB NOT NULL DEFAULT '{}'::jsonb,
  player_lineup_status  JSONB NOT NULL DEFAULT '{}'::jsonb,
  player_of_the_match   JSONB,
  correction_history    JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_matches_status
    CHECK (status IN ('scheduled', 'live', 'submitted', 'finished', 'cancelled'))
);

CREATE TABLE IF NOT EXISTS announcements (
  id         TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  priority   TEXT NOT NULL DEFAULT 'normal',
  sport      TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_announcements_priority
    CHECK (priority IN ('normal', 'urgent'))
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id         TEXT PRIMARY KEY,
  action     TEXT NOT NULL,
  user_id    TEXT,
  user_name  TEXT,
  user_role  TEXT,
  details    TEXT,
  entity_id  TEXT,
  entity     TEXT,
  timestamp  TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS match_score_audits (
  id           TEXT PRIMARY KEY,
  match_id     TEXT REFERENCES matches(id) ON DELETE CASCADE,
  actor_name   TEXT NOT NULL,
  actor_role   TEXT NOT NULL,
  action       TEXT NOT NULL,
  prev_score_a INTEGER,
  prev_score_b INTEGER,
  new_score_a  INTEGER,
  new_score_b  INTEGER,
  winner       TEXT,
  reason       TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS access_requests (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  email        TEXT NOT NULL,
  role         TEXT NOT NULL,
  sport        TEXT,
  department   TEXT,
  reason       TEXT,
  status       TEXT NOT NULL DEFAULT 'pending',
  reviewed_by  TEXT,
  reviewed_at  TIMESTAMPTZ,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_access_requests_status
    CHECK (status IN ('pending', 'approved', 'declined'))
);

CREATE TABLE IF NOT EXISTS staff_invitations (
  id                     TEXT PRIMARY KEY,
  recipient_name         TEXT NOT NULL,
  recipient_email        TEXT NOT NULL,
  role                   TEXT NOT NULL,
  role_title             TEXT,
  assigned_sport_or_dept TEXT,
  generated_password     TEXT,
  status                 TEXT NOT NULL DEFAULT 'sent',
  sent_by                TEXT,
  sent_by_email          TEXT,
  subject                TEXT,
  letter_body            JSONB NOT NULL DEFAULT '[]'::jsonb,
  sent_at                TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS email_send_logs (
  id             TEXT PRIMARY KEY,
  recipient      TEXT NOT NULL,
  subject        TEXT,
  status         TEXT NOT NULL,
  transaction_id TEXT,
  error_message  TEXT,
  timestamp      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS system_settings (
  id         TEXT PRIMARY KEY,
  data       JSONB NOT NULL,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ladder_entries (
  id         TEXT PRIMARY KEY,
  event_id   TEXT REFERENCES tournament_events(id) ON DELETE CASCADE,
  sport      TEXT NOT NULL,
  team_id    TEXT NOT NULL,
  team_name  TEXT NOT NULL,
  rank       INTEGER NOT NULL,
  wins       INTEGER NOT NULL DEFAULT 0,
  losses     INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ladder_challenges (
  id              TEXT PRIMARY KEY,
  event_id        TEXT REFERENCES tournament_events(id) ON DELETE CASCADE,
  sport           TEXT NOT NULL,
  challenger_team TEXT NOT NULL,
  defender_team   TEXT NOT NULL,
  challenger_rank INTEGER NOT NULL,
  defender_rank   INTEGER NOT NULL,
  winner_team     TEXT,
  status          TEXT NOT NULL DEFAULT 'pending',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at    TIMESTAMPTZ,
  CONSTRAINT chk_ladder_challenges_status
    CHECK (status IN ('pending', 'completed'))
);

CREATE TABLE IF NOT EXISTS bracket_predictions (
  id               TEXT PRIMARY KEY,
  event_id         TEXT REFERENCES tournament_events(id) ON DELETE CASCADE,
  sport            TEXT NOT NULL,
  match_id         TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  predictor_name   TEXT NOT NULL,
  predictor_email  TEXT,
  predicted_winner TEXT NOT NULL,
  device_id        TEXT NOT NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_bracket_predictions_match_device UNIQUE (match_id, device_id)
);

CREATE TABLE IF NOT EXISTS bracket_votes (
  id         TEXT PRIMARY KEY,
  match_id   TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  sport      TEXT NOT NULL,
  voted_team TEXT NOT NULL,
  voter_key  TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_bracket_votes_team CHECK (voted_team IN ('A', 'B')),
  CONSTRAINT uq_bracket_votes_match_voter UNIQUE (match_id, voter_key)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_matches_sport_event
  ON matches (sport, event_id);

CREATE INDEX IF NOT EXISTS idx_matches_scheduled_time
  ON matches (scheduled_time);

CREATE INDEX IF NOT EXISTS idx_players_sport_team
  ON players (sport, team_id);

CREATE INDEX IF NOT EXISTS idx_teams_sport_department
  ON teams (sport, department);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
  ON audit_logs (created_at DESC);

-- ============================================================================
-- SECTION 4: BRACKET FUNCTION
-- ============================================================================
CREATE OR REPLACE FUNCTION bracket_info(team_count int, format text)
RETURNS TABLE (
  size           int,
  byes           int,
  winners_rounds int,
  losers_rounds  int
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_size           int := 1;
  v_winners_rounds int := 0;
  v_tmp            int;
BEGIN
  IF team_count IS NULL OR team_count < 2 THEN
    RAISE EXCEPTION 'team_count must be at least 2 (got %)', team_count;
  END IF;

  WHILE v_size < team_count LOOP
    v_size := v_size * 2;
  END LOOP;

  v_tmp := v_size;
  WHILE v_tmp > 1 LOOP
    v_tmp := v_tmp / 2;
    v_winners_rounds := v_winners_rounds + 1;
  END LOOP;

  size := v_size;
  byes := v_size - team_count;
  winners_rounds := v_winners_rounds;
  IF format = 'double_elimination' THEN
    losers_rounds := GREATEST(0, 2 * v_winners_rounds - 2);
  ELSE
    losers_rounds := 0;
  END IF;

  RETURN NEXT;
END;
$$;

-- ============================================================================
-- SECTION 5: FOOTER
-- ============================================================================
COMMIT;
