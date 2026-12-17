import { DECORATIONS, progress } from "@estante/shared";
import type { Database } from "../db";

/**
 * Sincroniza de forma idempotente as recompensas do usuário com o nível atual.
 * O chamador deve executar esta função dentro de uma transação que já bloqueou
 * a linha do usuário (ou acabou de criá-la).
 *
 * Quando o nível cai após editar ou excluir leituras, decorações acima do novo
 * nível voltam a ficar bloqueadas e são removidas das prateleiras antes de
 * remover o desbloqueio (por causa da FK `shelf_decorations_unlock_fk`).
 */
export async function synchronizeUserDecorationUnlocks(
  db: Database,
  userId: number,
) {
  const totals = await db.query(
    `SELECT COALESCE(SUM(pages_read), 0)::int AS total_pages
     FROM books
     WHERE user_id = $1`,
    [userId],
  );
  const totalPages = Number(
    (totals.rows[0] as { total_pages?: number | string } | undefined)?.total_pages ?? 0,
  );
  const currentProgress = progress(totalPages);
  const eligible = DECORATIONS.filter((decoration) => decoration.level <= currentProgress.level);
  const ineligible = DECORATIONS.filter((decoration) => decoration.level > currentProgress.level);

  if (eligible.length > 0) {
    const values = eligible
      .map((_, index) => `($1, $${index + 2})`)
      .join(", ");
    await db.query(
      `INSERT INTO user_unlocked_decorations (user_id, decoration_key)
       VALUES ${values}
       ON CONFLICT (user_id, decoration_key) DO NOTHING`,
      [userId, ...eligible.map((decoration) => decoration.id)],
    );
  }

  if (ineligible.length > 0) {
    const placeholders = ineligible
      .map((_, index) => `$${index + 2}`)
      .join(", ");
    const params = [userId, ...ineligible.map((decoration) => decoration.id)];

    await db.query(
      `DELETE FROM shelf_decorations
       WHERE user_id = $1 AND decoration_key IN (${placeholders})`,
      params,
    );

    await db.query(
      `DELETE FROM user_unlocked_decorations
       WHERE user_id = $1 AND decoration_key IN (${placeholders})`,
      params,
    );
  }

  return currentProgress;
}
