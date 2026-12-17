import type { Database } from "./db";
import { AppError } from "./errors";

/**
 * Bloqueia a linha do usuário na transação atual com `FOR UPDATE` para
 * serializar alterações concorrentes na estante, livros ou inventário.
 */
export async function lockUserOrThrow(
  db: Database,
  userId: number,
  message = "Entre novamente.",
): Promise<void> {
  const result = await db.query(
    "SELECT id FROM users WHERE id = $1 FOR UPDATE",
    [userId],
  );
  if (result.rows.length === 0) {
    throw new AppError(401, message, "UNAUTHORIZED");
  }
}
