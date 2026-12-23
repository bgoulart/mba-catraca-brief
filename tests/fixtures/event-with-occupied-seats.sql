-- Evento do organizador A da seed com lotação 3 e 2 vagas ocupadas (um ingresso
-- pendente e um confirmado), para exercitar a R03. Pode rodar de novo: volta ao
-- estado inicial. Com o produto no ar:
--   docker compose exec -T db psql -U catraca -d catraca -v ON_ERROR_STOP=1 \
--     < tests/fixtures/event-with-occupied-seats.sql
INSERT INTO events (id, owner_id, name, starts_at, venue, capacity, price_cents, state)
SELECT 'evt_fixture_ocupado', id, 'Evento com vagas ocupadas', now() + interval '30 days',
       'Porão', 3, 10000, 'published'
  FROM users
 WHERE email = 'organizador-a@catraca.test'
ON CONFLICT (id) DO UPDATE
  SET starts_at = EXCLUDED.starts_at, capacity = EXCLUDED.capacity, state = EXCLUDED.state;

INSERT INTO tickets (id, event_id, status, code, channel, buyer_email, price_cents)
VALUES ('tkt_fixture_pendente', 'evt_fixture_ocupado', 'pending',
        'FXPEND22', 'partner', 'pendente@catraca.test', 10000),
       ('tkt_fixture_confirmado', 'evt_fixture_ocupado', 'confirmed',
        'FXCNFM22', 'partner', 'confirmado@catraca.test', 10000)
ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status;
