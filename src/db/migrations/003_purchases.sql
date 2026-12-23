-- Antes desta migração não há venda: toda linha em `tickets` é dado de exemplo,
-- sem código, comprador nem preço.
DELETE FROM tickets;

ALTER TABLE tickets
  ADD COLUMN code text NOT NULL CONSTRAINT tickets_code_key UNIQUE CHECK (char_length(code) = 8),
  ADD COLUMN channel text NOT NULL CHECK (channel IN ('storefront', 'partner')),
  ADD COLUMN buyer_user_id text REFERENCES users (id),
  ADD COLUMN buyer_email text NOT NULL,
  ADD COLUMN price_cents integer NOT NULL CHECK (price_cents > 0),
  ADD COLUMN checked_in_at timestamptz;

CREATE INDEX tickets_buyer_user_id_idx ON tickets (buyer_user_id);

-- A resposta que o gateway vai dar e quando; o número do cartão não é guardado.
CREATE TABLE gateway_charges (
  ticket_id text PRIMARY KEY REFERENCES tickets (id) ON DELETE CASCADE,
  approve boolean NOT NULL,
  due_at timestamptz NOT NULL,
  processed_at timestamptz
);

CREATE INDEX gateway_charges_due_at_idx ON gateway_charges (due_at) WHERE processed_at IS NULL;
