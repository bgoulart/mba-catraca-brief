/** Fuso fixo do produto: toda data digitada ou exibida é lida nele. */
export const TIME_ZONE = "America/Sao_Paulo";

const partsFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

const displayFormat = new Intl.DateTimeFormat("pt-BR", {
  timeZone: TIME_ZONE,
  dateStyle: "short",
  timeStyle: "short",
});

/** O relógio de parede do fuso, no formato de `<input type="datetime-local">`. */
export function toLocalInput(date: Date): string {
  const parts = Object.fromEntries(
    partsFormat.formatToParts(date).map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/** Lê `AAAA-MM-DDTHH:mm` no fuso do produto; `null` se o texto não é uma data que existe. */
export function parseLocalDateTime(text: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::\d{2})?$/.exec(text.trim());
  if (!match) return null;
  const [year = 0, month = 0, day = 0, hour = 0, minute = 0] = match.slice(1).map(Number);
  if (year < 1000) return null;
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  const offset = (instant: number) => Date.parse(`${toLocalInput(new Date(instant))}Z`) - instant;
  // Duas passagens: a segunda acerta o deslocamento perto de uma mudança de horário de verão.
  const date = new Date(wall - offset(wall - offset(wall)));
  // Recusa o que o calendário "corrige" sozinho, como 30 de fevereiro.
  return toLocalInput(date) === match[0].slice(0, 16) ? date : null;
}

export function formatDateTime(date: Date): string {
  return displayFormat.format(date);
}
