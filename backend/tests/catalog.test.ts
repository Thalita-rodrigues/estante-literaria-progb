import assert from "node:assert/strict";
import { test } from "node:test";
import { AppError } from "../src/errors";
import { searchCatalog } from "../src/catalog/catalog.service";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

test("normaliza os metadados da Open Library para o contrato compartilhado", async () => {
  const captured: { url?: URL; userAgent?: string; requestInit?: RequestInit } = {};
  const books = await searchCatalog("Dom Casmurro teste normalizacao", {
    contact: "estante@example.test",
    minIntervalMs: 0,
    fetcher: async (input, init) => {
      captured.url = new URL(String(input));
      captured.userAgent = new Headers(init?.headers).get("User-Agent") ?? "";
      captured.requestInit = init;
      return jsonResponse({
        docs: [{
          key: "/works/OL123W",
          edition_key: ["OL456M"],
          title: "Dom Casmurro",
          author_name: ["Machado de Assis"],
          publisher: ["Editora Exemplo", "Outra Editora"],
          publish_date: ["1899"],
          first_publish_year: 1899,
          number_of_pages_median: 256,
          cover_i: 12345,
          isbn: ["0-306-40615-2", "978-0-306-40615-7", "inválido"],
        }],
      });
    },
  });

  assert.equal(captured.url?.hostname, "openlibrary.org");
  assert.equal(captured.url?.pathname, "/search.json");
  assert.equal(captured.url?.searchParams.get("limit"), "12");
  assert.equal(captured.url?.searchParams.get("lang"), "pt");
  assert.equal(captured.userAgent, "EstanteLiteraria/1.0 (estante@example.test)");
  assert.equal(captured.requestInit?.method, "GET");
  assert.equal(captured.requestInit?.credentials, "omit");
  assert.equal(captured.requestInit?.redirect, "error");
  assert.equal(books.length, 1);
  assert.deepEqual(books[0], {
    title: "Dom Casmurro",
    author: "Machado de Assis",
    publisher: "Editora Exemplo",
    publication_date: "1899",
    edition_label: null,
    isbn_10: "0306406152",
    isbn_13: "9780306406157",
    total_pages: 256,
    source_provider: "open_library",
    source_id: "/works/OL123W",
    cover_url: "https://covers.openlibrary.org/b/id/12345-M.jpg",
  });
});

test("usa o ano da primeira publicação quando não há data de edição", async () => {
  const books = await searchCatalog("Primeira publicação teste", {
    minIntervalMs: 0,
    fetcher: async () => jsonResponse({
      docs: [{
        key: "/works/OL-YEAR",
        title: "Livro sem data de edição",
        first_publish_year: 1987,
      }],
    }),
  });
  assert.equal(books[0]?.publication_date, "1987");
  assert.equal(books[0]?.publisher, null);
  assert.equal(books[0]?.total_pages, null);
  assert.equal(books[0]?.cover_url, null);
});

test("descarta documentos inválidos e limita os resultados a doze", async () => {
  const docs = [
    null,
    { title: "Sem identificador" },
    ...Array.from({ length: 15 }, (_, index) => ({
      key: `/works/OL-${index}`,
      title: `Livro ${index}`,
    })),
  ];
  const books = await searchCatalog("Resultado limite teste", {
    minIntervalMs: 0,
    fetcher: async () => jsonResponse({ docs }),
  });
  assert.equal(books.length, 12);
  assert.equal(books[0]?.title, "Livro 0");
});

test("normaliza ISBNs válidos e descarta par incompatível", async () => {
  const books = await searchCatalog("ISBN normalizacao teste", {
    minIntervalMs: 0,
    fetcher: async () => jsonResponse({
      docs: [{
        key: "/works/OL-ISBN",
        title: "Livro ISBN",
        isbn: ["0306406152", "9788535902778"],
      }],
    }),
  });
  assert.equal(books[0]?.isbn_10, null);
  assert.equal(books[0]?.isbn_13, "9788535902778");
});

test("consultas simultâneas e posteriores iguais reutilizam cache", async () => {
  let calls = 0;
  const query = `Cache concorrente ${Date.now()}`;
  const fetcher: typeof fetch = async () => {
    calls += 1;
    await new Promise((resolve) => setTimeout(resolve, 10));
    return jsonResponse({ docs: [{ key: "/works/OL-CACHE", title: "Livro em cache" }] });
  };
  const options = { fetcher, minIntervalMs: 0 };
  const [first, second] = await Promise.all([
    searchCatalog(query, options),
    searchCatalog(query.toLocaleLowerCase("pt-BR"), options),
  ]);
  const third = await searchCatalog(query, options);

  assert.equal(calls, 1);
  assert.deepEqual(first, second);
  assert.deepEqual(first, third);
});

test("falha do provedor retorna erro controlado e orienta cadastro manual", async () => {
  await assert.rejects(
    searchCatalog(`Falha Open Library ${Date.now()}`, {
      minIntervalMs: 0,
      fetcher: async () => jsonResponse({}, 503),
    }),
    (error: unknown) => error instanceof AppError &&
      error.status === 503 &&
      error.code === "CATALOG_UNAVAILABLE" &&
      error.message.includes("cadastrar manualmente"),
  );
});

test("valida o termo antes de consultar a Open Library", async () => {
  let calls = 0;
  await assert.rejects(
    searchCatalog("x", {
      minIntervalMs: 0,
      fetcher: async () => {
        calls += 1;
        return jsonResponse({ docs: [] });
      },
    }),
  );
  assert.equal(calls, 0);
});
