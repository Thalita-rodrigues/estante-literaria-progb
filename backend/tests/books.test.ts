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
    if (values !== undefined) return (await db.query(sql, values)) as QueryResult;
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

before(async () => {
  await migrate(database);
});

after(async () => {
  await db.close();
});

test("CRUD de livros, ISBN, duplicidade e progresso no schema definitivo", async (t) => {
  const owner = await register("books-owner@example.test");
  let firstBookId = 0;

  await t.test("valida título, páginas e limite de progresso", async () => {
    await request(app).post("/api/books").set(auth(owner.token)).send({ title: "  " }).expect(400);
    for (const pages_read of [-1, 1.5, "5"]) {
      await request(app)
        .post("/api/books")
        .set(auth(owner.token))
        .send({ title: `Entrada inválida ${String(pages_read)}`, total_pages: 200, pages_read })
        .expect(400);
    }
    await request(app)
      .post("/api/books")
      .set(auth(owner.token))
      .send({ title: "Progresso acima do total", total_pages: 10, pages_read: 11 })
      .expect(400);
  });

  await t.test("cria livro com ISBN-10 normalizado e gera chave ISBN-13 canônica", async () => {
    const response = await request(app)
      .post("/api/books")
      .set(auth(owner.token))
      .send({
        title: "Livro identificado por ISBN-10",
        author: "Autora de teste",
        isbn_10: "0-306-40615-2",
        total_pages: 200,
        pages_read: 0,
        spine_color: "#503426",
      })
      .expect(201);

    firstBookId = Number(response.body.id);
    assert.equal(response.body.isbn_10, "0306406152");
    assert.equal(response.body.isbn13_key, "9780306406157");
    assert.equal(response.body.reading_status, "Quero ler");
    assert.equal(response.body.user_id, owner.userId);
    assert.equal(response.body.shelf_position, 1);
    assert.equal(response.body.quote_card_color, "#503426");
    assert.match(response.body.spine_color, /^#[0-9A-F]{6}$/i);
  });

  await t.test("ISBN-10 e ISBN-13 equivalentes são bloqueados como duplicata confirmada", async () => {
    const response = await request(app)
      .post("/api/books")
      .set(auth(owner.token))
      .send({ title: "Outra entrada", isbn_13: "9780306406157" })
      .expect(409);
    assert.equal(response.body.error.code, "DUPLICATE_ISBN");
  });

  await t.test("ISBN inválido ou par incompatível é rejeitado", async () => {
    await request(app)
      .post("/api/books")
      .set(auth(owner.token))
      .send({ title: "ISBN-10 inválido", isbn_10: "0306406153" })
      .expect(400);

    await request(app)
      .post("/api/books")
      .set(auth(owner.token))
      .send({ title: "ISBN-13 inválido", isbn_13: "9780306406158" })
      .expect(400);

    await request(app)
      .post("/api/books")
      .set(auth(owner.token))
      .send({ title: "ISBN incompatível", isbn_10: "0306406152", isbn_13: "9788535902778" })
      .expect(400);
  });

  await t.test("ISBNs diferentes permitem edições distintas com os mesmos dados bibliográficos", async () => {
    const response = await request(app)
      .post("/api/books")
      .set(auth(owner.token))
      .send({
        title: "Livro identificado por ISBN-10",
        author: "Autora de teste",
        isbn_13: "9788535902778",
      })
      .expect(201);
    assert.notEqual(Number(response.body.id), firstBookId);
    assert.equal(response.body.isbn13_key, "9788535902778");
  });

  await t.test("source_id legado é associado à Open Library", async () => {
    const response = await request(app)
      .post("/api/books")
      .set(auth(owner.token))
      .send({
        title: "Registro Open Library legado",
        source_id: "/works/LEGACY-001",
        cover_url: "https://covers.openlibrary.org/b/id/123-M.jpg",
      })
      .expect(201);
    assert.equal(response.body.source_provider, "open_library");
    assert.equal(response.body.source_id, "/works/LEGACY-001");
    assert.equal(response.body.cover_url, "https://covers.openlibrary.org/b/id/123-M.jpg");
    assert.equal(response.body.external_cover_url, response.body.cover_url);
  });

  await t.test("identificador do mesmo provedor é bloqueado", async () => {
    await request(app)
      .post("/api/books")
      .set(auth(owner.token))
      .send({ title: "Registro do catálogo", source_provider: "open_library", source_id: "/works/OL-TEST-001" })
      .expect(201);

    const response = await request(app)
      .post("/api/books")
      .set(auth(owner.token))
      .send({ title: "Outro título", source_provider: "open_library", source_id: "/works/OL-TEST-001" })
      .expect(409);
    assert.equal(response.body.error.code, "DUPLICATE_SOURCE");
  });

  await t.test("rejeita provedor e dominio de capa desativados", async () => {
    const disabledProvider = await request(app)
      .post("/api/books")
      .set(auth(owner.token))
      .send({ title: "Provedor desativado", source_provider: "google_books", source_id: "google-volume-disabled" })
      .expect(400);
    assert.equal(disabledProvider.body.error.code, "VALIDATION_ERROR");

    const rejectedCoverUrls = [
      "https://books.google.com/books/content?id=disabled",
      "https://covers.openlibrary.org/b/id/123-M.jpg?default=true",
      "https://covers.openlibrary.org/b/id/123-L.jpg",
      "https://covers.openlibrary.org.evil.example/b/id/123-M.jpg",
      "https://covers.openlibrary.org/b/id/123-M.jpg/extra",
    ];

    for (const [index, external_cover_url] of rejectedCoverUrls.entries()) {
      await request(app)
        .post("/api/books")
        .set(auth(owner.token))
        .send({ title: `URL de capa inválida ${index}`, external_cover_url })
        .expect(400);
    }
  });

  await t.test("possível duplicata bibliográfica exige confirmação explícita", async () => {
    const body = { title: "A mesma obra sem ISBN", author: "Autora Ambígua", publisher: null };
    await request(app).post("/api/books").set(auth(owner.token)).send(body).expect(201);

    const possible = await request(app)
      .post("/api/books")
      .set(auth(owner.token))
      .send(body)
      .expect(409);
    assert.equal(possible.body.error.code, "POSSIBLE_DUPLICATE");
    assert.equal(possible.body.error.details.confirmField, "confirm_possible_duplicate");
    assert.ok(possible.body.error.details.matches.length >= 1);

    const confirmed = await request(app)
      .post("/api/books")
      .set(auth(owner.token))
      .send({ ...body, confirm_possible_duplicate: true })
      .expect(201);
    assert.ok(Number(confirmed.body.id) > 0);
  });

  await t.test("corpo não pode escolher user_id, shelf_id ou posição física", async () => {
    const response = await request(app)
      .post("/api/books")
      .set(auth(owner.token))
      .send({ title: "Ignora posição forjada", user_id: 999, shelf_id: 999, shelf_position: 8 })
      .expect(201);
    assert.equal(Number(response.body.user_id), owner.userId);
    assert.notEqual(Number(response.body.shelf_id), 999);
    assert.notEqual(Number(response.body.shelf_position), 8);
  });

  await t.test("lista e detalhe devolvem aliases temporários e progresso por livro", async () => {
    const list = await request(app).get("/api/books").set(auth(owner.token)).expect(200);
    assert.ok(list.body.some((book: { id: number }) => Number(book.id) === firstBookId));

    const detail = await request(app)
      .get(`/api/books/${firstBookId}`)
      .set(auth(owner.token))
      .expect(200);
    assert.equal(detail.body.id, firstBookId);
    assert.equal(detail.body.cover_url, null);
  });

  await t.test("atualiza metadados e progresso sem duplicar páginas", async () => {
    const reading = await request(app)
      .post("/api/books")
      .set(auth(owner.token))
      .send({ title: "Progresso", total_pages: 100, pages_read: 0 })
      .expect(201);

    let updated = await request(app)
      .patch(`/api/books/${reading.body.id}`)
      .set(auth(owner.token))
      .send({ pages_read: 50 })
      .expect(200);
    assert.equal(updated.body.reading_status, "Lendo");
    assert.equal(updated.body.pages_read, 50);

    updated = await request(app)
      .patch(`/api/books/${reading.body.id}`)
      .set(auth(owner.token))
      .send({ pages_read: 50 })
      .expect(200);
    assert.equal(updated.body.pages_read, 50);

    updated = await request(app)
      .patch(`/api/books/${reading.body.id}`)
      .set(auth(owner.token))
      .send({ pages_read: 100 })
      .expect(200);
    assert.equal(updated.body.reading_status, "Concluído");

    await request(app)
      .patch(`/api/books/${reading.body.id}`)
      .set(auth(owner.token))
      .send({ pages_read: 101 })
      .expect(400);
  });

  await t.test("perfil soma páginas atuais e recalcula nível", async () => {
    const profile = await request(app).get("/api/me").set(auth(owner.token)).expect(200);
    assert.ok(profile.body.totalPages >= 100);
    assert.ok(profile.body.level >= 1);
    assert.equal(typeof profile.body.pagesToNext, "number");
  });

  await t.test("primeira posição livre considera unidades ocupadas por decoração", async () => {
    const layoutOwner = await register("books-layout@example.test");
    const shelf = await db.query<{ id: number }>(
      "SELECT id FROM shelves WHERE user_id = $1 ORDER BY shelf_order LIMIT 1",
      [layoutOwner.userId],
    );
    const shelfId = Number(shelf.rows[0]?.id);

    await db.query(
      "INSERT INTO user_unlocked_decorations (user_id, decoration_key) VALUES ($1, $2)",
      [layoutOwner.userId, "decoration-test"],
    );
    await db.query(
      `INSERT INTO shelf_decorations (user_id, shelf_id, decoration_key, position_start)
       VALUES ($1, $2, $3, 2)`,
      [layoutOwner.userId, shelfId, "decoration-test"],
    );

    const positions: number[] = [];
    for (let index = 1; index <= 11; index += 1) {
      const response = await request(app)
        .post("/api/books")
        .set(auth(layoutOwner.token))
        .send({ title: `Livro da prateleira ${index}` })
        .expect(201);
      positions.push(Number(response.body.shelf_position));
    }
    assert.deepEqual(positions, [1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);

    const full = await request(app)
      .post("/api/books")
      .set(auth(layoutOwner.token))
      .send({ title: "Sétimo livro impossível" })
      .expect(409);
    assert.equal(full.body.error.code, "SHELF_FULL");

    const shelfCount = await db.query<{ total: number }>(
      "SELECT COUNT(*)::int AS total FROM shelves WHERE user_id = $1",
      [layoutOwner.userId],
    );
    assert.equal(Number(shelfCount.rows[0]?.total), 1);

    // Uma segunda prateleira só existe após ação explícita do usuário.
    await db.query("INSERT INTO shelves (user_id, shelf_order) VALUES ($1, 2)", [layoutOwner.userId]);
    const afterManualShelf = await request(app)
      .post("/api/books")
      .set(auth(layoutOwner.token))
      .send({ title: "Livro na segunda prateleira" })
      .expect(201);
    assert.equal(Number(afterManualShelf.body.shelf_position), 1);
    assert.notEqual(Number(afterManualShelf.body.shelf_id), shelfId);
  });

  await t.test("outra conta não pode consultar, editar ou excluir livro", async () => {
    const other = await register("books-other@example.test");
    await request(app).get(`/api/books/${firstBookId}`).set(auth(other.token)).expect(404);
    await request(app)
      .patch(`/api/books/${firstBookId}`)
      .set(auth(other.token))
      .send({ title: "Tentativa de alteração" })
      .expect(404);
    await request(app).delete(`/api/books/${firstBookId}`).set(auth(other.token)).expect(404);
  });

  await t.test("avaliações e citações permitem CRUD completo e respeitam a propriedade", async () => {
    const createdReview = await request(app)
      .post(`/api/books/${firstBookId}/reviews`)
      .set(auth(owner.token))
      .send({ rating: 4.5, opinion: "Boa leitura." })
      .expect(200);
    const reviewId = Number(createdReview.body.id);

    const updatedReview = await request(app)
      .post(`/api/books/${firstBookId}/reviews`)
      .set(auth(owner.token))
      .send({ rating: 5 })
      .expect(200);
    assert.equal(Number(updatedReview.body.id), reviewId);
    assert.equal(updatedReview.body.rating, 5);
    assert.equal(updatedReview.body.opinion, null);

    const reviewCount = await db.query<{ total: number }>(
      "SELECT COUNT(*)::int AS total FROM reviews WHERE book_id = $1",
      [firstBookId],
    );
    assert.equal(Number(reviewCount.rows[0]?.total), 1);

    await request(app)
      .post(`/api/books/${firstBookId}/reviews`)
      .set(auth(owner.token))
      .send({ rating: 4.3 })
      .expect(400);

    const createdQuote = await request(app)
      .post(`/api/books/${firstBookId}/quotes`)
      .set(auth(owner.token))
      .send({ quote_text: "Trecho salvo", page_number: 12 })
      .expect(201);
    const quoteId = Number(createdQuote.body.id);
    await db.query("INSERT INTO shelves (user_id, shelf_order) VALUES ($1, 2)", [owner.userId]);
    const secondOwnedBook = await request(app)
      .post("/api/books")
      .set(auth(owner.token))
      .send({ title: "Outro livro da mesma conta", total_pages: 40, pages_read: 0 })
      .expect(201);
    await request(app)
      .patch(`/api/books/${secondOwnedBook.body.id}/quotes/${quoteId}`)
      .set(auth(owner.token))
      .send({ quote_text: "Citação de outro livro" })
      .expect(404);
    await request(app)
      .delete(`/api/books/${secondOwnedBook.body.id}/quotes/${quoteId}`)
      .set(auth(owner.token))
      .expect(404);

    const textUpdatedQuote = await request(app)
      .patch(`/api/books/${firstBookId}/quotes/${quoteId}`)
      .set(auth(owner.token))
      .send({ quote_text: "Trecho revisado" })
      .expect(200);
    assert.equal(textUpdatedQuote.body.quote_text, "Trecho revisado");
    assert.equal(textUpdatedQuote.body.page_number, 12);

    const pageUpdatedQuote = await request(app)
      .patch(`/api/books/${firstBookId}/quotes/${quoteId}`)
      .set(auth(owner.token))
      .send({ page_number: 13 })
      .expect(200);
    assert.equal(pageUpdatedQuote.body.page_number, 13);

    const clearedQuotePage = await request(app)
      .patch(`/api/books/${firstBookId}/quotes/${quoteId}`)
      .set(auth(owner.token))
      .send({ page_number: null })
      .expect(200);
    assert.equal(clearedQuotePage.body.page_number, null);

    await request(app)
      .patch(`/api/books/${firstBookId}/quotes/${quoteId}`)
      .set(auth(owner.token))
      .send({ page_number: 201 })
      .expect(400);
    await request(app)
      .patch(`/api/books/${firstBookId}/quotes/${quoteId}`)
      .set(auth(owner.token))
      .send({ quote_text: "   " })
      .expect(400);
    await request(app)
      .patch(`/api/books/${firstBookId}/quotes/${quoteId}`)
      .set(auth(owner.token))
      .send({ quote_text: "x".repeat(5001) })
      .expect(400);
    await request(app)
      .patch(`/api/books/${firstBookId}/quotes/${quoteId}`)
      .set(auth(owner.token))
      .send({})
      .expect(400);

    const privateQuotes = await request(app)
      .get("/api/quotes")
      .set(auth(owner.token))
      .expect(200);
    assert.ok(privateQuotes.body.some((quote: { book_id: number }) => Number(quote.book_id) === firstBookId));

    const other = await register("books-quotes-other@example.test");
    const otherQuotes = await request(app)
      .get("/api/quotes")
      .set(auth(other.token))
      .expect(200);
    assert.equal(otherQuotes.body.length, 0);

    await request(app)
      .patch(`/api/books/${firstBookId}/quotes/${quoteId}`)
      .set(auth(other.token))
      .send({ quote_text: "Tentativa de alteração" })
      .expect(404);
    await request(app)
      .delete(`/api/books/${firstBookId}/quotes/${quoteId}`)
      .set(auth(other.token))
      .expect(404);
    await request(app)
      .delete(`/api/books/${firstBookId}/reviews`)
      .set(auth(other.token))
      .expect(404);

    await request(app)
      .delete(`/api/books/${firstBookId}/quotes/${quoteId}`)
      .set(auth(owner.token))
      .expect(204);
    await request(app)
      .delete(`/api/books/${firstBookId}/quotes/${quoteId}`)
      .set(auth(owner.token))
      .expect(404);

    await request(app)
      .delete(`/api/books/${firstBookId}/reviews`)
      .set(auth(owner.token))
      .expect(204);
    await request(app)
      .delete(`/api/books/${firstBookId}/reviews`)
      .set(auth(owner.token))
      .expect(404);

    const remainingReview = await db.query<{ total: number }>(
      "SELECT COUNT(*)::int AS total FROM reviews WHERE book_id = $1",
      [firstBookId],
    );
    const remainingQuotes = await db.query<{ total: number }>(
      "SELECT COUNT(*)::int AS total FROM quotes WHERE book_id = $1",
      [firstBookId],
    );
    assert.equal(Number(remainingReview.rows[0]?.total), 0);
    assert.equal(Number(remainingQuotes.rows[0]?.total), 0);
  });

  await t.test("exclusão do livro elimina avaliação e citações relacionadas", async () => {
    await request(app)
      .post(`/api/books/${firstBookId}/reviews`)
      .set(auth(owner.token))
      .send({ rating: 4, opinion: "Para testar a exclusão em cascata." })
      .expect(200);
    await request(app)
      .post(`/api/books/${firstBookId}/quotes`)
      .set(auth(owner.token))
      .send({ quote_text: "Citação para testar a exclusão em cascata." })
      .expect(201);
    await request(app).delete(`/api/books/${firstBookId}`).set(auth(owner.token)).expect(204);
    const reviews = await db.query<{ total: number }>(
      "SELECT COUNT(*)::int AS total FROM reviews WHERE book_id = $1",
      [firstBookId],
    );
    const quotes = await db.query<{ total: number }>(
      "SELECT COUNT(*)::int AS total FROM quotes WHERE book_id = $1",
      [firstBookId],
    );
    assert.equal(Number(reviews.rows[0]?.total), 0);
    assert.equal(Number(quotes.rows[0]?.total), 0);
  });
});
