-- Weekly Quiz: usernames that only differ by dots, dashes or underscores count as the same name.
-- "BarrelQueen", "barrel.queen" and "Barrel_Queen" can no longer all exist, so nobody can pose as another rider on the leaderboard.
--
-- SAFE TO RUN: adds one computed column and one unique index. No existing data is changed.
-- If two existing players already differ only by punctuation, the index step fails and nothing is lost: rename one of them first.

ALTER TABLE dq_players
  ADD COLUMN IF NOT EXISTS username_key TEXT GENERATED ALWAYS AS (regexp_replace(lower(username), '[._-]', '', 'g')) STORED;

CREATE UNIQUE INDEX IF NOT EXISTS dq_players_username_key_idx ON dq_players (username_key);
