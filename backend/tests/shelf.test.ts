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

async function register(email: string) {
  const response = await request(app)
    .post("/api/auth/register")
    .send({ name: "Leitora de teste", email, password: "Leitura123!" })
    .expect(201);
  return {
    token: response.body.token as string,
    userId: Number(response.body.user.id),
  };
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function createFixtureDecoration(userId: number, shelfId: number): Promise<number> {
  await db.query(
    `INSERT INTO user_unlocked_decorations (user_id, decoration_key)
     VALUES ($1, 'fixture-decoration')`,
    [userId],
  );
  const result = await db.query(
    `INSERT INTO shelf_decorations (user_id, shelf_id, decoration_key, position_start)
     VALUES ($1, $2, 'fixture-decoration', 3)
     RETURNING id`,
    [userId, shelfId],
  );
  const decorationId = Number((result.rows[0] as { id: number } | undefined)?.id);
  assert.ok(Number.isSafeInteger(decorationId) && decorationId > 0);
  return decorationId;
}

before(async () => {
  await migrate(database);
});

after(async () => {
  await db.close();
});

test("estante física: prateleiras, posições, capacidade e propriedade", async (t) => {
  await t.test("rotas da estante exigem autenticação", async () => {
    await request(app).get("/api/me/shelves").expect(401);
    await request(app).post("/api/me/shelves").expect(401);
    await request(app).put("/api/me/shelf-layout").send({ shelves: [] }).expect(401);
  });

  const owner = await register("shelf-owner@example.test");
  let firstShelfId = 0;
  let secondShelfId = 0;
  let firstBookId = 0;
  let secondBookId = 0;

  await t.test("cadastro já possui a primeira prateleira e listagem retorna o layout", async () => {
    const response = await request(app)
      .get("/api/me/shelves")
      .set(auth(owner.token))
      .expect(200);

    assert.equal(response.body.shelves.length, 1);
    assert.equal(Number(response.body.shelves[0].shelf_order), 1);
    assert.deepEqual(response.body.shelves[0].books, []);
    assert.deepEqual(response.body.shelves[0].decorations, []);
    firstShelfId = Number(response.body.shelves[0].id);
    assert.ok(firstShelfId > 0);
  });

  await t.test("prateleiras adicionais são criadas somente por ação explícita", async () => {
    const created = await request(app)
      .post("/api/me/shelves")
      .set(auth(owner.token))
      .expect(201);

    assert.equal(Number(created.body.shelf_order), 2);
    secondShelfId = Number(created.body.id);
    assert.ok(secondShelfId > 0);

    const list = await request(app)
      .get("/api/me/shelves")
      .set(auth(owner.token))
      .expect(200);
    assert.deepEqual(
      list.body.shelves.map((shelf: { shelf_order: number }) => Number(shelf.shelf_order)),
      [1, 2],
    );
  });

  await t.test("salvamento completo permite trocar posições e transferir livros", async () => {
    const first = await request(app)
      .post("/api/books")
      .set(auth(owner.token))
      .send({ title: "Primeiro livro da estante" })
      .expect(201);
    const second = await request(app)
      .post("/api/books")
      .set(auth(owner.token))
      .send({ title: "Segundo livro da estante" })
      .expect(201);

    firstBookId = Number(first.body.id);
    secondBookId = Number(second.body.id);
    assert.equal(Number(first.body.shelf_position), 1);
    assert.equal(Number(second.body.shelf_position), 2);

    const swapped = await request(app)
      .put("/api/me/shelf-layout")
      .set(auth(owner.token))
      .send({
        shelves: [
          {
            id: firstShelfId,
            books: [
              { id: firstBookId, position: 2 },
              { id: secondBookId, position: 1 },
            ],
            decorations: [],
          },
          { id: secondShelfId, books: [], decorations: [] },
        ],
      })
      .expect(200);

    const firstShelf = swapped.body.shelves.find(
      (shelf: { id: number }) => Number(shelf.id) === firstShelfId,
    );
    assert.deepEqual(
      firstShelf.books.map((book: { id: number; shelf_position: number }) => [
        Number(book.id),
        Number(book.shelf_position),
      ]),
      [
        [secondBookId, 1],
        [firstBookId, 2],
      ],
    );

    const moved = await request(app)
      .put("/api/me/shelf-layout")
      .set(auth(owner.token))
      .send({
        shelves: [
          {
            id: firstShelfId,
            books: [{ id: secondBookId, position: 1 }],
            decorations: [],
          },
          {
            id: secondShelfId,
            books: [{ id: firstBookId, position: 1 }],
            decorations: [],
          },
        ],
      })
      .expect(200);

    const secondShelf = moved.body.shelves.find(
      (shelf: { id: number }) => Number(shelf.id) === secondShelfId,
    );
    assert.equal(secondShelf.books.length, 1);
    assert.equal(Number(secondShelf.books[0].id), firstBookId);
    assert.equal(Number(secondShelf.books[0].shelf_position), 1);
  });

  await t.test("layout incompleto é rejeitado sem remover itens", async () => {
    await request(app)
      .put("/api/me/shelf-layout")
      .set(auth(owner.token))
      .send({
        shelves: [
          { id: firstShelfId, books: [], decorations: [] },
          { id: secondShelfId, books: [], decorations: [] },
        ],
      })
      .expect(400);

    const list = await request(app)
      .get("/api/me/shelves")
      .set(auth(owner.token))
      .expect(200);
    const shelf = list.body.shelves.find(
      (item: { id: number }) => Number(item.id) === secondShelfId,
    );
    assert.equal(Number(shelf.books[0].id), firstBookId);
  });

  let decorationId = 0;
  await t.test("layout rejeita sobreposição entre livro e decoração", async () => {
    decorationId = await createFixtureDecoration(owner.userId, secondShelfId);

    const conflict = await request(app)
      .put("/api/me/shelf-layout")
      .set(auth(owner.token))
      .send({
        shelves: [
          {
            id: firstShelfId,
            books: [{ id: secondBookId, position: 1 }],
            decorations: [],
          },
          {
            id: secondShelfId,
            books: [{ id: firstBookId, position: 3 }],
            decorations: [{ id: decorationId, position_start: 3 }],
          },
        ],
      })
      .expect(400);

    assert.equal(conflict.body.error.code, "SHELF_LAYOUT_OVERLAP");

    const list = await request(app)
      .get("/api/me/shelves")
      .set(auth(owner.token))
      .expect(200);
    const shelf = list.body.shelves.find(
      (item: { id: number }) => Number(item.id) === secondShelfId,
    );
    assert.equal(Number(shelf.books[0].shelf_position), 1);
    assert.equal(Number(shelf.decorations[0].position_start), 3);
  });

  await t.test("a capacidade ocupada total é validada antes de persistir", async () => {
    // Isola os livros de preparação em outra conta para não contaminar os
    // cenários seguintes, que verificam o layout e a exclusão das prateleiras.
    const capacityOwner = await register("shelf-capacity@example.test");
    const initialShelves = await request(app)
      .get("/api/me/shelves")
      .set(auth(capacityOwner.token))
      .expect(200);
    const capacityShelfId = Number(initialShelves.body.shelves[0].id);

    const createdShelf = await request(app)
      .post("/api/me/shelves")
      .set(auth(capacityOwner.token))
      .expect(201);
    const decorationShelfId = Number(createdShelf.body.id);

    const capacityBookIds: number[] = [];
    for (let index = 0; index < 12; index += 1) {
      const created = await request(app)
        .post("/api/books")
        .set(auth(capacityOwner.token))
        .send({ title: `Livro para teste isolado de capacidade ${index + 1}` })
        .expect(201);
      const bookId = Number(created.body.id);
      assert.ok(Number.isSafeInteger(bookId) && bookId > 0);
      capacityBookIds.push(bookId);
    }

    const capacityDecorationId = await createFixtureDecoration(
      capacityOwner.userId,
      decorationShelfId,
    );

    const response = await request(app)
      .put("/api/me/shelf-layout")
      .set(auth(capacityOwner.token))
      .send({
        shelves: [
          {
            id: capacityShelfId,
            books: capacityBookIds.map((id, index) => ({
              id,
              position: index + 1,
            })),
            decorations: [{ id: capacityDecorationId, position_start: 12 }],
          },
          { id: decorationShelfId, books: [], decorations: [] },
        ],
      })
      .expect(400);

    assert.equal(response.body.error.code, "SHELF_CAPACITY_EXCEEDED");

    // A tentativa inválida não pode persistir a transferência da decoração.
    const afterFailure = await request(app)
      .get("/api/me/shelves")
      .set(auth(capacityOwner.token))
      .expect(200);
    const persistedDecorationShelf = afterFailure.body.shelves.find(
      (shelf: { id: number }) => Number(shelf.id) === decorationShelfId,
    );
    assert.equal(persistedDecorationShelf.decorations.length, 1);
    assert.equal(
      Number(persistedDecorationShelf.decorations[0].id),
      capacityDecorationId,
    );
    assert.equal(
      afterFailure.body.shelves.find(
        (shelf: { id: number }) => Number(shelf.id) === capacityShelfId,
      ).decorations.length,
      0,
    );
  });

  await t.test("prateleira ocupada não pode ser excluída", async () => {
    const response = await request(app)
      .delete(`/api/me/shelves/${secondShelfId}`)
      .set(auth(owner.token))
      .expect(409);
    assert.equal(response.body.error.code, "SHELF_NOT_EMPTY");
  });

  await t.test("outra conta não pode consultar ou excluir prateleiras alheias", async () => {
    const other = await register("shelf-other@example.test");
    await request(app).get("/api/me/shelves").set(auth(other.token)).expect(200);
    await request(app)
      .delete(`/api/me/shelves/${firstShelfId}`)
      .set(auth(other.token))
      .expect(404);
  });

  await t.test("prateleira vazia pode ser excluída", async () => {
    await request(app)
      .put("/api/me/shelf-layout")
      .set(auth(owner.token))
      .send({
        shelves: [
          { id: firstShelfId, books: [], decorations: [] },
          {
            id: secondShelfId,
            books: [
              { id: firstBookId, position: 1 },
              { id: secondBookId, position: 5 },
            ],
            decorations: [{ id: decorationId, position_start: 3 }],
          },
        ],
      })
      .expect(200);

    await request(app)
      .delete(`/api/me/shelves/${firstShelfId}`)
      .set(auth(owner.token))
      .expect(204);

    const list = await request(app)
      .get("/api/me/shelves")
      .set(auth(owner.token))
      .expect(200);
    assert.equal(
      list.body.shelves.some((shelf: { id: number }) => Number(shelf.id) === firstShelfId),
      false,
    );
  });
});
