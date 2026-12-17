import type { Database } from "../db";

export function authRepository(db: Database) {
  return {
    async findEmail(email: string) {
      return (
        await db.query("SELECT * FROM users WHERE lower(email) = $1", [email])
      ).rows[0];
    },

    async create(name: string, email: string, hash: string) {
      return (
        await db.query(
          `INSERT INTO users (name, email, password_hash)
           VALUES ($1, $2, $3)
           RETURNING id, name, email`,
          [name, email, hash],
        )
      ).rows[0];
    },

    async createFirstShelf(userId: number) {
      return (
        await db.query(
          `INSERT INTO shelves (user_id, shelf_order)
           VALUES ($1, 1)
           RETURNING id, user_id, shelf_order`,
          [userId],
        )
      ).rows[0];
    },

    async saveSession(userId: number, hash: string) {
      await db.query("DELETE FROM sessions WHERE expires_at <= NOW()");
      await db.query(
        `INSERT INTO sessions (token_hash, user_id, expires_at)
         VALUES ($1, $2, NOW() + INTERVAL '7 days')`,
        [hash, userId],
      );
    },

    async session(hash: string) {
      return (
        await db.query(
          `SELECT u.id, u.name, u.email
           FROM sessions s
           JOIN users u ON u.id = s.user_id
           WHERE s.token_hash = $1 AND s.expires_at > NOW()`,
          [hash],
        )
      ).rows[0];
    },

    async logout(hash: string) {
      await db.query("DELETE FROM sessions WHERE token_hash = $1", [hash]);
    },
  };
}
