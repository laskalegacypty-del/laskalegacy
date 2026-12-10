-- Weekly Quiz ("Daily Quiz" tab, /dailyquiz): players, questions, weekly quizzes, attempts, monthly challenge.
--
-- SAFE TO RUN: creates new tables only, nothing existing is changed.
-- Run in the Supabase SQL Editor. Questions are loaded afterwards from Admin > Daily Quiz > Questions > Import.
--
-- None of these tables has any policy, so the browser (anon key) can NOT read or write them.
-- Only the website's server (service role key) can. That is what keeps the correct answers
-- and the players' passwords private. Do not add public policies here.

-- ─── Players ───
CREATE TABLE IF NOT EXISTS dq_players (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username              TEXT NOT NULL,
  username_lower        TEXT GENERATED ALWAYS AS (lower(username)) STORED,
  password_hash         TEXT NOT NULL,
  email                 TEXT,                         -- optional, only ever shown to you
  phone                 TEXT,                         -- optional WhatsApp number, only so you can contact a prize winner
  token_version         INT NOT NULL DEFAULT 1,       -- bump to sign a player out everywhere
  blocked               BOOLEAN NOT NULL DEFAULT false,
  fair_play_accepted_at TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login_at         TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS dq_players_username_idx ON dq_players (username_lower);

-- ─── Question bank (separate from the public /quiz deck so answers stay private) ───
CREATE TABLE IF NOT EXISTS dq_questions (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  level          INT  NOT NULL CHECK (level BETWEEN 1 AND 5),   -- 1 easiest, 5 hardest
  topic          TEXT NOT NULL DEFAULT '',
  reference      TEXT NOT NULL DEFAULT '',                      -- e.g. 'Rulebook 8.4.1', shown with last week's answers
  question       TEXT NOT NULL,
  answer         TEXT NOT NULL,                                 -- the correct option
  wrong_answers  TEXT[] NOT NULL DEFAULT '{}',                  -- two or three wrong options when ready (3 or 4 options in total)
  options_status TEXT NOT NULL DEFAULT 'missing'
                 CHECK (options_status IN ('missing', 'draft', 'approved')),
  sort_order     INT  NOT NULL DEFAULT 0,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS dq_questions_unique_idx ON dq_questions (level, lower(question));
CREATE INDEX IF NOT EXISTS dq_questions_level_idx ON dq_questions (level, sort_order);

-- ─── One quiz per week. week_start is the Monday. question_ids = 10 questions, easiest first. ───
CREATE TABLE IF NOT EXISTS dq_quizzes (
  week_start   DATE PRIMARY KEY,
  question_ids UUID[] NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── A player's one attempt at a week's quiz ───
CREATE TABLE IF NOT EXISTS dq_attempts (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id    UUID NOT NULL REFERENCES dq_players(id) ON DELETE CASCADE,
  week_start   DATE NOT NULL REFERENCES dq_quizzes(week_start) ON DELETE CASCADE,
  started_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  q_index      INT  NOT NULL DEFAULT 0,                 -- current question, 10 = finished
  q_started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  answers      JSONB NOT NULL DEFAULT '[]'::jsonb,      -- [{ "c": "chosen text or null", "ms": 4200 }, ...]
  score        INT,
  total_ms     INT,
  finished_at  TIMESTAMPTZ,
  UNIQUE (player_id, week_start)                        -- one go per week, no retakes
);
CREATE INDEX IF NOT EXISTS dq_attempts_board_idx ON dq_attempts (week_start, score DESC, total_ms);

-- ─── Monthly challenge: score at least min_score in at least min_quizzes of the month's quizzes ───
CREATE TABLE IF NOT EXISTS dq_challenges (
  month            TEXT PRIMARY KEY,                    -- 'YYYY-MM'
  title            TEXT NOT NULL,
  prize            TEXT NOT NULL,
  min_score        INT  NOT NULL DEFAULT 7 CHECK (min_score BETWEEN 1 AND 10),
  min_quizzes      INT  NOT NULL DEFAULT 3 CHECK (min_quizzes BETWEEN 1 AND 6),
  winner_player_id UUID REFERENCES dq_players(id) ON DELETE SET NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── Monday release bookkeeping: remembers we already pinged your phone / that you shared the promo ───
CREATE TABLE IF NOT EXISTS dq_release_log (
  week_start  DATE PRIMARY KEY,
  notified_at TIMESTAMPTZ,
  shared_at   TIMESTAMPTZ
);

ALTER TABLE dq_players      ENABLE ROW LEVEL SECURITY;
ALTER TABLE dq_questions    ENABLE ROW LEVEL SECURITY;
ALTER TABLE dq_quizzes      ENABLE ROW LEVEL SECURITY;
ALTER TABLE dq_attempts     ENABLE ROW LEVEL SECURITY;
ALTER TABLE dq_challenges   ENABLE ROW LEVEL SECURITY;
ALTER TABLE dq_release_log  ENABLE ROW LEVEL SECURITY;
-- Intentionally no policies: only the service role (the website's server) can touch these tables.
