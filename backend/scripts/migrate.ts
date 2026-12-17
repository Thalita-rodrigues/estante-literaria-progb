import {pool} from "../src/db";
import {migrate} from "../src/migrate";
const client=await pool.connect();
try { await migrate(client); }
catch(error){await client.query("ROLLBACK"); console.error(error instanceof Error?error.message:error); process.exitCode=1;}
finally{client.release();await pool.end();}
