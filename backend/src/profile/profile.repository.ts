import type { Database } from "../db";

export function profileRepository(db: Database) {
  return {
    async findSummaryByUserId(userId: number) {
      const result = await db.query(
        `SELECT u.id, u.name, u.email,
                COALESCE(SUM(b.pages_read), 0)::int AS pages,
                COUNT(b.id)::int AS books,
                COUNT(b.id) FILTER (
                  WHERE b.total_pages IS NOT NULL AND b.pages_read = b.total_pages
                )::int AS finished
         FROM users u
         LEFT JOIN books b ON b.user_id = u.id
         WHERE u.id = $1
         GROUP BY u.id`,
        [userId],
      );
      return result.rows[0] ?? null;
    },

    async listUnlockedKeys(userId: number): Promise<string[]> {
      const result = await db.query(
        `SELECT decoration_key
         FROM user_unlocked_decorations
         WHERE user_id = $1
         ORDER BY unlocked_at, decoration_key`,
        [userId],
      );
      return (result.rows as Array<{ decoration_key: string }>).map(
        (row) => row.decoration_key,
      );
    },
  };
}
