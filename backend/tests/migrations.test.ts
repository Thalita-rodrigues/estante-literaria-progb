import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { migrate } from "../src/migrate";
import type { Database } from "../src/db";

type TestDatabase = {
  db: PGlite;
  client: Database;
  close: () => Promise<void>;
};

async function createMigratedDatabase(): Promise<TestDatabase> {
  const db = new PGlite();
  const client: Database = {
    async query(sql: string, values?: any[]) {
      if (values !== undefined) {
        return (await db.query(sql, values)) as any;
      }
      const results = await db.exec(sql);
      return (results.at(-1) as any) ?? { rows: [] };
    },
  };

  await migrate(client);
  return { db, client, close: () => db.close() };
}

async function createUser(db: PGlite, email: string): Promise<number> {
  const result = await db.query(
    `INSERT INTO users (name, email, password_hash)
     VALUES ($1, $2, $3) RETURNING id`,
    ["Leitora de teste", email, "hash-de-teste"],
  );
  return Number((result.rows[0] as { id: number }).id);
}

async function createShelf(
  db: PGlite,
  userId: number,
  order = 1,
): Promise<number> {
  const result = await db.query(
    `INSERT INTO shelves (user_id, shelf_order)
     VALUES ($1, $2) RETURNING id`,
    [userId, order],
  );
  return Number((result.rows[0] as { id: number }).id);
}

type BookOverrides = Partial<{
  title: string;
  author: string | null;
  isbn10: string | null;
  isbn13: string | null;
  isbn13Key: string | null;
  provider: "open_library" | null;
  sourceId: string | null;
  fingerprint: string;
  position: number;
}>;

async function createBook(
  db: PGlite,
  userId: number,
  shelfId: number,
  overrides: BookOverrides = {},
): Promise<number> {
  const values = {
    title: overrides.title ?? "Livro de teste",
    author: overrides.author === undefined ? "Autora de teste" : overrides.author,
    isbn10: overrides.isbn10 ?? null,
    isbn13: overrides.isbn13 ?? null,
    isbn13Key: overrides.isbn13Key ?? null,
    provider: overrides.provider ?? null,
    sourceId: overrides.sourceId ?? null,
    fingerprint: overrides.fingerprint ?? "a".repeat(64),
    position: overrides.position ?? 1,
  };

  const result = await db.query(
    `INSERT INTO books (
       user_id, shelf_id, shelf_position, title, author,
       isbn_10, isbn_13, isbn13_key,
       total_pages, pages_read, spine_size, spine_color,
       source_provider, source_id, edition_fingerprint
     ) VALUES (
       $1, $2, $3, $4, $5,
       $6, $7, $8,
       200, 0, 'medio', '#503426',
       $9, $10, $11
     ) RETURNING id`,
    [
      userId,
      shelfId,
      values.position,
      values.title,
      values.author,
      values.isbn10,
      values.isbn13,
      values.isbn13Key,
      values.provider,
      values.sourceId,
      values.fingerprint,
    ],
  );

  return Number((result.rows[0] as { id: number }).id);
}

const expectedMigrations = [
  "001_core_auth.sql",
  "002_shelves.sql",
  "003_library.sql",
  "004_decorations.sql",
  "005_book_covers.sql",
  "006_open_library_only.sql",
  "007_decoration_single_slot.sql",
  "008_shelf_capacity_12.sql",
];

const expectedTables = [
  "users",
  "sessions",
  "shelves",
  "books",
  "reviews",
  "quotes",
  "user_unlocked_decorations",
  "shelf_decorations",
  "book_covers",
];

test("as oito migrations criam o schema e podem ser repetidas", async () => {
  const { db, client, close } = await createMigratedDatabase();
  try {
    const applied = await db.query(
      "SELECT name FROM schema_migrations ORDER BY name",
    );
    assert.deepEqual(
      applied.rows.map((row: any) => row.name),
      expectedMigrations,
    );

    const tables = await db.query(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public'
         AND table_type = 'BASE TABLE'
       ORDER BY table_name`,
    );
    const tableNames = tables.rows.map((row: any) => row.table_name);
    for (const table of expectedTables) assert.ok(tableNames.includes(table));

    await migrate(client);
    const repeated = await db.query(
      "SELECT COUNT(*)::int AS total FROM schema_migrations",
    );
    assert.equal(Number((repeated.rows[0] as any).total), expectedMigrations.length);
  } finally {
    await close();
  }
});

test("integridade de usuarios, prateleiras, livros e identificadores", async () => {
  const { db, close } = await createMigratedDatabase();
  try {
    const userA = await createUser(db, "leitora@example.test");
    const userB = await createUser(db, "outra@example.test");
    const shelfA = await createShelf(db, userA);
    const shelfB = await createShelf(db, userB);

    await assert.rejects(
      db.query(
        `INSERT INTO users (name, email, password_hash)
         VALUES ('Duplicada', 'LEITORA@example.test', 'hash')`,
      ),
    );

    // O mesmo ISBN-13 canonico, mesmo quando uma entrada veio como ISBN-10,
    // nao pode aparecer duas vezes na biblioteca do mesmo usuario.
    await createBook(db, userA, shelfA, {
      isbn10: "0306406152",
      isbn13Key: "9780306406157",
      fingerprint: "b".repeat(64),
      position: 1,
    });
    await assert.rejects(
      createBook(db, userA, shelfA, {
        isbn13: "9780306406157",
        isbn13Key: "9780306406157",
        fingerprint: "c".repeat(64),
        position: 2,
      }),
    );

    // Edicoes identificadas por ISBNs diferentes podem coexistir.
    await createBook(db, userA, shelfA, {
      isbn13: "9788535902778",
      isbn13Key: "9788535902778",
      fingerprint: "d".repeat(64),
      position: 2,
    });

    // Fingerprints bibliograficos nao sao UNIQUE no banco: a API identifica
    // possiveis duplicatas e permite confirmacao explicita de outra edicao.
    await createBook(db, userA, shelfA, {
      title: "Edicao sem ISBN",
      isbn13Key: null,
      fingerprint: "e".repeat(64),
      position: 3,
    });
    const sameFingerprintDifferentEntry = await createBook(db, userA, shelfA, {
      title: "Edicao sem ISBN",
      isbn13Key: null,
      fingerprint: "e".repeat(64),
      position: 4,
    });
    assert.ok(sameFingerprintDifferentEntry > 0);

    // O identificador externo precisa ser unico por usuario e provedor.
    const sourceBookId = await createBook(db, userA, shelfA, {
      provider: "open_library",
      sourceId: "/works/OL-MIGRATION-001",
      fingerprint: "f".repeat(64),
      position: 5,
    });
    await assert.rejects(
      db.query("UPDATE books SET source_provider = 'google_books' WHERE id = $1", [sourceBookId]),
    );
    await assert.rejects(
      createBook(db, userA, shelfA, {
        provider: "open_library",
        sourceId: "/works/OL-MIGRATION-001",
        fingerprint: "1".repeat(64),
        position: 6,
      }),
    );

    // Um usuario nao pode inserir um livro na prateleira de outra conta.
    await assert.rejects(
      createBook(db, userA, shelfB, {
        isbn13: "9788535902785",
        isbn13Key: "9788535902785",
        fingerprint: "2".repeat(64),
      }),
    );

    // Duas entradas nao podem ocupar a mesma posicao da mesma prateleira.
    await assert.rejects(
      createBook(db, userA, shelfA, {
        isbn13: "9788535902792",
        isbn13Key: "9788535902792",
        fingerprint: "3".repeat(64),
        position: 1,
      }),
    );
  } finally {
    await close();
  }
});

test("posicoes de livros permitem troca atomica dentro da transacao", async () => {
  const { db, close } = await createMigratedDatabase();
  try {
    const userId = await createUser(db, "troca-posicoes@example.test");
    const shelfId = await createShelf(db, userId);
    const firstBookId = await createBook(db, userId, shelfId, {
      title: "Primeiro livro",
      fingerprint: "a".repeat(64),
      position: 1,
    });
    const secondBookId = await createBook(db, userId, shelfId, {
      title: "Segundo livro",
      fingerprint: "b".repeat(64),
      position: 2,
    });

    // A restricao UNIQUE e diferivel: a colisao intermediaria e permitida
    // dentro da transacao, desde que a posicao final seja unica no COMMIT.
    await db.query("BEGIN");
    await db.query("UPDATE books SET shelf_position = 2 WHERE id = $1", [firstBookId]);
    await db.query("UPDATE books SET shelf_position = 1 WHERE id = $1", [secondBookId]);
    await db.query("COMMIT");

    const firstPosition = await db.query(
      "SELECT shelf_position FROM books WHERE id = $1",
      [firstBookId],
    );
    const secondPosition = await db.query(
      "SELECT shelf_position FROM books WHERE id = $1",
      [secondBookId],
    );
    assert.equal(Number((firstPosition.rows[0] as any).shelf_position), 2);
    assert.equal(Number((secondPosition.rows[0] as any).shelf_position), 1);
  } finally {
    await close();
  }
});

test("avaliacoes, citacoes e capas respeitam suas restricoes e cascatas", async () => {
  const { db, close } = await createMigratedDatabase();
  try {
    const userId = await createUser(db, "leitora2@example.test");
    const shelfId = await createShelf(db, userId);
    const bookId = await createBook(db, userId, shelfId);

    await db.query(
      "INSERT INTO reviews (book_id, rating, opinion) VALUES ($1, 4.5, $2)",
      [bookId, "Gostei muito."],
    );
    await assert.rejects(
      db.query(
        "INSERT INTO reviews (book_id, rating) VALUES ($1, 5.0)",
        [bookId],
      ),
    );

    // NUMERIC sem escala fixa preserva a precisao de entrada para que CHECK
    // rejeite 4.55/4.25 em vez de arredondar antes da validacao.
    const precisionBookId = await createBook(db, userId, shelfId, {
      title: "Livro para testar precisao",
      fingerprint: "b".repeat(64),
      position: 2,
    });
    await assert.rejects(
      db.query(
        "INSERT INTO reviews (book_id, rating) VALUES ($1, 4.55)",
        [precisionBookId],
      ),
    );
    await assert.rejects(
      db.query(
        "INSERT INTO reviews (book_id, rating) VALUES ($1, 4.25)",
        [precisionBookId],
      ),
    );
    await db.query(
      "INSERT INTO reviews (book_id, rating) VALUES ($1, 0.5)",
      [precisionBookId],
    );

    const maxValidBookId = await createBook(db, userId, shelfId, {
      title: "Livro para testar nota maxima",
      fingerprint: "e".repeat(64),
      position: 5,
    });
    await db.query(
      "INSERT INTO reviews (book_id, rating) VALUES ($1, 5.0)",
      [maxValidBookId],
    );

    const rangeBookId = await createBook(db, userId, shelfId, {
      title: "Livro para testar limite superior",
      fingerprint: "c".repeat(64),
      position: 3,
    });
    await assert.rejects(
      db.query(
        "INSERT INTO reviews (book_id, rating) VALUES ($1, 5.5)",
        [rangeBookId],
      ),
    );
    const lowRangeBookId = await createBook(db, userId, shelfId, {
      title: "Livro para testar limite inferior",
      fingerprint: "d".repeat(64),
      position: 4,
    });
    await assert.rejects(
      db.query(
        "INSERT INTO reviews (book_id, rating) VALUES ($1, 0.4)",
        [lowRangeBookId],
      ),
    );

    await db.query(
      "INSERT INTO quotes (book_id, quote_text, page_number) VALUES ($1, $2, 12)",
      [bookId, "Uma citacao valida."],
    );
    await assert.rejects(
      db.query(
        "INSERT INTO quotes (book_id, quote_text, page_number) VALUES ($1, 'Pagina invalida', 0)",
        [bookId],
      ),
    );

    await db.query(
      `INSERT INTO book_covers (
         book_id, user_id, original_filename, mime_type,
         byte_size, file_data, file_sha256
       ) VALUES ($1, $2, 'capa.png', 'image/png', 4,
         decode('89504e47', 'hex'), $3)`,
      [bookId, userId, "a".repeat(64)],
    );

    await assert.rejects(
      db.query(
        `INSERT INTO book_covers (
           book_id, user_id, original_filename, mime_type,
           byte_size, file_data, file_sha256
         ) VALUES ($1, $2, 'capa.pdf', 'application/pdf', 4,
           decode('89504e47', 'hex'), $3)`,
        [bookId, userId, "b".repeat(64)],
      ),
    );

    await assert.rejects(
      db.query(
        `INSERT INTO book_covers (
           book_id, user_id, original_filename, mime_type,
           byte_size, file_data, file_sha256
         ) VALUES ($1, $2, 'capa.png', 'image/png', 5,
           decode('89504e47', 'hex'), $3)`,
        [bookId, userId, "c".repeat(64)],
      ),
    );

await db.query("DELETE FROM books WHERE id = $1", [bookId]);

for (const table of ["reviews", "quotes", "book_covers"]) {
  const result = await db.query(
    `SELECT COUNT(*)::int AS total FROM ${table} WHERE book_id = $1`,
    [bookId],
  );

  assert.equal(
    Number((result.rows[0] as any).total),
    0,
    `A tabela ${table} ainda possui registros do livro excluído`,
  );
}
  } finally {
    await close();
  }
});

test("decoracao precisa estar desbloqueada e prateleira ocupada nao pode ser removida", async () => {
  const { db, close } = await createMigratedDatabase();
  try {
    const userId = await createUser(db, "leitora3@example.test");
    const shelfId = await createShelf(db, userId);

    await assert.rejects(
      db.query(
        `INSERT INTO shelf_decorations
           (user_id, shelf_id, decoration_key, position_start)
         VALUES ($1, $2, 'suculenta', 1)`,
        [userId, shelfId],
      ),
    );

    await db.query(
      `INSERT INTO user_unlocked_decorations (user_id, decoration_key)
       VALUES ($1, 'suculenta')`,
      [userId],
    );
    await db.query(
      `INSERT INTO shelf_decorations
         (user_id, shelf_id, decoration_key, position_start)
       VALUES ($1, $2, 'suculenta', 1)`,
      [userId, shelfId],
    );

    await assert.rejects(
      db.query(
        `INSERT INTO shelf_decorations
           (user_id, shelf_id, decoration_key, position_start)
         VALUES ($1, $2, 'suculenta', 13)`,
        [userId, shelfId],
      ),
    );
    await assert.rejects(
      db.query("DELETE FROM user_unlocked_decorations WHERE user_id = $1", [userId]),
    );
    await assert.rejects(
      db.query("DELETE FROM shelves WHERE id = $1", [shelfId]),
    );

    // Retirar o objeto da prateleira nao apaga o desbloqueio.
    await db.query("DELETE FROM shelf_decorations WHERE shelf_id = $1", [shelfId]);
    const unlock = await db.query(
      "SELECT 1 FROM user_unlocked_decorations WHERE user_id = $1 AND decoration_key = 'suculenta'",
      [userId],
    );
    assert.equal(unlock.rows.length, 1);

    // Agora a prateleira vazia pode ser removida.
    await db.query("DELETE FROM shelves WHERE id = $1", [shelfId]);
  } finally {
    await close();
  }
});
