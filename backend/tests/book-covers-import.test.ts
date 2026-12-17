import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import request from "supertest";
import sharp from "sharp";
import { createApp } from "../src/app";
import type { Database, QueryResult } from "../src/db";
import { migrate } from "../src/migrate";

const db = new PGlite();
const database: Database = {
  async query(sql: string, values?: any[]): Promise<QueryResult> {
    if (values !== undefined) return (await db.query(sql, values)) as QueryResult;
    const results = await db.exec(sql);
    return (results.at(-1) as QueryResult | undefined) ?? { rows: [] };
  },
};

let upstreamBody: Buffer<ArrayBufferLike> = Buffer.alloc(0);
let upstreamStatus = 200;
let upstreamHeaders: Record<string, string> = { "content-type": "image/png" };
let fetchCalls = 0;
let lastRequestedUrl = "";
let lastRequestInit: RequestInit | undefined;
let failFetch = false;
let beforeFetch: (() => Promise<void>) | null = null;

const bookCoverFetch: typeof fetch = async (input, init) => {
  fetchCalls += 1;
  lastRequestedUrl = input instanceof Request ? input.url : String(input);
  lastRequestInit = init;
  if (failFetch) throw new TypeError("Redirect blocked by fetch.");
  if (beforeFetch) await beforeFetch();
  return new Response(new Uint8Array(upstreamBody), {
    status: upstreamStatus,
    headers: upstreamHeaders,
  });
};

const app = createApp(database, {
  testing: true,
  bookCoverFetch,
  openLibraryContact: "cover-import@example.test",
});
let accountSequence = 0;

interface StoredCoverRow {
  file_data: Uint8Array;
  byte_size: number;
}

function readFirstRow(rows: readonly unknown[], description: string): Record<string, unknown> {
  const row = rows[0];
  if (typeof row !== "object" || row === null || Array.isArray(row)) {
    throw new Error(`A consulta não retornou uma linha válida: ${description}.`);
  }

  return row as Record<string, unknown>;
}

function readStoredCoverBytes(rows: readonly unknown[]): Uint8Array {
  const fileData = readFirstRow(rows, "dados da capa").file_data;
  if (!(fileData instanceof Uint8Array)) {
    throw new Error("A consulta não retornou bytes válidos para a capa.");
  }

  return fileData;
}

function readStoredCoverRow(rows: readonly unknown[]): StoredCoverRow {
  const row = readFirstRow(rows, "metadados da capa");
  const fileData = row.file_data;
  const byteSize = row.byte_size;

  if (!(fileData instanceof Uint8Array) || typeof byteSize !== "number") {
    throw new Error("A consulta não retornou uma linha válida de capa armazenada.");
  }

  return { file_data: fileData, byte_size: byteSize };
}

function readCount(rows: readonly unknown[]): number {
  const total = readFirstRow(rows, "contagem de capas").total;
  if (typeof total !== "number") {
    throw new Error("A consulta não retornou uma contagem válida.");
  }

  return total;
}

before(async () => {
  await migrate(database);
});

after(async () => {
  await db.close();
});

function configureUpstream(
  body: Buffer,
  headers: Record<string, string> = { "content-type": "image/png" },
  status = 200,
) {
  upstreamBody = body;
  upstreamHeaders = headers;
  upstreamStatus = status;
  failFetch = false;
}

function resetFetchTracking() {
  fetchCalls = 0;
  lastRequestedUrl = "";
  lastRequestInit = undefined;
  beforeFetch = null;
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function createPng(color: string): Promise<Buffer> {
  return sharp({
    create: { width: 32, height: 48, channels: 3, background: color },
  })
    .png()
    .toBuffer();
}

async function createAccountAndCatalogBook(coverUrl: string | null = "https://covers.openlibrary.org/b/id/12345-M.jpg") {
  accountSequence += 1;
  const account = await request(app)
    .post("/api/auth/register")
    .send({
      name: "Leitora de catálogo",
      email: `cover-import-${accountSequence}@example.test`,
      password: "Leitura123!",
    })
    .expect(201);

  const token = account.body.token as string;
  const userId = Number(account.body.user.id);
  const book = await request(app)
    .post("/api/books")
    .set(auth(token))
    .send({ title: `Livro importado ${accountSequence}` })
    .expect(201);
  const bookId = Number(book.body.id);

  await db.query(
    `UPDATE books
     SET source_provider = 'open_library',
         source_id = $1,
         external_cover_url = $2
     WHERE id = $3 AND user_id = $4`,
    [`/works/OL${accountSequence}W`, coverUrl, bookId, userId],
  );

  return { token, userId, bookId };
}

test("importa a capa oficial da Open Library e persiste os bytes no banco", async () => {
  resetFetchTracking();
  const image = await createPng("#52799c");
  configureUpstream(image, {
    "content-type": "image/png",
    "content-length": String(image.length),
  });
  const { token, bookId } = await createAccountAndCatalogBook();

  const imported = await request(app)
    .post(`/api/books/${bookId}/cover/import`)
    .set(auth(token))
    .expect(200);

  assert.equal(fetchCalls, 1);
  assert.equal(lastRequestedUrl, "https://covers.openlibrary.org/b/id/12345-M.jpg?default=false");
  assert.equal(lastRequestInit?.method, "GET");
  assert.equal(lastRequestInit?.credentials, "omit");
  assert.equal(lastRequestInit?.redirect, "manual");
  assert.equal(
    new Headers(lastRequestInit?.headers).get("User-Agent"),
    "EstanteLiteraria/1.0 (cover-import@example.test)",
  );
  assert.equal(imported.body.cover.book_id, bookId);
  assert.equal(imported.body.cover.mime_type, "image/png");
  assert.equal(imported.body.cover.original_filename, "openlibrary-12345.png");
  assert.equal(Object.hasOwn(imported.body.cover, "file_data"), false);

  const stored = await db.query(
    "SELECT file_data, byte_size FROM book_covers WHERE book_id = $1",
    [bookId],
  );
  const storedCover = readStoredCoverRow(stored.rows);
  assert.deepEqual(Buffer.from(storedCover.file_data), image);
  assert.equal(storedCover.byte_size, image.length);
});

test("importação não acessa endereços fora do padrão oficial da Open Library", async () => {
  resetFetchTracking();
  const { token, bookId } = await createAccountAndCatalogBook("https://example.com/cover.jpg");

  const response = await request(app)
    .post(`/api/books/${bookId}/cover/import`)
    .set(auth(token))
    .expect(400);

  assert.equal(response.body.error.code, "INVALID_CATALOG_COVER_URL");
  assert.equal(fetchCalls, 0);
});

test("importação exige uma capa de catálogo disponível", async () => {
  resetFetchTracking();
  const { token, bookId } = await createAccountAndCatalogBook(null);

  const response = await request(app)
    .post(`/api/books/${bookId}/cover/import`)
    .set(auth(token))
    .expect(404);

  assert.equal(response.body.error.code, "CATALOG_COVER_NOT_AVAILABLE");
  assert.equal(fetchCalls, 0);
});


test("404 da Covers API significa capa indisponível, sem persistir imagem de fallback", async () => {
  resetFetchTracking();
  configureUpstream(Buffer.alloc(0), { "content-type": "image/jpeg" }, 404);
  const { token, bookId } = await createAccountAndCatalogBook();

  const response = await request(app)
    .post(`/api/books/${bookId}/cover/import`)
    .set(auth(token))
    .expect(404);

  assert.equal(response.body.error.code, "CATALOG_COVER_NOT_AVAILABLE");
  assert.equal(lastRequestedUrl, "https://covers.openlibrary.org/b/id/12345-M.jpg?default=false");

  const count = await db.query(
    "SELECT COUNT(*)::int AS total FROM book_covers WHERE book_id = $1",
    [bookId],
  );
  assert.equal(readCount(count.rows), 0);
});

test("importação trata bloqueio ou limite da Open Library como indisponibilidade temporária", async () => {
  resetFetchTracking();
  configureUpstream(Buffer.alloc(0), {}, 429);
  const { token, bookId } = await createAccountAndCatalogBook();

  const response = await request(app)
    .post(`/api/books/${bookId}/cover/import`)
    .set(auth(token))
    .expect(503);

  assert.equal(response.body.error.code, "OPEN_LIBRARY_RATE_LIMITED");
});

test("importação respeita o limite de 5 MiB mesmo sem Content-Length", async () => {
  resetFetchTracking();
  configureUpstream(
    Buffer.alloc(5 * 1024 * 1024 + 1, 1),
    { "content-type": "image/png" },
  );
  const { token, bookId } = await createAccountAndCatalogBook();

  const response = await request(app)
    .post(`/api/books/${bookId}/cover/import`)
    .set(auth(token))
    .expect(502);

  assert.equal(response.body.error.code, "CATALOG_COVER_TOO_LARGE");
  const count = await db.query(
    "SELECT COUNT(*)::int AS total FROM book_covers WHERE book_id = $1",
    [bookId],
  );
  assert.equal(readCount(count.rows), 0);
});

test("limita o corpo decodificado sem rejeitar Content-Length de conteúdo comprimido", async () => {
  resetFetchTracking();
  const image = await createPng("#52799c");
  configureUpstream(image, {
    "content-type": "image/png",
    "content-encoding": "gzip",
    "content-length": String(6 * 1024 * 1024),
  });
  const { token, bookId } = await createAccountAndCatalogBook();

  const response = await request(app)
    .post(`/api/books/${bookId}/cover/import`)
    .set(auth(token))
    .expect(200);

  assert.equal(response.body.cover.byte_size, image.length);
  const stored = await db.query(
    "SELECT file_data FROM book_covers WHERE book_id = $1",
    [bookId],
  );
  assert.deepEqual(Buffer.from(readStoredCoverBytes(stored.rows)), image);
});

test("importação rejeita capa do catálogo acima de 25 megapixels", async () => {
  resetFetchTracking();
  const oversizedImage = await sharp({
    create: {
      width: 5_001,
      height: 5_001,
      channels: 3,
      background: "#000000",
    },
  })
    .png()
    .toBuffer();
  configureUpstream(oversizedImage, {
    "content-type": "image/png",
    "content-length": String(oversizedImage.length),
  });
  const { token, bookId } = await createAccountAndCatalogBook();

  const response = await request(app)
    .post(`/api/books/${bookId}/cover/import`)
    .set(auth(token))
    .expect(502);

  assert.equal(response.body.error.code, "CATALOG_COVER_TOO_LARGE");
  const count = await db.query(
    "SELECT COUNT(*)::int AS total FROM book_covers WHERE book_id = $1",
    [bookId],
  );
  assert.equal(readCount(count.rows), 0);
});

test("importação valida o MIME recebido contra os bytes reais", async () => {
  resetFetchTracking();
  configureUpstream(await createPng("#873f46"), { "content-type": "image/jpeg" });
  const { token, bookId } = await createAccountAndCatalogBook();

  const response = await request(app)
    .post(`/api/books/${bookId}/cover/import`)
    .set(auth(token))
    .expect(502);

  assert.equal(response.body.error.code, "CATALOG_COVER_INVALID");
  const count = await db.query(
    "SELECT COUNT(*)::int AS total FROM book_covers WHERE book_id = $1",
    [bookId],
  );
  assert.equal(readCount(count.rows), 0);
});

test("importação não substitui uma capa que já foi enviada manualmente", async () => {
  resetFetchTracking();
  const { token, bookId } = await createAccountAndCatalogBook();
  const manualImage = await createPng("#315b70");
  const catalogImage = await createPng("#b96559");
  configureUpstream(catalogImage);

  await request(app)
    .put(`/api/books/${bookId}/cover`)
    .set(auth(token))
    .set("Content-Type", "image/png")
    .set("X-File-Name", "capa-manual.png")
    .send(manualImage)
    .expect(200);

  resetFetchTracking();
  const response = await request(app)
    .post(`/api/books/${bookId}/cover/import`)
    .set(auth(token))
    .expect(409);

  assert.equal(response.body.error.code, "COVER_ALREADY_EXISTS");
  assert.equal(fetchCalls, 0);

  const stored = await db.query(
    "SELECT file_data FROM book_covers WHERE book_id = $1",
    [bookId],
  );
  const storedBytes = readStoredCoverBytes(stored.rows);
  assert.deepEqual(Buffer.from(storedBytes), manualImage);
});


test("não persiste uma capa se a origem do catálogo mudar durante o download", async () => {
  resetFetchTracking();
  configureUpstream(await createPng("#a45678"));
  const { token, userId, bookId } = await createAccountAndCatalogBook();
  beforeFetch = async () => {
    await db.query(
      `UPDATE books
       SET external_cover_url = $1
       WHERE id = $2 AND user_id = $3`,
      ["https://covers.openlibrary.org/b/id/54321-M.jpg", bookId, userId],
    );
  };

  const response = await request(app)
    .post(`/api/books/${bookId}/cover/import`)
    .set(auth(token))
    .expect(409);

  assert.equal(response.body.error.code, "CATALOG_COVER_CHANGED");
  const count = await db.query(
    "SELECT COUNT(*)::int AS total FROM book_covers WHERE book_id = $1",
    [bookId],
  );
  assert.equal(readCount(count.rows), 0);
});

test("importação exige autenticação e não segue falhas de redirecionamento", async () => {
  resetFetchTracking();
  const { token, bookId } = await createAccountAndCatalogBook();
  await request(app)
    .post(`/api/books/${bookId}/cover/import`)
    .expect(401);

  failFetch = true;
  const response = await request(app)
    .post(`/api/books/${bookId}/cover/import`)
    .set(auth(token))
    .expect(502);

  assert.equal(response.body.error.code, "CATALOG_COVER_UNAVAILABLE");
  assert.equal(lastRequestInit?.redirect, "manual");
});
