CREATE TABLE IF NOT EXISTS wards (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  local_body    TEXT NOT NULL,
  district      TEXT NOT NULL,
  lat           DOUBLE PRECISION NOT NULL,
  lng           DOUBLE PRECISION NOT NULL,
  flood_mode    BOOLEAN NOT NULL DEFAULT FALSE,
  flood_since   TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  ward_id       INTEGER NOT NULL REFERENCES wards(id),
  name          TEXT NOT NULL,
  phone         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('resident', 'elder', 'family', 'coordinator')),
  language      TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'ml', 'hi', 'bn')),
  house_name    TEXT,
  lat           DOUBLE PRECISION,
  lng           DOUBLE PRECISION,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash    TEXT PRIMARY KEY,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at    TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS elder_profiles (
  user_id        INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  birth_year     INTEGER NOT NULL,
  lives_alone    BOOLEAN NOT NULL DEFAULT TRUE,
  mobility       TEXT NOT NULL DEFAULT 'independent' CHECK (mobility IN ('independent', 'assisted', 'bedridden')),
  medical_device BOOLEAN NOT NULL DEFAULT FALSE,
  low_lying      BOOLEAN NOT NULL DEFAULT FALSE,
  upper_floor    BOOLEAN NOT NULL DEFAULT FALSE,
  checkin_by     TEXT NOT NULL DEFAULT '09:00',
  neighbour_id   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  family_code    TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS volunteer_profiles (
  user_id       INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  available     BOOLEAN NOT NULL DEFAULT TRUE,
  verified      BOOLEAN NOT NULL DEFAULT FALSE,
  skills        TEXT[] NOT NULL DEFAULT '{}',
  -- Requests accepted, plus offers that were left unanswered. Saying no does not count.
  commitments   INTEGER NOT NULL DEFAULT 0,
  completed     INTEGER NOT NULL DEFAULT 0,
  rating_sum    INTEGER NOT NULL DEFAULT 0,
  rating_count  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS family_links (
  family_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  elder_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  relation      TEXT NOT NULL,
  PRIMARY KEY (family_id, elder_id)
);

CREATE TABLE IF NOT EXISTS checkins (
  elder_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day           TEXT NOT NULL,
  checked_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (elder_id, day)
);

-- One alert per elder per day. Level: 1 family, 2 neighbour, 3 volunteers.
CREATE TABLE IF NOT EXISTS alerts (
  id            SERIAL PRIMARY KEY,
  elder_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day           TEXT NOT NULL,
  level         INTEGER NOT NULL DEFAULT 1,
  status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'responding', 'closed')),
  responder_id  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  outcome       TEXT CHECK (outcome IN ('checked_in', 'safe', 'needs_care')),
  opened_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at     TIMESTAMPTZ,
  UNIQUE (elder_id, day)
);

-- Everyone who has been told about an alert. Only they and the coordinator can open it.
CREATE TABLE IF NOT EXISTS alert_people (
  alert_id      INTEGER NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason        TEXT NOT NULL CHECK (reason IN ('family', 'neighbour', 'volunteer', 'coordinator')),
  PRIMARY KEY (alert_id, user_id)
);

CREATE TABLE IF NOT EXISTS alert_events (
  id            SERIAL PRIMARY KEY,
  alert_id      INTEGER NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
  kind          TEXT NOT NULL,
  actor_id      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS requests (
  id            SERIAL PRIMARY KEY,
  ward_id       INTEGER NOT NULL REFERENCES wards(id),
  requester_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  -- Differs from requester_id when a family member asks on behalf of an elder.
  created_by    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind          TEXT NOT NULL CHECK (kind IN ('medicine', 'ride', 'blood', 'forms', 'food', 'repair', 'other')),
  details       TEXT NOT NULL,
  urgent        BOOLEAN NOT NULL DEFAULT FALSE,
  lat           DOUBLE PRECISION NOT NULL,
  lng           DOUBLE PRECISION NOT NULL,
  status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'accepted', 'on_the_way', 'done', 'cancelled')),
  volunteer_id  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  rating        INTEGER CHECK (rating BETWEEN 1 AND 5),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  accepted_at   TIMESTAMPTZ,
  done_at       TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS request_offers (
  request_id    INTEGER NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
  volunteer_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  score         DOUBLE PRECISION NOT NULL,
  parts         JSONB NOT NULL,
  response      TEXT NOT NULL DEFAULT 'pending' CHECK (response IN ('pending', 'accepted', 'declined', 'expired', 'closed')),
  offered_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (request_id, volunteer_id)
);

CREATE TABLE IF NOT EXISTS notifications (
  id            SERIAL PRIMARY KEY,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind          TEXT NOT NULL,
  params        JSONB NOT NULL DEFAULT '{}',
  link          TEXT,
  read_at       TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS evacuations (
  elder_id      INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  status        TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'moving', 'safe')),
  updated_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_users_ward ON users (ward_id);
CREATE INDEX IF NOT EXISTS idx_requests_ward ON requests (ward_id, status);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_status ON alerts (status);
