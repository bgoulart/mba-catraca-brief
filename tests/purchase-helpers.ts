import type pg from "pg";
import { insertUser } from "../src/domain/users.js";
import { createEvent, publishEvent, type Event, type EventInput } from "../src/domain/events.js";
import { toLocalInput } from "../src/domain/time.js";

export const APPROVED_CARD = "4000000000000001";
export const DECLINED_CARD = "4000000000000002";

export async function createOrganizer(pool: pg.Pool): Promise<string> {
  const user = await insertUser(pool, {
    role: "organizer",
    name: "Organizador",
    email: "org@example.com",
    password: "senha-de-teste",
  });
  return user!.id;
}

export function eventInput(overrides: Partial<EventInput> = {}): EventInput {
  return {
    name: "Jazz no Porão",
    startsAt: toLocalInput(new Date(Date.now() + 30 * 86_400_000)),
    venue: "Porão",
    capacity: "5",
    price: "100,00",
    ...overrides,
  };
}

export async function draftEvent(
  pool: pg.Pool,
  ownerId: string,
  overrides: Partial<EventInput> = {},
): Promise<Event> {
  const result = await createEvent(pool, ownerId, eventInput(overrides));
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.event;
}

export async function publishedEvent(
  pool: pg.Pool,
  ownerId: string,
  overrides: Partial<EventInput> = {},
): Promise<Event> {
  const event = await draftEvent(pool, ownerId, overrides);
  await publishEvent(pool, event.id, ownerId);
  return event;
}
