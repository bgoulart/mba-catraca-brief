CREATE TABLE events (
  id text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES users (id),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  starts_at timestamptz NOT NULL,
  venue text NOT NULL CHECK (char_length(venue) BETWEEN 1 AND 200),
  capacity integer NOT NULL CHECK (capacity BETWEEN 1 AND 100000),
  price_cents integer NOT NULL CHECK (price_cents > 0),
  state text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'published', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX events_owner_id_idx ON events (owner_id);
CREATE INDEX events_state_idx ON events (state);

-- Versão mínima, o bastante para contar vagas ocupadas (R05). A F03 estende.
CREATE TABLE tickets (
  id text PRIMARY KEY,
  event_id text NOT NULL REFERENCES events (id),
  status text NOT NULL CHECK (status IN ('pending', 'confirmed', 'declined', 'cancelled', 'refunded')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX tickets_event_id_status_idx ON tickets (event_id, status);
