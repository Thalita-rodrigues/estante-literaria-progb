import type { Database } from "../db";

export function decorationsRepository(db: Database) {
  return {
    async listUnlocked(userId: number) {
      const result = await db.query(
        `SELECT decoration_key, unlocked_at
         FROM user_unlocked_decorations
         WHERE user_id = $1
         ORDER BY unlocked_at, decoration_key`,
        [userId],
      );
      return result.rows as Array<{ decoration_key: string; unlocked_at: string | Date }>;
    },

    async countPlacedByKey(userId: number) {
      const result = await db.query(
        `SELECT decoration_key, COUNT(*)::int AS placed_count
         FROM shelf_decorations
         WHERE user_id = $1
         GROUP BY decoration_key`,
        [userId],
      );
      return result.rows as Array<{ decoration_key: string; placed_count: number | string }>;
    },

    async findShelfForUpdate(userId: number, shelfId: number) {
      const result = await db.query(
        `SELECT id
         FROM shelves
         WHERE id = $1 AND user_id = $2
         FOR UPDATE`,
        [shelfId, userId],
      );
      return result.rows[0] ?? null;
    },

    async isUnlocked(userId: number, decorationKey: string): Promise<boolean> {
      const result = await db.query(
        `SELECT 1
         FROM user_unlocked_decorations
         WHERE user_id = $1 AND decoration_key = $2`,
        [userId, decorationKey],
      );
      return result.rows.length > 0;
    },

    async findPlacedByKey(userId: number, decorationKey: string) {
      const result = await db.query(
        `SELECT id
         FROM shelf_decorations
         WHERE user_id = $1 AND decoration_key = $2
         FOR UPDATE`,
        [userId, decorationKey],
      );
      return result.rows[0] ?? null;
    },

    async getShelfOccupancyForUpdate(userId: number, shelfId: number) {
      const books = await db.query(
        `SELECT shelf_position
         FROM books
         WHERE shelf_id = $1 AND user_id = $2
         ORDER BY shelf_position
         FOR UPDATE`,
        [shelfId, userId],
      );
      const decorations = await db.query(
        `SELECT id, decoration_key, position_start
         FROM shelf_decorations
         WHERE shelf_id = $1 AND user_id = $2
         ORDER BY position_start, id
         FOR UPDATE`,
        [shelfId, userId],
      );
      return {
        bookPositions: (books.rows as Array<{ shelf_position: number }>).map((r) => Number(r.shelf_position)),
        decorations: (decorations.rows as Array<{ decoration_key: string; position_start: number }>).map((r) => ({
          decoration_key: r.decoration_key,
          position_start: Number(r.position_start),
        })),
      };
    },

    async insertPlacement(
      userId: number,
      shelfId: number,
      decorationKey: string,
      positionStart: number,
    ) {
      const result = await db.query(
        `INSERT INTO shelf_decorations
           (user_id, shelf_id, decoration_key, position_start)
         VALUES ($1, $2, $3, $4)
         RETURNING id, user_id, shelf_id, decoration_key, position_start, created_at`,
        [userId, shelfId, decorationKey, positionStart],
      );
      return result.rows[0];
    },

    async findPlacementForUpdate(userId: number, decorationId: number) {
      const result = await db.query(
        `SELECT id
         FROM shelf_decorations
         WHERE id = $1 AND user_id = $2
         FOR UPDATE`,
        [decorationId, userId],
      );
      return result.rows[0] ?? null;
    },

    async deletePlacement(userId: number, decorationId: number) {
      await db.query(
        "DELETE FROM shelf_decorations WHERE id = $1 AND user_id = $2",
        [decorationId, userId],
      );
    },
  };
}

export type DecorationsRepository = ReturnType<typeof decorationsRepository>;

