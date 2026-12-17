import { createApp } from "./app";
import { pool } from "./db";
import { loadConfig } from "./config";

const config = loadConfig();
await pool.query("SELECT 1");

// Todas as operações transacionais reservam um PoolClient dedicado.
const server = createApp(pool, {
  transactionOptions: {
    acquireConnection: () => pool.connect(),
  },
}).listen(config.port, config.host, () =>
  console.log(`Estante Literária em http://localhost:${config.port}`),
);

function stop() {
  server.close(() => {
    void pool.end().then(() => process.exit(0));
  });
}

process.on("SIGINT", stop);
process.on("SIGTERM", stop);
