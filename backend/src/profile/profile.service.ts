import { progress } from "@estante/shared";
import type { Database, TransactionOptions } from "../db";
import { AppError } from "../errors";
import { withTransaction } from "../transactions";
import { lockUserOrThrow } from "../user-lock";
import { synchronizeUserDecorationUnlocks } from "../decorations/unlocks";
import { profileRepository } from "./profile.repository";

export function profileService(
  db: Database,
  transactionOptions: TransactionOptions = {},
) {
  const repository = profileRepository(db);

  return {
    async getProfile(userId: number) {
      await withTransaction(
        db,
        async (transaction) => {
          await lockUserOrThrow(transaction, userId);
          await synchronizeUserDecorationUnlocks(transaction, userId);
        },
        transactionOptions,
      );

      const [user, unlockedDecorations] = await Promise.all([
        repository.findSummaryByUserId(userId),
        repository.listUnlockedKeys(userId),
      ]);

      if (!user) {
        throw new AppError(401, "Entre novamente.", "UNAUTHORIZED");
      }

      return {
        id: Number(user.id),
        name: user.name,
        email: user.email,
        ...progress(Number(user.pages)),
        totalBooks: Number(user.books),
        finishedBooks: Number(user.finished),
        // Mantidos temporariamente para compatibilidade com os clientes antigos.
        theme: "",
        decorations: [],
        unlockedDecorations,
      };
    },
  };
}
