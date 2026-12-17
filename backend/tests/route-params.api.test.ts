import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import request from "supertest";
import { createApp } from "../src/app";
import type { Database, QueryResult } from "../src/db";
import { migrate } from "../src/migrate";

const db = new PGlite();
const database: Database = {
  async query(sql: string, values?: any[]): Promise<QueryResult> {
    if (values !== undefined) {
      return (await db.query(sql, values)) as QueryResult;
    }

    const result = await db.exec(sql);
    return (result.at(-1) as QueryResult | undefined) ?? { rows: [] };
  },
};

const app = createApp(database, { testing: true });
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

let token = "";
let bookId = 0;

before(async () => {
  await migrate(database);

  const account = await request(app)
    .post("/api/auth/register")
    .send({
      name: "Leitora de validação de rotas",
      email: "route-params-api@example.test",
      password: "Leitura123!",
    })
    .expect(201);

  token = account.body.token as string;

  const book = await request(app)
    .post("/api/books")
    .set(auth(token))
    .send({ title: "Livro para validar parâmetros de rota" })
    .expect(201);

  bookId = Number(book.body.id);
  assert.ok(Number.isSafeInteger(bookId) && bookId > 0);
});

after(async () => {
  await db.close();
});

test("rotas protegidas rejeitam IDs inválidos com o mesmo contrato HTTP", async (t) => {
  await t.test("livros rejeitam ID inválido", async () => {
    const response = await request(app)
      .get("/api/books/nao-e-um-id")
      .set(auth(token))
      .expect(400);

    assert.equal(response.body.error.code, "INVALID_ID");
  });

  await t.test("rotas aninhadas de livros validam também o ID do recurso filho", async () => {
    const response = await request(app)
      .patch(`/api/books/${bookId}/quotes/nao-e-um-id`)
      .set(auth(token))
      .send({ text: "Citação de teste" })
      .expect(400);

    assert.equal(response.body.error.code, "INVALID_ID");
  });

  await t.test("capas rejeitam IDs inválidos no upload, na importação e na recuperação", async () => {
    const getResponse = await request(app)
      .get("/api/books/nao-e-um-id/cover")
      .set(auth(token))
      .expect(400);
    assert.equal(getResponse.body.error.code, "INVALID_ID");

    const importResponse = await request(app)
      .post("/api/books/nao-e-um-id/cover/import")
      .set(auth(token))
      .expect(400);
    assert.equal(importResponse.body.error.code, "INVALID_ID");

    const uploadResponse = await request(app)
      .put("/api/books/nao-e-um-id/cover")
      .set(auth(token))
      .set("Content-Type", "image/png")
      .send(Buffer.from("conteudo irrelevante para validar o ID"))
      .expect(400);
    assert.equal(uploadResponse.body.error.code, "INVALID_ID");
  });

  await t.test("decorações rejeitam IDs inválidos de prateleira e de posicionamento", async () => {
    const shelfResponse = await request(app)
      .post("/api/me/shelves/nao-e-um-id/decorations")
      .set(auth(token))
      .send({ decoration_key: "suculenta", position_start: 1 })
      .expect(400);
    assert.equal(shelfResponse.body.error.code, "INVALID_ID");

    const decorationResponse = await request(app)
      .delete("/api/me/decorations/nao-e-um-id")
      .set(auth(token))
      .expect(400);
    assert.equal(decorationResponse.body.error.code, "INVALID_ID");
  });

  await t.test("prateleiras rejeitam ID inválido", async () => {
    const response = await request(app)
      .delete("/api/me/shelves/nao-e-um-id")
      .set(auth(token))
      .expect(400);

    assert.equal(response.body.error.code, "INVALID_ID");
  });

  await t.test("IDs com zero à esquerda não são aceitos como identificadores canônicos", async () => {
    const response = await request(app)
      .get("/api/books/0" + bookId)
      .set(auth(token))
      .expect(400);

    assert.equal(response.body.error.code, "INVALID_ID");
  });
});
