CREATE TABLE IF NOT EXISTS timer_sessions (
  id UUID PRIMARY KEY,
  label TEXT NOT NULL CHECK (char_length(label) BETWEEN 1 AND 120),
  category TEXT NOT NULL CHECK (char_length(category) BETWEEN 1 AND 60),
  status TEXT NOT NULL CHECK (status IN ('running', 'paused', 'completed')),
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ,
  accumulated_ms BIGINT NOT NULL DEFAULT 0 CHECK (accumulated_ms >= 0),
  target_ms BIGINT CHECK (target_ms IS NULL OR target_ms > 0),
  last_resumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS timer_sessions_started_at_idx
  ON timer_sessions (started_at DESC);

-- One active timer at a time, enforced by Postgres itself.
CREATE UNIQUE INDEX IF NOT EXISTS timer_sessions_one_active_idx
  ON timer_sessions ((1))
  WHERE status IN ('running', 'paused');

CREATE TABLE IF NOT EXISTS timer_presets (
  id UUID PRIMARY KEY,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  category TEXT NOT NULL CHECK (char_length(category) BETWEEN 1 AND 60),
  color TEXT NOT NULL CHECK (color ~ '^#[0-9a-fA-F]{6}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE timer_sessions
  ADD COLUMN IF NOT EXISTS preset_id UUID REFERENCES timer_presets(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS color TEXT,
  ADD COLUMN IF NOT EXISTS target_ms BIGINT;
