-- Eventos do organizador A da seed para exercitar o check-in (F05): E1 e E2
-- publicados, cada um com ingressos confirmado, pendente e recusado (E1 tem mais
-- um confirmado, para o check-in simultâneo), e um evento cancelado com um
-- ingresso. Todos foram comprados pelo participante da seed. Pode rodar de novo:
-- volta ao estado inicial, sem check-in. Com o produto no ar:
--   docker compose exec -T db psql -U catraca -d catraca -v ON_ERROR_STOP=1 \
--     < tests/fixtures/checkin-events.sql
INSERT INTO events (id, owner_id, name, starts_at, venue, capacity, price_cents, state)
SELECT event.id, users.id, event.name, now() + interval '30 days', 'Porão', 10, 10000, event.state
  FROM users,
       (VALUES ('evt_fixture_checkin_e1', 'Check-in E1', 'published'),
               ('evt_fixture_checkin_e2', 'Check-in E2', 'published'),
               ('evt_fixture_checkin_cancelado', 'Check-in cancelado', 'cancelled'))
         AS event (id, name, state)
 WHERE users.email = 'organizador-a@catraca.test'
ON CONFLICT (id) DO UPDATE SET starts_at = EXCLUDED.starts_at, state = EXCLUDED.state;

INSERT INTO tickets
  (id, event_id, status, code, channel, buyer_user_id, buyer_email, price_cents)
SELECT ticket.id, ticket.event_id, ticket.status, ticket.code, 'storefront', users.id, users.email,
       10000
  FROM users,
       (VALUES ('tkt_fixture_e1_confirmado', 'evt_fixture_checkin_e1', 'confirmed', 'CKACNF22'),
               ('tkt_fixture_e1_simultaneo', 'evt_fixture_checkin_e1', 'confirmed', 'CKASMT22'),
               ('tkt_fixture_e1_pendente', 'evt_fixture_checkin_e1', 'pending', 'CKAPEN22'),
               ('tkt_fixture_e1_recusado', 'evt_fixture_checkin_e1', 'declined', 'CKADEC22'),
               ('tkt_fixture_e2_confirmado', 'evt_fixture_checkin_e2', 'confirmed', 'CKBCNF22'),
               ('tkt_fixture_e2_pendente', 'evt_fixture_checkin_e2', 'pending', 'CKBPEN22'),
               ('tkt_fixture_e2_recusado', 'evt_fixture_checkin_e2', 'declined', 'CKBDEC22'),
               ('tkt_fixture_cancelado', 'evt_fixture_checkin_cancelado', 'confirmed', 'CKCCNF22'))
         AS ticket (id, event_id, status, code)
 WHERE users.email = 'participante@catraca.test'
ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, checked_in_at = NULL;
