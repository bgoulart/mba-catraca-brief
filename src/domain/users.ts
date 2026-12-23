import type { Queryable } from "../db/pool.js";
import { newId } from "./ids.js";
import { hashPassword, verifyPassword } from "./passwords.js";

export type Role = "organizer" | "participant";

export interface User {
  id: string;
  role: Role;
  name: string;
  email: string;
}

export interface Registration {
  name: string;
  email: string;
  password: string;
}

export type RegistrationErrors = Partial<Record<keyof Registration, string>>;

export type RegistrationResult =
  | { ok: true; user: User }
  | { ok: false; errors: RegistrationErrors };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  const normalized = normalizeEmail(email);
  // O PostgreSQL não aceita o caractere nulo em texto.
  return normalized.length <= 254 && !normalized.includes("\0") && EMAIL_PATTERN.test(normalized);
}

export function validateRegistration(input: Registration): RegistrationErrors {
  const errors: RegistrationErrors = {};
  const nameLength = [...input.name.trim()].length;
  if (nameLength === 0) errors.name = "Informe o nome";
  else if (nameLength > 100) errors.name = "O nome deve ter no máximo 100 caracteres";

  const email = normalizeEmail(input.email);
  if (!email) errors.email = "Informe o e-mail";
  else if (!isValidEmail(email)) errors.email = "E-mail inválido";

  if (!input.password) errors.password = "Informe a senha";
  else if (input.password.length < 8 || input.password.length > 72) {
    errors.password = "A senha deve ter de 8 a 72 caracteres";
  }
  return errors;
}

/** Insere a conta; devolve `null` se o e-mail já existe. Não valida a entrada. */
export async function insertUser(
  db: Queryable,
  input: Registration & { role: Role },
): Promise<User | null> {
  const result = await db.query<User>(
    `INSERT INTO users (id, role, name, email, password_hash)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (email) DO NOTHING
     RETURNING id, role, name, email`,
    [
      newId("usr"),
      input.role,
      input.name.trim(),
      normalizeEmail(input.email),
      await hashPassword(input.password),
    ],
  );
  return result.rows[0] ?? null;
}

/** Cadastro pelo produto: sempre cria um participante. */
export async function registerParticipant(
  db: Queryable,
  input: Registration,
): Promise<RegistrationResult> {
  const errors = validateRegistration(input);
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const user = await insertUser(db, { ...input, role: "participant" });
  return user ? { ok: true, user } : { ok: false, errors: { email: "E-mail já cadastrado" } };
}

// Hash de uma senha que ninguém usa, para o e-mail desconhecido custar o mesmo que o conhecido.
let dummyHash: Promise<string> | undefined;

export async function authenticate(
  db: Queryable,
  email: string,
  password: string,
): Promise<User | null> {
  const result = await db.query<User & { password_hash: string }>(
    "SELECT id, role, name, email, password_hash FROM users WHERE email = $1",
    [normalizeEmail(email)],
  );
  const row = result.rows[0];
  const stored = row?.password_hash ?? (await (dummyHash ??= hashPassword(newId("usr"))));
  const matches = await verifyPassword(password, stored);
  if (!row || !matches) return null;
  return { id: row.id, role: row.role, name: row.name, email: row.email };
}
