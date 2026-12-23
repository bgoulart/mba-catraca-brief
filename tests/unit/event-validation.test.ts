import { describe, expect, it } from "vitest";
import { validateEvent, type EventInput } from "../../src/domain/events.js";
import { formatPrice, formatPriceInput, parsePriceCents } from "../../src/domain/money.js";
import { parseLocalDateTime, toLocalInput } from "../../src/domain/time.js";

const now = new Date("2026-06-10T12:00:00Z");
const valid: EventInput = {
  name: "Jazz no Porão",
  startsAt: "2026-07-10T21:00",
  venue: "Porão",
  capacity: "2",
  price: "100,00",
};

function errorsOf(input: Partial<EventInput>) {
  const result = validateEvent({ ...valid, ...input }, now);
  return result.ok ? {} : result.errors;
}

describe("validação do evento (R01)", () => {
  it("aceita um evento futuro, lido no fuso de São Paulo", () => {
    expect(validateEvent(valid, now)).toEqual({
      ok: true,
      data: {
        name: "Jazz no Porão",
        startsAt: new Date("2026-07-11T00:00:00Z"),
        venue: "Porão",
        capacity: 2,
        priceCents: 10000,
      },
    });
  });

  it("rejeita data passada", () => {
    // 08:59 em São Paulo é um minuto antes de `now`; 09:00 é o próprio instante.
    for (const startsAt of ["2026-06-09T21:00", "2026-06-10T08:59", "2026-06-10T09:00"]) {
      expect(errorsOf({ startsAt }).startsAt, startsAt).toBe(
        "A data de início precisa estar no futuro",
      );
    }
    expect(errorsOf({ startsAt: "2026-06-10T09:01" })).toEqual({});
  });

  it("rejeita data ausente ou que não existe", () => {
    for (const startsAt of ["", "amanhã", "2027-02-30T10:00", "2027-01-01T24:00"]) {
      expect(errorsOf({ startsAt }).startsAt, startsAt).toBeDefined();
    }
  });

  it("rejeita lotação 0, fracionada ou acima do limite", () => {
    for (const capacity of ["0", "-1", "1.5", "", "100001"]) {
      expect(errorsOf({ capacity }).capacity, capacity).toBeDefined();
    }
    expect(errorsOf({ capacity: "100000" })).toEqual({});
  });

  it("rejeita preço 0 ou menor", () => {
    for (const price of ["0", "0,00", "-5", "", "1,234", "grátis", "99999999999"]) {
      expect(errorsOf({ price }).price, price).toBeDefined();
    }
  });

  it("exige nome e local dentro do tamanho", () => {
    expect(errorsOf({ name: "  ", venue: "" })).toMatchObject({
      name: "Informe o nome",
      venue: "Informe o local",
    });
    expect(errorsOf({ name: "a".repeat(121) }).name).toBeDefined();
    expect(errorsOf({ venue: "a".repeat(201) }).venue).toBeDefined();
    expect(errorsOf({ name: "a".repeat(120), venue: "a".repeat(200) })).toEqual({});
  });
});

describe("preço e data", () => {
  it("lê os formatos de preço", () => {
    for (const text of ["100", "100,00", "100.00", "100,0", " 100 "]) {
      expect(parsePriceCents(text), text).toBe(10000);
    }
    expect(parsePriceCents("0,05")).toBe(5);
    expect(formatPriceInput(10005)).toBe("100,05");
    expect(formatPrice(35000).replace(/\s/g, " ")).toBe("R$ 350,00");
  });

  it("devolve ao formulário a mesma hora que leu", () => {
    const date = parseLocalDateTime("2027-01-15T20:30");
    expect(date).toEqual(new Date("2027-01-15T23:30:00Z"));
    expect(toLocalInput(date!)).toBe("2027-01-15T20:30");
  });
});
