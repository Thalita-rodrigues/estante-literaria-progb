import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import request from "supertest";
import { createApp } from "../src/app";
import type { Database, QueryResult } from "../src/db";
import { migrate } from "../src/migrate";
import { tokenHash } from "../src/auth/security";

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

const app = createApp(database, { testing: true });

before(async () => {
  await migrate(database);
});

after(async () => {
  await db.close();
});

test("autenticação transacional no schema definitivo", async (t) => {
  let registrationToken = "";

  await t.test("cadastro inválido não cria usuário nem prateleira", async () => {
    await request(app)
      .post("/api/auth/register")
      .send({ name: "A", email: "email-invalido", password: "123" })
      .expect(400);

    const users = await db.query<{ total: number }>("SELECT COUNT(*)::int AS total FROM users");
    const shelves = await db.query<{ total: number }>("SELECT COUNT(*)::int AS total FROM shelves");
    assert.equal(Number(users.rows[0]?.total), 0);
    assert.equal(Number(shelves.rows[0]?.total), 0);
  });

  await t.test("falha ao criar primeira prateleira reverte cadastro e sessão", async () => {
    await db.exec(`
      CREATE OR REPLACE FUNCTION reject_shelf_creation()
      RETURNS TRIGGER LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'Falha simulada na criação da primeira prateleira';
      END;
      $$;
      CREATE TRIGGER reject_shelf_creation_trigger
      BEFORE INSERT ON shelves
      FOR EACH ROW EXECUTE FUNCTION reject_shelf_creation();
    `);

    const response = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Conta para rollback",
        email: "rollback@example.com",
        password: "Leitura123!",
      });

    assert.equal(response.status, 500);

    const users = await db.query<{ total: number }>("SELECT COUNT(*)::int AS total FROM users");
    const shelves = await db.query<{ total: number }>("SELECT COUNT(*)::int AS total FROM shelves");
    const sessions = await db.query<{ total: number }>("SELECT COUNT(*)::int AS total FROM sessions");
    assert.equal(Number(users.rows[0]?.total), 0);
    assert.equal(Number(shelves.rows[0]?.total), 0);
    assert.equal(Number(sessions.rows[0]?.total), 0);

    await db.exec(`
      DROP TRIGGER reject_shelf_creation_trigger ON shelves;
      DROP FUNCTION reject_shelf_creation();
    `);
  });

  await t.test("cadastro cria usuário, primeira prateleira e sessão juntos", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Leitora de teste",
        email: "LEITORA@EXAMPLE.COM",
        password: "Leitura123!",
      })
      .expect(201);

    registrationToken = response.body.token;
    assert.match(registrationToken, /^[a-f0-9]{64}$/);
    assert.equal(response.body.user.name, "Leitora de teste");
    assert.equal(response.body.user.email, "leitora@example.com");
    assert.ok(Number(response.body.user.id) > 0);
    assert.equal(response.body.user.password_hash, undefined);

    const users = await db.query<{ id: number; name: string; email: string; password_hash: string }>(
      "SELECT id, name, email, password_hash FROM users",
    );
    const shelves = await db.query<{ id: number; user_id: number; shelf_order: number }>(
      "SELECT id, user_id, shelf_order FROM shelves",
    );
    const sessions = await db.query<{ token_hash: string; user_id: number; expires_at: string }>(
      "SELECT token_hash, user_id, expires_at FROM sessions",
    );

    assert.equal(users.rows.length, 1);
    assert.notEqual(users.rows[0]?.password_hash, "Leitura123!");
    assert.equal(shelves.rows.length, 1);
    assert.equal(
    Number(shelves.rows[0]?.user_id),
    Number(response.body.user.id),
);
    assert.equal(Number(shelves.rows[0]?.shelf_order), 1);
    assert.equal(sessions.rows.length, 1);
    assert.equal(sessions.rows[0]?.token_hash, tokenHash(registrationToken));
    assert.notEqual(sessions.rows[0]?.token_hash, registrationToken);
  });

  await t.test("e-mail duplicado sem diferenciar maiúsculas retorna conflito", async () => {
    await request(app)
      .post("/api/auth/register")
      .send({
        name: "Outra conta",
        email: "Leitora@Example.com",
        password: "Leitura123!",
      })
      .expect(409);

    const users = await db.query<{ total: number }>("SELECT COUNT(*)::int AS total FROM users");
    const shelves = await db.query<{ total: number }>("SELECT COUNT(*)::int AS total FROM shelves");
    assert.equal(Number(users.rows[0]?.total), 1);
    assert.equal(Number(shelves.rows[0]?.total), 1);
  });

  await t.test("login inválido não cria sessão", async () => {
    const before = await db.query<{ total: number }>("SELECT COUNT(*)::int AS total FROM sessions");

    await request(app)
      .post("/api/auth/login")
      .send({ email: "leitora@example.com", password: "SenhaErrada123!" })
      .expect(401);

    const after = await db.query<{ total: number }>("SELECT COUNT(*)::int AS total FROM sessions");
    assert.equal(Number(after.rows[0]?.total), Number(before.rows[0]?.total));
  });

  await t.test("login válido cria outra sessão com token não armazenado em texto puro", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .send({ email: "LEITORA@EXAMPLE.COM", password: "Leitura123!" })
      .expect(200);

    const loginToken = response.body.token as string;
    assert.match(loginToken, /^[a-f0-9]{64}$/);
    assert.notEqual(loginToken, registrationToken);

    const session = await db.query<{ token_hash: string }>(
      "SELECT token_hash FROM sessions WHERE token_hash = $1",
      [tokenHash(loginToken)],
    );
    assert.equal(session.rows.length, 1);
    assert.notEqual(session.rows[0]?.token_hash, loginToken);
  });

  await t.test("logout revoga a sessão e impede reutilização", async () => {
    await request(app)
      .post("/api/auth/logout")
      .set("Authorization", `Bearer ${registrationToken}`)
      .expect(204);

    await request(app)
      .post("/api/auth/logout")
      .set("Authorization", `Bearer ${registrationToken}`)
      .expect(401);

    const session = await db.query<{ total: number }>(
      "SELECT COUNT(*)::int AS total FROM sessions WHERE token_hash = $1",
      [tokenHash(registrationToken)],
    );
    assert.equal(Number(session.rows[0]?.total), 0);
  });
});
