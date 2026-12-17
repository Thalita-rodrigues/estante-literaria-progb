import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import request from "supertest";
import { DECORATIONS, PAGES_PER_LEVEL } from "@estante/shared";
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
let accountCounter = 0;

async function register() {
  accountCounter += 1;
  const response = await request(app)
    .post("/api/auth/register")
    .send({
      name: "Leitora de decoração",
      email: `decorations-${accountCounter}@example.test`,
      password: "Leitura123!",
    })
    .expect(201);
  const token = response.body.token as string;
  const shelves = await request(app)
    .get("/api/me/shelves")
    .set(auth(token))
    .expect(200);
  return {
    token,
    userId: Number(response.body.user.id),
    shelfId: Number(shelves.body.shelves[0].id),
  };
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

before(async () => {
  await migrate(database);
});

after(async () => {
  await db.close();
});

test("catálogo compartilhado e recompensas por progressão", async (t) => {
  const owner = await register();

  await t.test("catálogo tem as 18 decorações aprovadas, nomes, níveis e assets", async () => {
    const response = await request(app)
      .get("/api/decorations")
      .set(auth(owner.token))
      .expect(200);

    assert.equal(response.body.decorations.length, 18);
    assert.deepEqual(
      response.body.decorations.map((item: { id: string; level: number }) => [item.id, item.level]),
      DECORATIONS.map((item) => [item.id, item.level]),
    );
    assert.equal(response.body.decorations[3].name, "Gatinho");
    assert.equal(response.body.decorations[3].asset, "unlockable-gatinho-tricolor-dormindo.webp");
    assert.equal(response.body.decorations[3].slotSize, 2);
    assert.equal(response.body.decorations[4].slotSize, 2);
    assert.equal(response.body.decorations[5].slotSize, 2);
    assert.deepEqual(
      response.body.decorations.filter((item: { slotSize: number }) => item.slotSize === 2).map((item: { id: string }) => item.id),
      ["gatinho", "flores-campo", "luminaria"],
    );
    assert.equal(response.body.decorations[0].slotSize, 1);
    const visualConfigFromApi = response.body.decorations.map(
      (item: { id: string; displayWidth: number; shelfOffsetY: number }) => ({
        id: item.id,
        displayWidth: item.displayWidth,
        shelfOffsetY: item.shelfOffsetY,
      }),
    );
    const expectedVisualConfig = DECORATIONS.map((item) => ({
      id: item.id,
      displayWidth: item.displayWidth,
      shelfOffsetY: item.shelfOffsetY,
    }));

    // A API deve transmitir a configuração visual centralizada em shared/DECORATIONS.
    // Os valores podem ser calibrados sem duplicar números neste teste.
    assert.deepEqual(visualConfigFromApi, expectedVisualConfig);
    assert.ok(
      response.body.decorations.every(
        (item: { displayWidth: number; shelfOffsetY: number }) =>
          Number.isFinite(item.displayWidth) && item.displayWidth > 0 && Number.isFinite(item.shelfOffsetY),
      ),
      "todas as decorações devem ter largura positiva e deslocamento vertical finito",
    );
    const necklace = response.body.decorations.find((item: { id: string }) => item.id === "colar-pingente-azul");
    assert.equal(necklace.displayWidth, 68);
    assert.equal(necklace.hangsOverFrontEdge, true);
    assert.equal(response.body.decorations[7].name, "Lua dourada");
    assert.equal(response.body.decorations[8].name, "Poção dourada");
    assert.equal(response.body.decorations[8].level, 10);
    assert.equal(response.body.decorations[9].name, "Lampião antigo");
    assert.equal(response.body.decorations[9].level, 11);
    assert.equal(response.body.decorations[13].name, "Pena e tinteiro");
    assert.equal(response.body.decorations[14].name, "Cesta de cartas");
    assert.equal(response.body.decorations[17].name, "Caixa musical bailarina");
    assert.equal(response.body.decorations[17].level, 19);
  });

  await t.test("cadastro concede o primeiro desbloqueio e apresenta a próxima recompensa", async () => {
    const response = await request(app)
      .get("/api/decorations")
      .set(auth(owner.token))
      .expect(200);

    assert.equal(response.body.level, 1);
    assert.equal(response.body.totalPages, 0);
    assert.equal(response.body.decorations[0].id, "suculenta");
    assert.equal(response.body.decorations[0].unlocked, true);
    assert.equal(response.body.decorations[0].availableToPlace, true);
    assert.equal(response.body.decorations[1].unlocked, false);
    const nextDecoration = DECORATIONS.find((item) => item.id === "xicara-cha");
    assert.ok(nextDecoration, "a xícara deve existir no catálogo compartilhado");

    assert.deepEqual(
      {
        id: response.body.nextUnlock.id,
        level: response.body.nextUnlock.level,
        pagesToUnlock: response.body.nextUnlock.pagesToUnlock,
        shelfOffsetY: response.body.nextUnlock.shelfOffsetY,
      },
      {
        id: "xicara-cha",
        level: 2,
        pagesToUnlock: PAGES_PER_LEVEL,
        shelfOffsetY: nextDecoration.shelfOffsetY,
      },
    );
  });

  await t.test("atualizar páginas concede recompensas e revoga itens acima do nível quando o nível cai", async () => {
    const created = await request(app)
      .post("/api/books")
      .set(auth(owner.token))
      .send({ title: "Livro de progressão", total_pages: 3000, pages_read: 249 })
      .expect(201);
    const bookId = Number(created.body.id);

    let catalog = await request(app)
      .get("/api/decorations")
      .set(auth(owner.token))
      .expect(200);
    assert.equal(catalog.body.level, 1);
    assert.equal(catalog.body.decorations.find((item: { id: string }) => item.id === "xicara-cha").unlocked, false);

    await request(app)
      .patch(`/api/books/${bookId}`)
      .set(auth(owner.token))
      .send({ pages_read: 250 })
      .expect(200);

    catalog = await request(app)
      .get("/api/decorations")
      .set(auth(owner.token))
      .expect(200);
    assert.equal(catalog.body.level, 2);
    assert.equal(catalog.body.decorations.find((item: { id: string }) => item.id === "xicara-cha").unlocked, true);
    assert.equal(catalog.body.nextUnlock.id, "vela-ambar");

    await request(app)
      .patch(`/api/books/${bookId}`)
      .set(auth(owner.token))
      .send({ pages_read: 2250 })
      .expect(200);

    catalog = await request(app)
      .get("/api/decorations")
      .set(auth(owner.token))
      .expect(200);
    assert.equal(catalog.body.level, 10);
    assert.equal(catalog.body.decorations.find((item: { id: string }) => item.id === "pocao-dourada").unlocked, true);
    assert.equal(catalog.body.decorations.find((item: { id: string }) => item.id === "lampiao-antigo").unlocked, false);
    assert.equal(catalog.body.nextUnlock.id, "lampiao-antigo");

    // Reenviar o mesmo progresso não duplica linhas de desbloqueio.
    await request(app)
      .patch(`/api/books/${bookId}`)
      .set(auth(owner.token))
      .send({ pages_read: 2250 })
      .expect(200);
    const unlockCount = await db.query(
      "SELECT COUNT(*)::int AS total FROM user_unlocked_decorations WHERE user_id = $1",
      [owner.userId],
    );
    assert.equal(Number((unlockCount.rows[0] as { total: number }).total), 9);

    // Posiciona uma decoração de nível 10 para validar a revogação imediata
    // quando a edição das páginas faz o nível cair.
    await request(app)
      .post(`/api/me/shelves/${owner.shelfId}/decorations`)
      .set(auth(owner.token))
      .send({ decoration_key: "pocao-dourada", position_start: 5 })
      .expect(201);

    await request(app)
      .patch(`/api/books/${bookId}`)
      .set(auth(owner.token))
      .send({ pages_read: 0 })
      .expect(200);

    catalog = await request(app)
      .get("/api/decorations")
      .set(auth(owner.token))
      .expect(200);
    assert.equal(catalog.body.level, 1);
    assert.equal(catalog.body.decorations.find((item: { id: string }) => item.id === "pocao-dourada").unlocked, false);
    assert.equal(catalog.body.decorations.find((item: { id: string }) => item.id === "suculenta").unlocked, true);

    let shelvesAfterDrop = await request(app)
      .get("/api/me/shelves")
      .set(auth(owner.token))
      .expect(200);
    assert.deepEqual(shelvesAfterDrop.body.shelves[0].decorations, []);

    // A exclusão de uma leitura também precisa recalcular o nível e remover
    // qualquer recompensa que tenha deixado de ser elegível.
    const secondBook = await request(app)
      .post("/api/books")
      .set(auth(owner.token))
      .send({ title: "Livro removido para testar revogação", total_pages: 3000, pages_read: 2250 })
      .expect(201);
    await request(app)
      .post(`/api/me/shelves/${owner.shelfId}/decorations`)
      .set(auth(owner.token))
      .send({ decoration_key: "pocao-dourada", position_start: 5 })
      .expect(201);

    await request(app)
      .delete(`/api/books/${Number(secondBook.body.id)}`)
      .set(auth(owner.token))
      .expect(204);

    catalog = await request(app)
      .get("/api/decorations")
      .set(auth(owner.token))
      .expect(200);
    assert.equal(catalog.body.level, 1);
    assert.equal(catalog.body.decorations.find((item: { id: string }) => item.id === "pocao-dourada").unlocked, false);

    shelvesAfterDrop = await request(app)
      .get("/api/me/shelves")
      .set(auth(owner.token))
      .expect(200);
    assert.deepEqual(shelvesAfterDrop.body.shelves[0].decorations, []);
  });
});

test("posicionamento, remoção e integridade das decorações", async (t) => {
  const owner = await register();
  const other = await register();

  await t.test("não permite posicionar item bloqueado ou chave inexistente", async () => {
    const locked = await request(app)
      .post(`/api/me/shelves/${owner.shelfId}/decorations`)
      .set(auth(owner.token))
      .send({ decoration_key: "pocao-dourada", position_start: 1 })
      .expect(403);
    assert.equal(locked.body.error.code, "DECORATION_LOCKED");

    const missing = await request(app)
      .post(`/api/me/shelves/${owner.shelfId}/decorations`)
      .set(auth(owner.token))
      .send({ decoration_key: "item-que-nao-existe", position_start: 1 })
      .expect(404);
    assert.equal(missing.body.error.code, "DECORATION_NOT_FOUND");
  });

  let placementId = 0;
  await t.test("posiciona uma decoração desbloqueada e atualiza o estado do catálogo", async () => {
    const created = await request(app)
      .post(`/api/me/shelves/${owner.shelfId}/decorations`)
      .set(auth(owner.token))
      .send({ decoration_key: "suculenta", position_start: 2 })
      .expect(201);
    placementId = Number(created.body.id);
    assert.equal(created.body.decoration_key, "suculenta");
    assert.equal(Number(created.body.position_start), 2);

    const catalog = await request(app)
      .get("/api/decorations")
      .set(auth(owner.token))
      .expect(200);
    const item = catalog.body.decorations.find((decoration: { id: string }) => decoration.id === "suculenta");
    assert.equal(item.unlocked, true);
    assert.equal(item.placed, true);
    assert.equal(item.placedCount, 1);
    assert.equal(item.availableToPlace, false);

    const duplicate = await request(app)
      .post(`/api/me/shelves/${owner.shelfId}/decorations`)
      .set(auth(owner.token))
      .send({ decoration_key: "suculenta", position_start: 5 })
      .expect(409);
    assert.equal(duplicate.body.error.code, "DECORATION_ALREADY_PLACED");
  });

  await t.test("outra conta não pode posicionar em prateleira alheia nem retirar decoração alheia", async () => {
    await request(app)
      .post(`/api/me/shelves/${owner.shelfId}/decorations`)
      .set(auth(other.token))
      .send({ decoration_key: "suculenta", position_start: 1 })
      .expect(404);

    await request(app)
      .delete(`/api/me/decorations/${placementId}`)
      .set(auth(other.token))
      .expect(404);
  });

  await t.test("retirar da estante preserva o desbloqueio e devolve o item ao inventário disponível", async () => {
    await request(app)
      .delete(`/api/me/decorations/${placementId}`)
      .set(auth(owner.token))
      .expect(204);

    const catalog = await request(app)
      .get("/api/decorations")
      .set(auth(owner.token))
      .expect(200);
    const item = catalog.body.decorations.find((decoration: { id: string }) => decoration.id === "suculenta");
    assert.equal(item.unlocked, true);
    assert.equal(item.placed, false);
    assert.equal(item.availableToPlace, true);

    const unlock = await db.query(
      "SELECT 1 FROM user_unlocked_decorations WHERE user_id = $1 AND decoration_key = 'suculenta'",
      [owner.userId],
    );
    assert.equal(unlock.rows.length, 1);
  });
});

test("posicionamento respeita unidades físicas e não move livros automaticamente", async () => {
  const owner = await register();
  const progressBook = await request(app)
    .post("/api/books")
    .set(auth(owner.token))
    .send({ title: "Livro para desbloquear decorações", total_pages: 750, pages_read: 750 })
    .expect(201);
  assert.ok(progressBook.body.id);

  const overflowShelf = await request(app)
    .post("/api/me/shelves")
    .set(auth(owner.token))
    .expect(201);

  // Explicitly move the progress book to another shelf before placing decor.
  // The backend never moves books automatically to make room for decorations.
  await request(app)
    .put("/api/me/shelf-layout")
    .set(auth(owner.token))
    .send({
      shelves: [
        { id: owner.shelfId, books: [], decorations: [] },
        {
          id: Number(overflowShelf.body.id),
          books: [{ id: Number(progressBook.body.id), position: 1 }],
          decorations: [],
        },
      ],
    })
    .expect(200);

  await request(app)
    .post(`/api/me/shelves/${owner.shelfId}/decorations`)
    .set(auth(owner.token))
    .send({ decoration_key: "suculenta", position_start: 1 })
    .expect(201);

  const overlap = await request(app)
    .post(`/api/me/shelves/${owner.shelfId}/decorations`)
    .set(auth(owner.token))
    .send({ decoration_key: "xicara-cha", position_start: 1 })
    .expect(409);
  assert.equal(overlap.body.error.code, "SHELF_LAYOUT_OVERLAP");

  await request(app)
    .post(`/api/me/shelves/${owner.shelfId}/decorations`)
    .set(auth(owner.token))
    .send({ decoration_key: "xicara-cha", position_start: 2 })
    .expect(201);

  // Decorações de 2 espaços (gatinho) não podem começar no slot 12.
  await request(app)
    .post(`/api/me/shelves/${owner.shelfId}/decorations`)
    .set(auth(owner.token))
    .send({ decoration_key: "gatinho", position_start: 12 })
    .expect(409);

  for (let index = 1; index <= 10; index += 1) {
    await request(app)
      .post("/api/books")
      .set(auth(owner.token))
      .send({ title: `Livro ${index} depois das decorações`, total_pages: 100, pages_read: 0 })
      .expect(201);
  }

  const before = await request(app)
    .get("/api/me/shelves")
    .set(auth(owner.token))
    .expect(200);
  assert.deepEqual(
    before.body.shelves[0].books.map((book: { shelf_position: number }) => Number(book.shelf_position)),
    [3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  );

  const capacity = await request(app)
    .post(`/api/me/shelves/${owner.shelfId}/decorations`)
    .set(auth(owner.token))
    .send({ decoration_key: "vela-ambar", position_start: 5 })
    .expect(409);
  assert.equal(capacity.body.error.code, "SHELF_CAPACITY_EXCEEDED");

  const after = await request(app)
    .get("/api/me/shelves")
    .set(auth(owner.token))
    .expect(200);
  assert.deepEqual(
    after.body.shelves[0].books.map((book: { id: number; shelf_position: number }) => [
      Number(book.id),
      Number(book.shelf_position),
    ]),
    before.body.shelves[0].books.map((book: { id: number; shelf_position: number }) => [
      Number(book.id),
      Number(book.shelf_position),
    ]),
  );
});

test("capacidade ponderada aceita exatamente dez livros e uma decoração de dois espaços", async () => {
  const owner = await register();

  // A primeira leitura libera a luminária (nível 6); os dez livros ocupam
  // dez unidades físicas e a decoração deve caber nas duas unidades finais.
  await request(app)
    .post("/api/books")
    .set(auth(owner.token))
    .send({ title: "Livro que libera a luminária", total_pages: 1500, pages_read: 1500 })
    .expect(201);

  for (let index = 1; index <= 9; index += 1) {
    await request(app)
      .post("/api/books")
      .set(auth(owner.token))
      .send({ title: `Livro da capacidade ${index}`, total_pages: 100, pages_read: 0 })
      .expect(201);
  }

  const beforeDecoration = await request(app)
    .get("/api/me/shelves")
    .set(auth(owner.token))
    .expect(200);
  assert.equal(beforeDecoration.body.shelves[0].books.length, 10);

  await request(app)
    .post(`/api/me/shelves/${owner.shelfId}/decorations`)
    .set(auth(owner.token))
    .send({ decoration_key: "luminaria", position_start: 11 })
    .expect(201);

  const afterDecoration = await request(app)
    .get("/api/me/shelves")
    .set(auth(owner.token))
    .expect(200);
  assert.equal(afterDecoration.body.shelves[0].books.length, 10);
  assert.equal(afterDecoration.body.shelves[0].decorations.length, 1);
  assert.equal(afterDecoration.body.shelves[0].decorations[0].decoration_key, "luminaria");
  assert.equal(Number(afterDecoration.body.shelves[0].decorations[0].position_start), 11);
});
