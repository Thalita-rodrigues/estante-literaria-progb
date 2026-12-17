import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import sharp from "sharp";
import type { Database, QueryResult } from "../src/db";
import { AppError } from "../src/errors";
import { migrate } from "../src/migrate";
import { bookCoversService } from "../src/books/book-covers.service";

const db = new PGlite();
const database: Database = {
  async query(sql: string, values?: any[]): Promise<QueryResult> {
    if (values !== undefined) {
      return (await db.query(sql, values)) as QueryResult;
    }
    const results = await db.exec(sql);
    return (results.at(-1) as QueryResult | undefined) ?? { rows: [] };
  },
};

let emailSequence = 0;

before(async () => {
  await migrate(database);
});

after(async () => {
  await db.close();
});

async function createFixture() {
  emailSequence += 1;
  const userResult = await db.query(
    `INSERT INTO users (name, email, password_hash)
     VALUES ($1, $2, $3) RETURNING id`,
    ["Leitora de capas", `book-covers-${emailSequence}@example.test`, "hash-de-teste"],
  );
  const userId = Number((userResult.rows[0] as { id: number }).id);

  const shelfResult = await db.query(
    `INSERT INTO shelves (user_id, shelf_order)
     VALUES ($1, 1) RETURNING id`,
    [userId],
  );
  const shelfId = Number((shelfResult.rows[0] as { id: number }).id);

  const bookResult = await db.query(
    `INSERT INTO books (
       user_id, shelf_id, shelf_position, title,
       total_pages, pages_read, spine_size, spine_color,
       edition_fingerprint
     ) VALUES ($1, $2, 1, $3, 120, 0, 'medio', '#503426', $4)
     RETURNING id`,
    [userId, shelfId, "Livro para teste de capa", String(emailSequence).padStart(64, "0")],
  );

  return { userId, shelfId, bookId: Number((bookResult.rows[0] as { id: number }).id) };
}

async function createImage(format: "png" | "jpeg" | "webp", color: string): Promise<Buffer> {
  return sharp({
    create: {
      width: 24,
      height: 36,
      channels: 3,
      background: color,
    },
  })
    .toFormat(format)
    .toBuffer();
}

function isAppError(code: string) {
  return (error: unknown): boolean =>
    error instanceof AppError && error.code === code;
}

test("persiste e recupera a capa com bytes e metadados íntegros", async () => {
  const { userId, bookId } = await createFixture();
  const service = bookCoversService(database);
  const fileData = await createImage("png", "#52799c");

  const saved = await service.save(userId, bookId, {
    fileData,
    declaredMimeType: "image/png",
    originalFilename: "C:\\fakepath\\capa-original.png",
  });

  assert.equal(Number(saved.book_id), bookId);
  assert.equal(Number(saved.user_id), userId);
  assert.equal(saved.original_filename, "capa-original.png");
  assert.equal(saved.mime_type, "image/png");
  assert.equal(Number(saved.byte_size), fileData.length);
  assert.equal(saved.file_sha256.length, 64);
  assert.equal(Number(saved.width), 24);
  assert.equal(Number(saved.height), 36);
  assert.equal(Object.hasOwn(saved, "file_data"), false);

  const recovered = await service.get(userId, bookId);
  assert.equal(recovered.mime_type, "image/png");
  assert.equal(recovered.byte_size, fileData.length);
  assert.ok(Buffer.isBuffer(recovered.file_data));
  assert.deepEqual(recovered.file_data, fileData);
  assert.equal(recovered.file_sha256, saved.file_sha256);
});

test("substitui a capa existente sem criar registros duplicados", async () => {
  const { userId, bookId } = await createFixture();
  const service = bookCoversService(database);
  const firstImage = await createImage("png", "#52799c");
  const secondImage = await createImage("webp", "#b96559");

  await service.save(userId, bookId, {
    fileData: firstImage,
    declaredMimeType: "image/png",
    originalFilename: "primeira.png",
  });
  const replacement = await service.save(userId, bookId, {
    fileData: secondImage,
    declaredMimeType: "image/webp",
    originalFilename: "segunda.webp",
  });

  const count = await db.query(
    "SELECT COUNT(*)::int AS total FROM book_covers WHERE book_id = $1",
    [bookId],
  );
  assert.equal(Number((count.rows[0] as { total: number }).total), 1);
  assert.equal(replacement.original_filename, "segunda.webp");
  assert.equal(replacement.mime_type, "image/webp");

  const recovered = await service.get(userId, bookId);
  assert.deepEqual(recovered.file_data, secondImage);
  assert.equal(
    recovered.file_sha256,
    createHash("sha256").update(secondImage).digest("hex"),
  );
});

test("impede que outra conta grave ou recupere capa de livro alheio", async () => {
  const owner = await createFixture();
  const other = await createFixture();
  const service = bookCoversService(database);
  const fileData = await createImage("jpeg", "#315b70");

  await assert.rejects(
    service.save(other.userId, owner.bookId, {
      fileData,
      declaredMimeType: "image/jpeg",
      originalFilename: "invasao.jpg",
    }),
    isAppError("NOT_FOUND"),
  );

  await service.save(owner.userId, owner.bookId, {
    fileData,
    declaredMimeType: "image/jpeg",
    originalFilename: "capa.jpg",
  });

  await assert.rejects(
    service.get(other.userId, owner.bookId),
    isAppError("NOT_FOUND"),
  );
});

test("diferencia livro inexistente de livro sem capa", async () => {
  const { userId, bookId } = await createFixture();
  const service = bookCoversService(database);

  await assert.rejects(
    service.get(userId, 2147483647),
    isAppError("NOT_FOUND"),
  );
  await assert.rejects(
    service.get(userId, bookId),
    isAppError("COVER_NOT_FOUND"),
  );
});

test("reverte a transação se a gravação da capa falhar", async () => {
  const { userId, bookId } = await createFixture();
  const failingDatabase: Database = {
    async query(sql: string, values?: any[]): Promise<QueryResult> {
      if (/INSERT INTO book_covers/i.test(sql)) {
        throw new Error("Falha de persistência simulada para teste.");
      }
      return database.query(sql, values);
    },
  };
  const service = bookCoversService(failingDatabase);
  const fileData = await createImage("png", "#648da3");

  await assert.rejects(
    service.save(userId, bookId, {
      fileData,
      declaredMimeType: "image/png",
      originalFilename: "falha.png",
    }),
    /Falha de persistência simulada/,
  );

  const count = await db.query(
    "SELECT COUNT(*)::int AS total FROM book_covers WHERE book_id = $1",
    [bookId],
  );
  assert.equal(Number((count.rows[0] as { total: number }).total), 0);

  // Confirma que o rollback deixou a conexão de teste utilizável.
  const health = await db.query("SELECT 1 AS ok");
  assert.equal(Number((health.rows[0] as { ok: number }).ok), 1);
});

test("excluir o livro remove a capa persistida por cascata", async () => {
  const { userId, bookId } = await createFixture();
  const service = bookCoversService(database);
  const fileData = await createImage("png", "#873f46");

  await service.save(userId, bookId, {
    fileData,
    declaredMimeType: "image/png",
    originalFilename: "capa-cascata.png",
  });

  await db.query("DELETE FROM books WHERE id = $1 AND user_id = $2", [bookId, userId]);

  const count = await db.query(
    "SELECT COUNT(*)::int AS total FROM book_covers WHERE book_id = $1",
    [bookId],
  );
  assert.equal(Number((count.rows[0] as { total: number }).total), 0);
});
