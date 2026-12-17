import "dotenv/config";
import { Pool } from "pg";

// O driver também entende PGHOST, PGPORT, PGDATABASE, PGUSER e PGPASSWORD.
export const pool = new Pool(
  process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL }
    : {},
);

pool.on("error", () =>
  console.error("A conexão com o banco foi interrompida."),
);

export interface QueryResult {
  rows: any[];
  rowCount?: number | null;
}

/** Contrato mínimo de algo que pode executar consultas SQL. */
export interface Database {
  query(sql: string, values?: any[]): Promise<QueryResult>;
}

/** Conexão dedicada retornada por pool.connect(). */
export interface DatabaseConnection extends Database {
  release(): void;
}

/** Opções opcionais para reservar uma conexão dedicada à transação. */
export interface TransactionOptions {
  acquireConnection?: () => Promise<DatabaseConnection>;
}
