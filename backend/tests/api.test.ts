import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import request from "supertest";
import { createApp } from "../src/app";
import type { Database, QueryResult } from "../src/db";
import { migrate } from "../src/migrate";
import { progress } from "@estante/shared";
import { tokenHash } from "../src/auth/security";

const db = new PGlite();
const database: Database = {
  async query(sql: string, values?: any[]): Promise<QueryResult> {
    if (values !== undefined) return (await db.query(sql, values)) as QueryResult;
    const result = await db.exec(sql);
    return (result.at(-1) as QueryResult | undefined) ?? { rows: [] };
  },
};

let failCatalog = false;
const app = createApp(database, {
  testing: true,
  catalogFetch: async () =>
    failCatalog
      ? new Response("{}", { status: 503 })
      : new Response(
          JSON.stringify({
            docs: [
              {
                title: "Livro encontrado",
                author_name: ["Autora"],
                publisher: ["Editora"],
                number_of_pages_median: 210,
                cover_i: 123,
                key: "/works/TEST",
              },
            ],
          }),
        ),
});

let token = "";
let secondToken = "";
const auth = (value = token) => ({ Authorization: `Bearer ${value}` });

before(async () => {
  await migrate(database);
});

after(async () => {
  await db.close();
});

test("API integrada ao schema definitivo", async (t) => {
  await t.test("saúde e autenticação obrigatória", async () => {
    await request(app).get("/api/health").expect(200);
    await request(app).get("/api/books").expect(401);
  });

  await t.test("validação e cadastro de duas contas", async () => {
    await request(app)
      .post("/api/auth/register")
      .send({ name: "A", email: "invalido", password: "123" })
      .expect(400);

    const first = await request(app)
      .post("/api/auth/register")
      .send({ name: "Anny", email: "ANNY@TESTE.COM", password: "Leitura123!" })
      .expect(201);
    token = first.body.token;
    assert.equal(first.body.user.email, "anny@teste.com");
    assert.equal(first.body.user.password_hash, undefined);
    assert.match(token, /^[a-f0-9]{64}$/);

    const duplicate = await request(app)
      .post("/api/auth/register")
      .send({ name: "Outra", email: "Anny@teste.com", password: "Leitura123!" })
      .expect(409);
    assert.equal(duplicate.body.error.code, "CONFLICT");

    const second = await request(app)
      .post("/api/auth/register")
      .send({ name: "Davi", email: "davi@teste.com", password: "Leitura123!" })
      .expect(201);
    secondToken = second.body.token;
  });

  await t.test("hash de senha e token não são armazenados em texto puro", async () => {
    const user = await db.query<{ password_hash: string }>(
      "SELECT password_hash FROM users WHERE lower(email) = $1",
      ["anny@teste.com"],
    );
    assert.notEqual(user.rows[0]?.password_hash, "Leitura123!");

    const session = await db.query<{ token_hash: string }>(
      "SELECT token_hash FROM sessions WHERE token_hash = $1",
      [tokenHash(token)],
    );
    assert.equal(session.rows.length, 1);
    assert.notEqual(session.rows[0]?.token_hash, token);
  });

  await t.test("perfil calcula páginas, nível e livros a partir do schema atual", async () => {
    const response = await request(app).get("/api/me").set(auth()).expect(200);
    assert.equal(response.body.level, 1);
    assert.equal(response.body.totalPages, 0);
    assert.equal(response.body.pagesToNext, 250);
    assert.equal(response.body.totalBooks, 0);
    assert.deepEqual(response.body.decorations, []);
  });

  await t.test("a personalização antiga por tema está desativada", async () => {
    const response = await request(app)
      .patch("/api/me/shelf")
      .set(auth())
      .send({ theme: "night", decorations: ["moon"] })
      .expect(410);
    assert.equal(response.body.error.code, "SHELF_EDITOR_NOT_AVAILABLE");
  });

  await t.test("busca externa Open Library normaliza resultado no contrato atual", async () => {
    const response = await request(app)
      .get("/api/catalog?q=Livro")
      .set(auth())
      .expect(200);
    assert.equal(response.body[0].title, "Livro encontrado");
    assert.equal(response.body[0].total_pages, 210);
    assert.equal(response.body[0].source_id, "/works/TEST");
  });

  await t.test("indisponibilidade do catálogo oferece cadastro manual", async () => {
    failCatalog = true;
    const response = await request(app)
      .get("/api/catalog?q=Outro")
      .set(auth())
      .expect(503);
    assert.match(response.body.error.message, /manualmente/);
    failCatalog = false;
  });

  await t.test("JSON inválido e corpo acima do limite são rejeitados", async () => {
    await request(app)
      .post("/api/books")
      .set(auth())
      .set("Content-Type", "application/json")
      .send("{bad")
      .expect(400);

    await request(app)
      .post("/api/books")
      .set(auth())
      .send({ title: "x".repeat(70_000) })
      .expect(413);
  });

  await t.test("CORS libera apenas origem configurada", async () => {
    const allowed = await request(app)
      .get("/api/me")
      .set(auth())
      .set("Origin", "http://localhost:5173");
    assert.equal(allowed.headers["access-control-allow-origin"], "http://localhost:5173");

    const denied = await request(app)
      .get("/api/me")
      .set(auth())
      .set("Origin", "https://evil.example");
    assert.equal(denied.headers["access-control-allow-origin"], undefined);
  });

  await t.test("sessão expirada e logout revogam acesso", async () => {
    await db.query(
      "UPDATE sessions SET expires_at = NOW() - INTERVAL '1 minute' WHERE token_hash = $1",
      [tokenHash(secondToken)],
    );
    await request(app).get("/api/me").set(auth(secondToken)).expect(401);

    await request(app).post("/api/auth/logout").set(auth()).expect(204);
    await request(app).get("/api/me").set(auth()).expect(401);
  });
});

test("fronteiras de nível continuam consistentes", () => {
  for (const [pages, level, next] of [
    [0, 1, 250],
    [249, 1, 1],
    [250, 2, 250],
    [499, 2, 1],
    [500, 3, 250],
    [2000, 9, 250],
  ]) {
    assert.equal(progress(pages).level, level);
    assert.equal(progress(pages).pagesToNext, next);
  }
});
