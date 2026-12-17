import type { Database } from "../db";
import type { BookCoverMimeType } from "../media/cover-policy";

export interface BookCoverWriteData {
  originalFilename: string;
  mimeType: BookCoverMimeType;
  byteSize: number;
  fileData: Buffer;
  fileSha256: string;
}

export interface SavedBookCover {
  book_id: number;
  user_id: number;
  original_filename: string;
  mime_type: BookCoverMimeType;
  byte_size: number;
  file_sha256: string;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface StoredBookCover extends SavedBookCover {
  file_data: Buffer | Uint8Array;
}

export interface OwnedBookCatalogCover {
  source_provider: string | null;
  external_cover_url: string | null;
}

export function bookCoversRepository(db: Database) {
  return {
    async existsOwnedBook(userId: number, bookId: number): Promise<boolean> {
      const result = await db.query(
        "SELECT 1 FROM books WHERE id = $1 AND user_id = $2",
        [bookId, userId],
      );
      return result.rows.length > 0;
    },

    async findOwnedBookWithCatalogCover(
      userId: number,
      bookId: number,
    ): Promise<OwnedBookCatalogCover | null> {
      const row = (await db.query(
        `SELECT source_provider, external_cover_url
         FROM books
         WHERE id = $1 AND user_id = $2`,
        [bookId, userId],
      )).rows[0] as OwnedBookCatalogCover | undefined;

      return row ?? null;
    },

    async hasCover(userId: number, bookId: number): Promise<boolean> {
      const result = await db.query(
        `SELECT 1
         FROM book_covers
         WHERE book_id = $1 AND user_id = $2
         LIMIT 1`,
        [bookId, userId],
      );
      return result.rows.length > 0;
    },

    /** Bloqueia o livro e retorna a origem vigente enquanto a capa é persistida. */
    async lockOwnedBook(
      userId: number,
      bookId: number,
    ): Promise<OwnedBookCatalogCover | null> {
      const row = (await db.query(
        `SELECT source_provider, external_cover_url
         FROM books
         WHERE id = $1 AND user_id = $2
         FOR UPDATE`,
        [bookId, userId],
      )).rows[0] as OwnedBookCatalogCover | undefined;

      return row ?? null;
    },

    /** Insere a primeira capa ou substitui integralmente a capa existente. */
    async upsert(
      userId: number,
      bookId: number,
      data: BookCoverWriteData,
    ): Promise<SavedBookCover> {
      const row = (await db.query(
        `INSERT INTO book_covers (
           book_id, user_id, original_filename, mime_type,
           byte_size, file_data, file_sha256
         ) VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (book_id) DO UPDATE SET
           user_id = EXCLUDED.user_id,
           original_filename = EXCLUDED.original_filename,
           mime_type = EXCLUDED.mime_type,
           byte_size = EXCLUDED.byte_size,
           file_data = EXCLUDED.file_data,
           file_sha256 = EXCLUDED.file_sha256
         RETURNING book_id, user_id, original_filename, mime_type,
                   byte_size, file_sha256, created_at, updated_at`,
        [
          bookId,
          userId,
          data.originalFilename,
          data.mimeType,
          data.byteSize,
          data.fileData,
          data.fileSha256,
        ],
      )).rows[0] as SavedBookCover | undefined;

      if (!row) {
        throw new Error("A persistência da capa não retornou os metadados gravados.");
      }

      return row;
    },

    async findByBook(
      userId: number,
      bookId: number,
    ): Promise<StoredBookCover | null> {
      const row = (await db.query(
        `SELECT c.book_id, c.user_id, c.original_filename, c.mime_type,
                c.byte_size, c.file_data, c.file_sha256,
                c.created_at, c.updated_at
         FROM book_covers c
         INNER JOIN books b
           ON b.id = c.book_id AND b.user_id = c.user_id
         WHERE c.book_id = $1 AND c.user_id = $2`,
        [bookId, userId],
      )).rows[0] as StoredBookCover | undefined;

      return row ?? null;
    },
  };
}
