import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { pool } from "../src/db";
import { hashPassword } from "../src/auth/security";
const terminal = createInterface({ input: stdin, output: stdout });
try {
  const email = (await terminal.question("E-mail da conta já existente: "))
    .trim()
    .toLowerCase();
  console.log(
    "Digite uma senha local de 8 a 128 caracteres. Ela ficará visível neste terminal.",
  );
  const password = await terminal.question("Nova senha: ");
  if (password.length < 8 || password.length > 128)
    throw new Error("Tamanho de senha inválido.");
  const result = await pool.query(
    "UPDATE users SET password_hash=$2 WHERE lower(email)=$1 RETURNING id",
    [email, await hashPassword(password)],
  );
  if (!result.rowCount) throw new Error("Conta não encontrada.");
  await pool.query("DELETE FROM sessions WHERE user_id=$1", [
    result.rows[0].id,
  ]);
  console.log("Senha definida. Entre pela interface web ou mobile.");
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  terminal.close();
  await pool.end();
}
