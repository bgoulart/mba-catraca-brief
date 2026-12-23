-- Evento cancelado do organizador A da seed, para exercitar a recusa de compra pela
-- API de parceiros (R02). Pode rodar de novo. Com o produto no ar:
--   docker compose exec -T db psql -U catraca -d catraca -v ON_ERROR_STOP=1 \
--     < tests/fixtures/partner-cancelled-event.sql
INSERT INTO events (id, owner_id, name, starts_at, venue, capacity, price_cents, state)
SELECT 'evt_fixture_cancelado', id, 'Evento cancelado', now() + interval '30 days',
       'Porão', 5, 10000, 'cancelled'
  FROM users
 WHERE email = 'organizador-a@catraca.test'
ON CONFLICT (id) DO UPDATE
  SET starts_at = EXCLUDED.starts_at, state = EXCLUDED.state;
