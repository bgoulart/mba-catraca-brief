import { createHash, randomBytes } from "node:crypto";
import type { Queryable } from "../db/pool.js";
import type { User } from "./users.js";

export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

// O banco guarda só o hash: quem ler a tabela não consegue se passar pelo usuário.
function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Cria a sessão e devolve o token que vai no cookie. */
export async function createSession(db: Queryable, userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.query(
    `INSERT INTO sessions (token_hash, user_id, expires_at)
     VALUES ($1, $2, now() + make_interval(secs => $3))`,
    [hashToken(token), userId, SESSION_TTL_SECONDS],
  );
  return token;
}

export async function findSessionUser(db: Queryable, token: string): Promise<User | null> {
  const result = await db.query<User>(
    `SELECT u.id, u.role, u.name, u.email
       FROM sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [hashToken(token)],
  );
  return result.rows[0] ?? null;
}

export async function deleteSession(db: Queryable, token: string): Promise<void> {
  await db.query("DELETE FROM sessions WHERE token_hash = $1", [hashToken(token)]);
}
