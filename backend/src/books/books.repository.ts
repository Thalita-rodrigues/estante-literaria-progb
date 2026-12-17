import { readingStatus } from "@estante/shared";
import type { Database } from "../db";

export interface BookWriteData {
  title: string;
  author: string | null;
  publisher: string | null;
  publication_date: string | null;
  edition_label: string | null;
  isbn_10: string | null;
  isbn_13: string | null;
  isbn13_key: string | null;
  total_pages: number | null;
  pages_read: number;
  spine_size: "pequeno" | "medio" | "grande";
  spine_color: string;
  quote_card_color: string | null;
  source_provider: "open_library" | null;
  source_id: string | null;
  external_cover_url: string | null;
  edition_fingerprint: string;
}

interface RawBookRow {
  pages_read: number | string;
  total_pages: number | string | null;
  [key: string]: unknown;
}

function withReadingStatus<T extends RawBookRow>(row: T) {
  return {
    ...row,
    reading_status: readingStatus({
      pages_read: Number(row.pages_read),
      total_pages: row.total_pages !== null ? Number(row.total_pages) : null,
    }),
  };
}

export function booksRepository(db: Database) {
  return {
    async findAll(userId: number) {
      const result = await db.query(
        `SELECT b.*,
                b.external_cover_url AS cover_url,
                r.rating::float8 AS rating
         FROM books b
         LEFT JOIN reviews r ON r.book_id = b.id
         WHERE b.user_id = $1
         ORDER BY b.created_at DESC, b.id DESC`,
        [userId],
      );
      return (result.rows as RawBookRow[]).map(withReadingStatus);
    },

    async findById(userId: number, id: number, lock = false) {
      const row = (
        await db.query(
          `SELECT b.*, b.external_cover_url AS cover_url
           FROM books b
           WHERE b.id = $1 AND b.user_id = $2${lock ? " FOR UPDATE" : ""}`,
          [id, userId],
        )
      ).rows[0] as RawBookRow | undefined;

      return row ? withReadingStatus(row) : null;
    },

    async findByIsbn(userId: number, isbn13Key: string, excludingId?: number) {
      return (
        await db.query(
          `SELECT id, title, author, publisher, publication_date, edition_label, isbn_10, isbn_13
           FROM books
           WHERE user_id = $1 AND isbn13_key = $2
             AND ($3::integer IS NULL OR id <> $3)
           ORDER BY id
           LIMIT 10`,
          [userId, isbn13Key, excludingId ?? null],
        )
      ).rows;
    },

    async findBySource(
      userId: number,
      provider: "open_library",
      sourceId: string,
      excludingId?: number,
    ) {
      return (
        await db.query(
          `SELECT id, title, author, publisher, publication_date, edition_label
           FROM books
           WHERE user_id = $1 AND source_provider = $2 AND source_id = $3
             AND ($4::integer IS NULL OR id <> $4)
           ORDER BY id
           LIMIT 10`,
          [userId, provider, sourceId, excludingId ?? null],
        )
      ).rows;
    },

    async findBibliographicCandidates(
      userId: number,
      title: string,
      fingerprint: string,
      excludingId?: number,
    ) {
      return (
        await db.query(
          `SELECT id, title, author, publisher, publication_date, edition_label,
                  isbn_10, isbn_13, isbn13_key
           FROM books
           WHERE user_id = $1
             AND (edition_fingerprint = $2 OR lower(btrim(title)) = lower(btrim($3)))
             AND ($4::integer IS NULL OR id <> $4)
           ORDER BY id
           LIMIT 50`,
          [userId, fingerprint, title, excludingId ?? null],
        )
      ).rows;
    },

    async shelvesForUpdate(userId: number) {
      return (
        await db.query(
          `SELECT id, shelf_order
           FROM shelves
           WHERE user_id = $1
           ORDER BY shelf_order, id
           FOR UPDATE`,
          [userId],
        )
      ).rows;
    },

    async shelfOccupancy(shelfId: number) {
      const books = await db.query(
        "SELECT shelf_position FROM books WHERE shelf_id = $1 ORDER BY shelf_position",
        [shelfId],
      );
      const decorations = await db.query(
        "SELECT decoration_key, position_start FROM shelf_decorations WHERE shelf_id = $1 ORDER BY position_start",
        [shelfId],
      );
      return {
        bookPositions: (books.rows as Array<{ shelf_position: number }>).map((r) => Number(r.shelf_position)),
        decorations: (decorations.rows as Array<{ decoration_key: string; position_start: number }>).map((r) => ({
          decoration_key: r.decoration_key,
          position_start: Number(r.position_start),
        })),
      };
    },

    async create(userId: number, shelfId: number, shelfPosition: number, data: BookWriteData) {
      const row = (
        await db.query(
          `INSERT INTO books (
             user_id, shelf_id, shelf_position,
             title, author, publisher, publication_date, edition_label,
             isbn_10, isbn_13, isbn13_key,
             total_pages, pages_read, spine_size, spine_color, quote_card_color,
             source_provider, source_id, external_cover_url, edition_fingerprint
           ) VALUES (
             $1, $2, $3,
             $4, $5, $6, $7, $8,
             $9, $10, $11,
             $12, $13, $14, $15, $16,
             $17, $18, $19, $20
           )
           RETURNING *, external_cover_url AS cover_url`,
          [
            userId,
            shelfId,
            shelfPosition,
            data.title,
            data.author,
            data.publisher,
            data.publication_date,
            data.edition_label,
            data.isbn_10,
            data.isbn_13,
            data.isbn13_key,
            data.total_pages,
            data.pages_read,
            data.spine_size,
            data.spine_color,
            data.quote_card_color,
            data.source_provider,
            data.source_id,
            data.external_cover_url,
            data.edition_fingerprint,
          ],
        )
      ).rows[0] as RawBookRow;

      return withReadingStatus(row);
    },

    async update(userId: number, id: number, data: BookWriteData) {
      const row = (
        await db.query(
          `UPDATE books SET
             title = $3, author = $4, publisher = $5,
             publication_date = $6, edition_label = $7,
             isbn_10 = $8, isbn_13 = $9, isbn13_key = $10,
             total_pages = $11, pages_read = $12,
             spine_size = $13, spine_color = $14, quote_card_color = $15,
             source_provider = $16, source_id = $17,
             external_cover_url = $18, edition_fingerprint = $19
           WHERE id = $1 AND user_id = $2
           RETURNING *, external_cover_url AS cover_url`,
          [
            id,
            userId,
            data.title,
            data.author,
            data.publisher,
            data.publication_date,
            data.edition_label,
            data.isbn_10,
            data.isbn_13,
            data.isbn13_key,
            data.total_pages,
            data.pages_read,
            data.spine_size,
            data.spine_color,
            data.quote_card_color,
            data.source_provider,
            data.source_id,
            data.external_cover_url,
            data.edition_fingerprint,
          ],
        )
      ).rows[0] as RawBookRow | undefined;

      return row ? withReadingStatus(row) : null;
    },

    async remove(userId: number, id: number) {
      return (
        await db.query(
          "DELETE FROM books WHERE id = $1 AND user_id = $2 RETURNING id",
          [id, userId],
        )
      ).rows[0] ?? null;
    },

    async review(id: number) {
      return (
        await db.query(
          "SELECT id, rating::float8 AS rating, opinion FROM reviews WHERE book_id = $1",
          [id],
        )
      ).rows[0] ?? null;
    },

    async removeReview(id: number) {
      return (
        await db.query(
          "DELETE FROM reviews WHERE book_id = $1 RETURNING id",
          [id],
        )
      ).rows[0] ?? null;
    },

    async findQuote(bookId: number, quoteId: number) {
      return (
        await db.query(
          "SELECT id, book_id, quote_text, page_number FROM quotes WHERE id = $1 AND book_id = $2",
          [quoteId, bookId],
        )
      ).rows[0] ?? null;
    },

    async updateQuote(bookId: number, quoteId: number, text: string, page: number | null) {
      return (
        await db.query(
          `UPDATE quotes
           SET quote_text = $3, page_number = $4
           WHERE id = $1 AND book_id = $2
           RETURNING *`,
          [quoteId, bookId, text, page],
        )
      ).rows[0] ?? null;
    },

    async quotes(id: number) {
      return (
        await db.query(
          "SELECT * FROM quotes WHERE book_id = $1 ORDER BY id DESC",
          [id],
        )
      ).rows;
    },

    async saveReview(id: number, rating: number, opinion: string | null) {
      return (
        await db.query(
          `INSERT INTO reviews (book_id, rating, opinion)
           VALUES ($1, $2, $3)
           ON CONFLICT (book_id)
           DO UPDATE SET rating = EXCLUDED.rating, opinion = EXCLUDED.opinion
           RETURNING id, rating::float8 AS rating, opinion`,
          [id, rating, opinion],
        )
      ).rows[0];
    },

    async addQuote(id: number, text: string, page: number | null) {
      return (
        await db.query(
          `INSERT INTO quotes (book_id, quote_text, page_number)
           VALUES ($1, $2, $3) RETURNING *`,
          [id, text, page],
        )
      ).rows[0];
    },

    async removeQuote(bookId: number, quoteId: number) {
      return (
        await db.query(
          "DELETE FROM quotes WHERE id = $1 AND book_id = $2 RETURNING id",
          [quoteId, bookId],
        )
      ).rows[0] ?? null;
    },

    async allQuotes(userId: number) {
      return (
        await db.query(
          `SELECT q.*, b.title, b.author, b.quote_card_color
           FROM quotes q
           JOIN books b ON b.id = q.book_id
           WHERE b.user_id = $1
           ORDER BY q.id DESC`,
          [userId],
        )
      ).rows;
    },
  };
}

