-- Weekly Quiz analytics: landing page views and shares (starts and finishes already live in dq_attempts).
--
-- SAFE TO RUN: creates one new table only, nothing existing is changed.
-- visitor is a random id kept in the visitor's own browser. No names, no IP addresses.
-- Like the other dq_ tables it has no policy, so only the website's server (service role) can read or write it.

CREATE TABLE IF NOT EXISTS dq_events (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind       TEXT NOT NULL CHECK (kind IN ('landing_view', 'app_view', 'share_image', 'share_text')),
  visitor    TEXT,                                           -- random browser id, to count unique visitors
  player_id  UUID REFERENCES dq_players(id) ON DELETE SET NULL,
  week_start DATE,                                           -- which week's result was shared
  channel    TEXT,                                           -- shared (phone share sheet) | downloaded | copied
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS dq_events_kind_time_idx ON dq_events (kind, created_at);

ALTER TABLE dq_events ENABLE ROW LEVEL SECURITY;
