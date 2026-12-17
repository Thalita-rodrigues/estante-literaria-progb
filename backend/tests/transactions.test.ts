import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import type {
  Database,
  DatabaseConnection,
  QueryResult,
} from "../src/db";
import { withTransaction } from "../src/transactions";

function createAdapter(db: PGlite): Database {
  return {
    async query(sql: string, values?: any[]): Promise<QueryResult> {
      if (values !== undefined) {
        return (await db.query(sql, values)) as QueryResult;
      }
      const results = await db.exec(sql);
      return (results.at(-1) as QueryResult | undefined) ?? { rows: [] };
    },
  };
}

test("withTransaction confirma todas as alterações juntas", async () => {
  const db = new PGlite();
  const adapter = createAdapter(db);

  try {
    await db.exec(
      "CREATE TABLE transaction_items (id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY, value TEXT NOT NULL)",
    );

    const result = await withTransaction(adapter, async (transaction) => {
      await transaction.query(
        "INSERT INTO transaction_items (value) VALUES ($1)",
        ["primeiro"],
      );
      await transaction.query(
        "INSERT INTO transaction_items (value) VALUES ($1)",
        ["segundo"],
      );
      return "confirmado";
    });

    assert.equal(result, "confirmado");
    const rows = await db.query(
      "SELECT value FROM transaction_items ORDER BY id",
    );
    assert.deepEqual(
      rows.rows.map((row: any) => row.value),
      ["primeiro", "segundo"],
    );
  } finally {
    await db.close();
  }
});

test("withTransaction reverte todas as alterações quando a operação falha", async () => {
  const db = new PGlite();
  const adapter = createAdapter(db);
  const expectedError = new Error("falha simulada");

  try {
    await db.exec(
      "CREATE TABLE transaction_items (id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY, value TEXT NOT NULL)",
    );

    await assert.rejects(
      withTransaction(adapter, async (transaction) => {
        await transaction.query(
          "INSERT INTO transaction_items (value) VALUES ($1)",
          ["não deve permanecer"],
        );
        throw expectedError;
      }),
      (error) => error === expectedError,
    );

    const rows = await db.query(
      "SELECT COUNT(*)::int AS total FROM transaction_items",
    );
    assert.equal(Number((rows.rows[0] as any).total), 0);
  } finally {
    await db.close();
  }
});

test("withTransaction usa a conexão reservada e a libera após COMMIT", async () => {
  const statements: string[] = [];
  let poolQueries = 0;
  let releases = 0;

  const database: Database = {
    async query(): Promise<QueryResult> {
      poolQueries += 1;
      throw new Error("A consulta não deveria usar o Pool diretamente.");
    },
  };

  const acquireConnection = async (): Promise<DatabaseConnection> => ({
    async query(sql: string): Promise<QueryResult> {
      statements.push(sql);
      return { rows: [] };
    },
    release() {
      releases += 1;
    },
  });

  await withTransaction(
    database,
    async (transaction) => {
      await transaction.query("UPDATE users SET name = $1 WHERE id = $2", [
        "Nome",
        1,
      ]);
    },
    { acquireConnection },
  );

  assert.deepEqual(statements, [
    "BEGIN",
    "UPDATE users SET name = $1 WHERE id = $2",
    "COMMIT",
  ]);
  assert.equal(poolQueries, 0);
  assert.equal(releases, 1);
});

test("withTransaction reverte e libera a conexão quando o callback falha", async () => {
  const statements: string[] = [];
  let releases = 0;
  const expectedError = new Error("falha simulada");

  const database: Database = {
    async query(): Promise<QueryResult> {
      throw new Error("A consulta não deveria usar o Pool diretamente.");
    },
  };

  const acquireConnection = async (): Promise<DatabaseConnection> => ({
    async query(sql: string): Promise<QueryResult> {
      statements.push(sql);
      return { rows: [] };
    },
    release() {
      releases += 1;
    },
  });

  await assert.rejects(
    withTransaction(
      database,
      async () => {
        throw expectedError;
      },
      { acquireConnection },
    ),
    (error) => error === expectedError,
  );

  assert.deepEqual(statements, ["BEGIN", "ROLLBACK"]);
  assert.equal(releases, 1);
});
