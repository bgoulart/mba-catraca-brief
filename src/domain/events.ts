import type pg from "pg";
import type { Queryable } from "../db/pool.js";
import { newId } from "./ids.js";
import { parsePriceCents } from "./money.js";
import { getSeatCounts } from "./seats.js";
import { parseLocalDateTime } from "./time.js";

export type EventState = "draft" | "published" | "cancelled";

export interface Event {
  id: string;
  ownerId: string;
  name: string;
  startsAt: Date;
  venue: string;
  capacity: number;
  priceCents: number;
  state: EventState;
}

/** Os campos do formulário, como foram digitados. */
export interface EventInput {
  name: string;
  startsAt: string;
  venue: string;
  capacity: string;
  price: string;
}

export type EventErrors = Partial<Record<keyof EventInput, string>>;

type EventData = Pick<Event, "name" | "startsAt" | "venue" | "capacity" | "priceCents">;

export type EventValidation = { ok: true; data: EventData } | { ok: false; errors: EventErrors };

const MAX_CAPACITY = 100_000;

function textError(value: string, max: number, missing: string, tooLong: string): string | null {
  const length = [...value].length;
  if (length === 0) return missing;
  return length > max ? tooLong : null;
}

/** R01. A data de início precisa ser posterior a `now`. */
export function validateEvent(input: EventInput, now = new Date()): EventValidation {
  const errors: EventErrors = {};

  const name = input.name.trim();
  const nameError = textError(
    name,
    120,
    "Informe o nome",
    "O nome deve ter no máximo 120 caracteres",
  );
  if (nameError) errors.name = nameError;

  const venue = input.venue.trim();
  const venueError = textError(
    venue,
    200,
    "Informe o local",
    "O local deve ter no máximo 200 caracteres",
  );
  if (venueError) errors.venue = venueError;

  const startsAt = parseLocalDateTime(input.startsAt);
  if (!startsAt) errors.startsAt = "Informe a data e a hora de início";
  else if (startsAt <= now) errors.startsAt = "A data de início precisa estar no futuro";

  const capacityText = input.capacity.trim();
  const capacity = /^\d+$/.test(capacityText) ? Number(capacityText) : 0;
  if (capacity < 1 || capacity > MAX_CAPACITY) {
    errors.capacity = "A lotação deve ser um número inteiro de 1 a 100.000";
  }

  const priceCents = parsePriceCents(input.price);
  if (!priceCents) errors.price = "Informe um preço maior que zero, como 100,00";

  if (Object.keys(errors).length > 0 || !startsAt || !priceCents) return { ok: false, errors };
  return { ok: true, data: { name, startsAt, venue, capacity, priceCents } };
}

const COLUMNS = `id, owner_id AS "ownerId", name, starts_at AS "startsAt", venue, capacity,
  price_cents AS "priceCents", state`;

export type CreateEventResult = { ok: true; event: Event } | { ok: false; errors: EventErrors };

/** Todo evento nasce rascunho (R02). */
export async function createEvent(
  db: Queryable,
  ownerId: string,
  input: EventInput,
): Promise<CreateEventResult> {
  const validation = validateEvent(input);
  if (!validation.ok) return validation;

  const { name, startsAt, venue, capacity, priceCents } = validation.data;
  const result = await db.query<Event>(
    `INSERT INTO events (id, owner_id, name, starts_at, venue, capacity, price_cents)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING ${COLUMNS}`,
    [newId("evt"), ownerId, name, startsAt, venue, capacity, priceCents],
  );
  return { ok: true, event: result.rows[0]! };
}

export type UpdateEventResult =
  | { ok: true; event: Event }
  | { ok: false; reason: "not_found" }
  | { ok: false; reason: "cancelled"; event: Event }
  | { ok: false; reason: "invalid"; event: Event; errors: EventErrors };

/**
 * Edita um evento do próprio organizador. Precisa rodar numa transação: a linha
 * do evento fica travada até o commit, então uma compra simultânea não passa
 * entre a contagem das vagas ocupadas e a gravação da nova lotação (R03, R07).
 */
export async function updateEvent(
  client: pg.PoolClient,
  eventId: string,
  ownerId: string,
  input: EventInput,
): Promise<UpdateEventResult> {
  const locked = await client.query<Event>(
    `SELECT ${COLUMNS} FROM events WHERE id = $1 AND owner_id = $2 FOR UPDATE`,
    [eventId, ownerId],
  );
  const event = locked.rows[0];
  if (!event) return { ok: false, reason: "not_found" };
  if (event.state === "cancelled") return { ok: false, reason: "cancelled", event };

  const validation = validateEvent(input);
  const errors: EventErrors = validation.ok ? {} : validation.errors;

  if (!errors.capacity) {
    const { occupied } = await getSeatCounts(client, eventId);
    if (Number(input.capacity.trim()) < occupied) {
      errors.capacity = "A lotação não pode ser menor que as vagas ocupadas";
    }
  }
  if (!validation.ok || errors.capacity) return { ok: false, reason: "invalid", event, errors };

  const { name, startsAt, venue, capacity, priceCents } = validation.data;
  const result = await client.query<Event>(
    `UPDATE events
        SET name = $2, starts_at = $3, venue = $4, capacity = $5, price_cents = $6
      WHERE id = $1
      RETURNING ${COLUMNS}`,
    [eventId, name, startsAt, venue, capacity, priceCents],
  );
  return { ok: true, event: result.rows[0]! };
}

export type PublishEventResult =
  | { ok: true; event: Event }
  | { ok: false; reason: "not_found" }
  | { ok: false; reason: "not_draft"; event: Event };

export async function publishEvent(
  db: Queryable,
  eventId: string,
  ownerId: string,
): Promise<PublishEventResult> {
  const result = await db.query<Event>(
    `UPDATE events SET state = 'published'
      WHERE id = $1 AND owner_id = $2 AND state = 'draft'
      RETURNING ${COLUMNS}`,
    [eventId, ownerId],
  );
  const published = result.rows[0];
  if (published) return { ok: true, event: published };

  const event = await getOwnedEvent(db, eventId, ownerId);
  return event ? { ok: false, reason: "not_draft", event } : { ok: false, reason: "not_found" };
}

/** O evento, só se for do organizador; de outro dono é como se não existisse (R13). */
export async function getOwnedEvent(
  db: Queryable,
  eventId: string,
  ownerId: string,
): Promise<Event | null> {
  const result = await db.query<Event>(
    `SELECT ${COLUMNS} FROM events WHERE id = $1 AND owner_id = $2`,
    [eventId, ownerId],
  );
  return result.rows[0] ?? null;
}

export async function listEventsByOwner(db: Queryable, ownerId: string): Promise<Event[]> {
  const result = await db.query<Event>(
    `SELECT ${COLUMNS} FROM events WHERE owner_id = $1 ORDER BY starts_at, id`,
    [ownerId],
  );
  return result.rows;
}

/** Só publicado, e portanto não cancelado, está à venda (R02). */
export async function listEventsOnSale(db: Queryable): Promise<Event[]> {
  const result = await db.query<Event>(
    `SELECT ${COLUMNS} FROM events WHERE state = 'published' ORDER BY starts_at, id`,
  );
  return result.rows;
}

export async function getEventOnSale(db: Queryable, eventId: string): Promise<Event | null> {
  const result = await db.query<Event>(
    `SELECT ${COLUMNS} FROM events WHERE id = $1 AND state = 'published'`,
    [eventId],
  );
  return result.rows[0] ?? null;
}
