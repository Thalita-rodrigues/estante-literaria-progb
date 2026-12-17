import { readingStatus } from "@estante/shared";
import type { Database } from "../db";

export interface ShelfRow {
  id: number;
  shelf_order: number;
}

export interface BookPlacementRow {
  id: number;
  shelf_id: number;
  shelf_position: number;
}

export interface DecorationPlacementRow {
  id: number;
  shelf_id: number;
  decoration_key: string;
  position_start: number;
}

interface RawShelfBook {
  total_pages: number | null;
  pages_read: number;
  [key: string]: unknown;
}

export function shelfRepository(db: Database) {
  return {
    async listForUser(userId: number) {
      const result = await db.query(
        `SELECT
           s.id,
           s.shelf_order,
           COALESCE(
             (
               SELECT json_agg(
                 json_build_object(
                   'id', b.id,
                   'title', b.title,
                   'author', b.author,
                   'total_pages', b.total_pages,
                   'pages_read', b.pages_read,
                   'spine_size', b.spine_size,
                   'spine_color', b.spine_color,
                   'quote_card_color', b.quote_card_color,
                   'external_cover_url', b.external_cover_url,
                   'cover_url', b.external_cover_url,
                   'shelf_position', b.shelf_position,
                   'rating', (
                     SELECT r.rating::float8 FROM reviews r WHERE r.book_id = b.id
                   )
                 ) ORDER BY b.shelf_position
               )
               FROM books b
               WHERE b.shelf_id = s.id AND b.user_id = s.user_id
             ),
             '[]'::json
           ) AS books,
           COALESCE(
             (
               SELECT json_agg(
                 json_build_object(
                   'id', d.id,
                   'decoration_key', d.decoration_key,
                   'position_start', d.position_start
                 ) ORDER BY d.position_start, d.id
               )
               FROM shelf_decorations d
               WHERE d.shelf_id = s.id AND d.user_id = s.user_id
             ),
             '[]'::json
           ) AS decorations
         FROM shelves s
         WHERE s.user_id = $1
         ORDER BY s.shelf_order, s.id`,
        [userId],
      );

      return (result.rows as Array<{ id: number; shelf_order: number; books: RawShelfBook[]; decorations: unknown[] }>).map(
        (shelf) => ({
          ...shelf,
          books: shelf.books.map((book) => ({
            ...book,
            reading_status: readingStatus({
              pages_read: Number(book.pages_read),
              total_pages: book.total_pages !== null ? Number(book.total_pages) : null,
            }),
          })),
        }),
      );
    },

    async shelvesForUpdate(userId: number): Promise<ShelfRow[]> {
      const result = await db.query(
        `SELECT id, shelf_order
         FROM shelves
         WHERE user_id = $1
         ORDER BY shelf_order, id
         FOR UPDATE`,
        [userId],
      );
      return result.rows as ShelfRow[];
    },

    async booksForUpdate(userId: number): Promise<BookPlacementRow[]> {
      const result = await db.query(
        `SELECT id, shelf_id, shelf_position
         FROM books
         WHERE user_id = $1
         ORDER BY id
         FOR UPDATE`,
        [userId],
      );
      return result.rows as BookPlacementRow[];
    },

    async decorationsForUpdate(userId: number): Promise<DecorationPlacementRow[]> {
      const result = await db.query(
        `SELECT id, shelf_id, decoration_key, position_start
         FROM shelf_decorations
         WHERE user_id = $1
         ORDER BY id
         FOR UPDATE`,
        [userId],
      );
      return result.rows as DecorationPlacementRow[];
    },

    async createNextShelf(userId: number) {
      const result = await db.query(
        `INSERT INTO shelves (user_id, shelf_order)
         SELECT $1, COALESCE(MAX(shelf_order), 0) + 1
         FROM shelves
         WHERE user_id = $1
         RETURNING id, shelf_order`,
        [userId],
      );
      return result.rows[0];
    },

    async findShelfForUpdate(userId: number, shelfId: number) {
      const result = await db.query(
        `SELECT id, shelf_order
         FROM shelves
         WHERE id = $1 AND user_id = $2
         FOR UPDATE`,
        [shelfId, userId],
      );
      return result.rows[0] ?? null;
    },

    async shelfOccupancy(shelfId: number) {
      const result = await db.query(
        `SELECT
           EXISTS (SELECT 1 FROM books WHERE shelf_id = $1) AS has_books,
           EXISTS (SELECT 1 FROM shelf_decorations WHERE shelf_id = $1) AS has_decorations`,
        [shelfId],
      );
      return result.rows[0] as {
        has_books: boolean;
        has_decorations: boolean;
      };
    },

    async deleteShelf(userId: number, shelfId: number) {
      const result = await db.query(
        `DELETE FROM shelves
         WHERE id = $1 AND user_id = $2
         RETURNING id`,
        [shelfId, userId],
      );
      return result.rows[0] ?? null;
    },

    async updateBookPlacement(
      userId: number,
      bookId: number,
      shelfId: number,
      position: number,
    ) {
      const result = await db.query(
        `UPDATE books
         SET shelf_id = $3, shelf_position = $4
         WHERE id = $1 AND user_id = $2
         RETURNING id`,
        [bookId, userId, shelfId, position],
      );
      return result.rows[0] ?? null;
    },

    async updateDecorationPlacement(
      userId: number,
      decorationId: number,
      shelfId: number,
      positionStart: number,
    ) {
      const result = await db.query(
        `UPDATE shelf_decorations
         SET shelf_id = $3, position_start = $4
         WHERE id = $1 AND user_id = $2
         RETURNING id`,
        [decorationId, userId, shelfId, positionStart],
      );
      return result.rows[0] ?? null;
    },
  };
}
