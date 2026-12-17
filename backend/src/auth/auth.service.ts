import type { Database, TransactionOptions } from "../db";
import { withTransaction } from "../transactions";
import { AppError } from "../errors";
import {
  hashPassword,
  verifyPassword,
  newToken,
  tokenHash,
} from "./security";
import { authRepository } from "./auth.repository";
import { synchronizeUserDecorationUnlocks } from "../decorations/unlocks";
import { credentialsSchema, registrationSchema } from "./auth.schemas";

export function authService(
  db: Database,
  transactionOptions: TransactionOptions = {},
) {
  const repository = authRepository(db);

  return {
    async register(body: unknown) {
      const data = registrationSchema.parse(body);

      // O cálculo do hash é feito antes de reservar uma conexão do PostgreSQL.
      const passwordHash = await hashPassword(data.password);
      const token = newToken();
      const hashedToken = tokenHash(token);

      // Usuário, primeira prateleira e sessão são uma única operação atômica.
      // Se qualquer inserção falhar, withTransaction executa ROLLBACK.
      return withTransaction(
        db,
        async (transaction) => {
          const transactionRepository = authRepository(transaction);
          const user = await transactionRepository.create(
            data.name,
            data.email,
            passwordHash,
          );

          await transactionRepository.createFirstShelf(user.id);
          await synchronizeUserDecorationUnlocks(transaction, Number(user.id));
          await transactionRepository.saveSession(user.id, hashedToken);

          return {
            token,
            user: { id: user.id, name: user.name, email: user.email },
          };
        },
        transactionOptions,
      );
    },

    async login(body: unknown) {
      const data = credentialsSchema.parse(body);
      const user = await repository.findEmail(data.email);

      if (!user || !(await verifyPassword(data.password, user.password_hash))) {
        throw new AppError(
          401,
          "E-mail ou senha incorretos.",
          "INVALID_CREDENTIALS",
        );
      }

      const token = newToken();
      const hashedToken = tokenHash(token);

      // A limpeza de sessões expiradas e a criação da nova sessão são atômicas.
      await withTransaction(
        db,
        async (transaction) => {
          await authRepository(transaction).saveSession(user.id, hashedToken);
        },
        transactionOptions,
      );

      return {
        token,
        user: { id: user.id, name: user.name, email: user.email },
      };
    },

    async authenticate(token: string) {
      const user = await repository.session(tokenHash(token));
      if (!user) {
        throw new AppError(
          401,
          "Sua sessão terminou. Entre novamente.",
          "UNAUTHORIZED",
        );
      }
      return user;
    },

    logout: (token: string) => repository.logout(tokenHash(token)),
  };
}
