import { readFile, readdir } from "node:fs/promises";
import type { Database } from "./db";

/**
 * Executa, em ordem lexicografica, as migrations SQL ainda nao registradas.
 * Cada execucao usa uma unica transacao: se uma migration falhar, tudo e revertido.
 */
export async function migrate(client: Database): Promise<void> {
  await client.query("BEGIN");

  try {
    // Impede dois processos de migration de alterarem o schema simultaneamente.
    await client.query("SELECT pg_advisory_xact_lock(734928)");

    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const files = (await readdir(new URL("../migrations/", import.meta.url)))
      .filter((file) => /^\d{3}_[a-z0-9_]+\.sql$/i.test(file))
      .sort((a, b) => a.localeCompare(b));

    for (const file of files) {
      const alreadyApplied = await client.query(
        "SELECT 1 FROM schema_migrations WHERE name = $1",
        [file],
      );

      if (alreadyApplied.rows.length > 0) continue;

      const sql = await readFile(
        new URL(`../migrations/${file}`, import.meta.url),
        "utf8",
      );

      await client.query(sql);
      await client.query(
        "INSERT INTO schema_migrations (name) VALUES ($1)",
        [file],
      );

      console.log("Aplicada:", file);
    }

    await client.query("COMMIT");
    console.log("Banco atualizado.");
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Preserva o erro original da migration.
    }
    throw error;
  }
}
