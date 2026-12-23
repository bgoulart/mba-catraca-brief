import { describe, expect, it } from "vitest";
import { gatewayDelayScale } from "../../src/config.js";
import { simulateCharge } from "../../src/domain/gateway.js";

describe("gateway simulado", () => {
  it.each([
    ["4000000000000001", true, 2000, 4000],
    ["4000000000000002", false, 2000, 4000],
    ["4000000000000003", true, 31000, 38000],
    ["4000000000000004", false, 31000, 38000],
    ["4000000000009999", false, 2000, 4000],
    ["4000000000000000", false, 2000, 4000],
  ])("cartão %s: aprovado=%s, entre %i e %i ms", (card, approve, min, max) => {
    expect(simulateCharge(card, () => 0)).toEqual({ approve, delayMs: min });
    expect(simulateCharge(card, () => 1)).toEqual({ approve, delayMs: max });
  });

  it("a escala de atraso é 1 por padrão e recusa valor inválido", () => {
    expect(gatewayDelayScale({})).toBe(1);
    expect(gatewayDelayScale({ GATEWAY_DELAY_SCALE: "" })).toBe(1);
    expect(gatewayDelayScale({ GATEWAY_DELAY_SCALE: "0.1" })).toBe(0.1);
    expect(() => gatewayDelayScale({ GATEWAY_DELAY_SCALE: "-1" })).toThrow();
    expect(() => gatewayDelayScale({ GATEWAY_DELAY_SCALE: "rápido" })).toThrow();
  });
});
