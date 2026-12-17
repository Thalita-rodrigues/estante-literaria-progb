import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Response as SuperagentResponse } from "superagent";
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
const app = createApp(database, { testing: true });
let accountSequence = 0;

before(async () => {
  await migrate(database);
});

after(async () => {
  await db.close();
});

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function createAccountAndBook() {
  accountSequence += 1;
  const account = await request(app)
    .post("/api/auth/register")
    .send({
      name: "Leitora de capas",
      email: `cover-api-${accountSequence}@example.test`,
      password: "Leitura123!",
    })
    .expect(201);

  const token = account.body.token as string;
  const book = await request(app)
    .post("/api/books")
    .set(auth(token))
    .send({ title: `Livro de capa ${accountSequence}` })
    .expect(201);

  return { token, userId: Number(account.body.user.id), bookId: Number(book.body.id) };
}

async function createPng(color: string): Promise<Buffer> {
  return sharp({
    create: { width: 32, height: 48, channels: 3, background: color },
  })
    .png()
    .toBuffer();
}

function readCount(rows: readonly unknown[]): number {
  const first = rows[0];
  if (typeof first !== "object" || first === null || Array.isArray(first)) {
    throw new Error("A consulta não retornou uma linha de contagem válida.");
  }

  const total = (first as Record<string, unknown>).total;
  if (typeof total !== "number") {
    throw new Error("A consulta não retornou uma contagem numérica.");
  }

  return total;
}

function binaryParser(
  response: SuperagentResponse,
  callback: (error: Error | null, body: unknown) => void,
): void {
  const chunks: Buffer[] = [];
  response.on("data", (chunk: Buffer | string) => {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  });
  response.on("end", () => callback(null, Buffer.concat(chunks)));
  response.on("error", (error) => callback(error, null));
}

test("API autentica upload e recuperacao e devolve os bytes e headers corretos", async () => {
  const { token, bookId } = await createAccountAndBook();
  const original = await createPng("#52799c");

  const saved = await request(app)
    .put(`/api/books/${bookId}/cover`)
    .set(auth(token))
    .set("Content-Type", "image/png")
    .set("X-File-Name", "capa-teste.png")
    .send(original)
    .expect(200);

  assert.equal(Number(saved.body.cover.book_id), bookId);
  assert.equal(saved.body.cover.mime_type, "image/png");
  assert.equal(saved.body.cover.original_filename, "capa-teste.png");
  assert.equal(Object.hasOwn(saved.body.cover, "file_data"), false);

  const recovered = await request(app)
    .get(`/api/books/${bookId}/cover`)
    .set(auth(token))
    .buffer(true)
    .parse(binaryParser)
    .expect(200);

  assert.deepEqual(recovered.body, original);
  assert.equal(recovered.headers["content-type"], "image/png");
  assert.equal(Number(recovered.headers["content-length"]), original.length);
  assert.equal(recovered.headers["content-disposition"], "inline");
  assert.equal(recovered.headers["x-content-type-options"], "nosniff");
  assert.equal(recovered.headers["cache-control"], "private, no-store");
});

test("API substitui a capa existente sem duplicar registros", async () => {
  const { token, bookId } = await createAccountAndBook();
  const first = await createPng("#52799c");
  const second = await createPng("#b96559");

  await request(app)
    .put(`/api/books/${bookId}/cover`)
    .set(auth(token))
    .set("Content-Type", "image/png")
    .send(first)
    .expect(200);
  await request(app)
    .put(`/api/books/${bookId}/cover`)
    .set(auth(token))
    .set("Content-Type", "image/png")
    .send(second)
    .expect(200);

  const count = await db.query(
    "SELECT COUNT(*)::int AS total FROM book_covers WHERE book_id = $1",
    [bookId],
  );
  assert.equal(readCount(count.rows), 1);

  const recovered = await request(app)
    .get(`/api/books/${bookId}/cover`)
    .set(auth(token))
    .buffer(true)
    .parse(binaryParser)
    .expect(200);
  assert.deepEqual(recovered.body, second);
});

test("rotas de capa exigem autenticacao", async () => {
  const { bookId } = await createAccountAndBook();
  await request(app).put(`/api/books/${bookId}/cover`).send(Buffer.from("x")).expect(401);
  await request(app).get(`/api/books/${bookId}/cover`).expect(401);
});

test("API impede que outra conta consulte ou substitua capa alheia", async () => {
  const owner = await createAccountAndBook();
  const other = await createAccountAndBook();
  const image = await createPng("#315b70");

  await request(app)
    .put(`/api/books/${owner.bookId}/cover`)
    .set(auth(owner.token))
    .set("Content-Type", "image/png")
    .send(image)
    .expect(200);

  await request(app)
    .get(`/api/books/${owner.bookId}/cover`)
    .set(auth(other.token))
    .expect(404);
  await request(app)
    .put(`/api/books/${owner.bookId}/cover`)
    .set(auth(other.token))
    .set("Content-Type", "image/png")
    .send(image)
    .expect(404);

  const count = await db.query(
    "SELECT COUNT(*)::int AS total FROM book_covers WHERE book_id = $1",
    [owner.bookId],
  );
  assert.equal(readCount(count.rows), 1);
});

test("API rejeita MIME incompatível e conteúdo que não é imagem", async () => {
  const { token, bookId } = await createAccountAndBook();
  const image = await createPng("#873f46");

  const mismatch = await request(app)
    .put(`/api/books/${bookId}/cover`)
    .set(auth(token))
    .set("Content-Type", "image/jpeg")
    .send(image)
    .expect(415);
  assert.equal(mismatch.body.error.code, "COVER_MIME_MISMATCH");

  const invalid = await request(app)
    .put(`/api/books/${bookId}/cover`)
    .set(auth(token))
    .set("Content-Type", "image/png")
    .send(Buffer.from("isto nao e uma imagem"))
    .expect(400);
  assert.equal(invalid.body.error.code, "INVALID_COVER");

  const count = await db.query(
    "SELECT COUNT(*)::int AS total FROM book_covers WHERE book_id = $1",
    [bookId],
  );
  assert.equal(readCount(count.rows), 0);
});

test("API rejeita upload acima de 5 MiB", async () => {
  const { token, bookId } = await createAccountAndBook();
  const oversized = Buffer.alloc(5 * 1024 * 1024 + 1, 0);

  const response = await request(app)
    .put(`/api/books/${bookId}/cover`)
    .set(auth(token))
    .set("Content-Type", "image/png")
    .send(oversized)
    .expect(413);

  assert.ok(response.body.error);
});

test("API diferencia livro sem capa de livro inexistente", async () => {
  const { token, bookId } = await createAccountAndBook();

  const noCover = await request(app)
    .get(`/api/books/${bookId}/cover`)
    .set(auth(token))
    .expect(404);
  assert.equal(noCover.body.error.code, "COVER_NOT_FOUND");

  const missingBook = await request(app)
    .get("/api/books/2147483647/cover")
    .set(auth(token))
    .expect(404);
  assert.equal(missingBook.body.error.code, "NOT_FOUND");
});
