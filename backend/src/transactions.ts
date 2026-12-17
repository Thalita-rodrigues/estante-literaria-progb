import type { Database, TransactionOptions } from "./db";

/**
 * Executa uma operação de forma atômica.
 *
 * - Em produção, passe acquireConnection para reservar um PoolClient dedicado.
 * - Em adaptadores isolados como PGlite, omita essa opção e use o próprio objeto.
 * - Se a operação falhar, tenta reverter e preserva o erro original.
 *
 * A aquisição é explícita para não confundir Pool com PoolClient: ambos expõem
 * métodos chamados connect(), mas somente o Pool deve fornecer a conexão.
 */
export async function withTransaction<T>(
  database: Database,
  operation: (transaction: Database) => Promise<T>,
  options: TransactionOptions = {},
): Promise<T> {
  const connection = options.acquireConnection
    ? await options.acquireConnection()
    : undefined;
  const transaction: Database = connection ?? database;
  let transactionStarted = false;

  try {
    await transaction.query("BEGIN");
    transactionStarted = true;

    const result = await operation(transaction);

    await transaction.query("COMMIT");
    transactionStarted = false;
    return result;
  } catch (error) {
    if (transactionStarted) {
      try {
        await transaction.query("ROLLBACK");
      } catch (rollbackError) {
        throw new AggregateError(
          [error, rollbackError],
          "A operação falhou e também não foi possível concluir o ROLLBACK.",
        );
      }
    }
    throw error;
  } finally {
    connection?.release();
  }
}
