import type { Database, TransactionOptions } from "../db";
import { AppError } from "../errors";
import { withTransaction } from "../transactions";
import { lockUserOrThrow } from "../user-lock";
import { buildOccupancyMap } from "./shelf-occupancy";
import {
  shelfRepository,
  type BookPlacementRow,
  type DecorationPlacementRow,
  type ShelfRow,
} from "./shelf.repository";
import { shelfLayoutSchema, type ShelfLayoutInput } from "./shelf.schemas";

function assertUniqueIds(ids: number[], description: string) {
  if (new Set(ids).size !== ids.length) {
    throw new AppError(
      400,
      `A organização contém identificadores repetidos em ${description}.`,
      "DUPLICATE_LAYOUT_ITEM",
    );
  }
}

function assertSameIds(expected: number[], received: number[], description: string) {
  const expectedSet = new Set(expected);
  const receivedSet = new Set(received);
  if (
    expectedSet.size !== receivedSet.size ||
    receivedSet.size !== received.length ||
    expected.some((id) => !receivedSet.has(id))
  ) {
    throw new AppError(
      400,
      `A organização precisa incluir cada ${description} existente exatamente uma vez.`,
      "INCOMPLETE_SHELF_LAYOUT",
    );
  }
}

function validateShelfLayoutOccupancy(
  shelf: ShelfLayoutInput["shelves"][number],
  currentDecorationsById: Map<number, DecorationPlacementRow>,
) {
  buildOccupancyMap(
    {
      bookPositions: shelf.books.map((book) => book.position),
      decorations: shelf.decorations.map((decoration) => ({
        decoration_key: currentDecorationsById.get(decoration.id)?.decoration_key ?? "",
        position_start: decoration.position_start,
      })),
    },
    {
      shelfId: shelf.id,
      status: 400,
      capacityMessage: "A prateleira ultrapassa sua capacidade física de doze unidades.",
      overlapMessage: "Dois itens não podem ocupar a mesma posição da prateleira.",
    },
  );
}

export function shelfService(
  db: Database,
  transactionOptions: TransactionOptions = {},
) {
  const repository = shelfRepository(db);

  return {
    async list(userId: number) {
      return { shelves: await repository.listForUser(userId) };
    },

    async create(userId: number) {
      return withTransaction(
        db,
        async (transaction) => {
          await lockUserOrThrow(transaction, userId);
          return shelfRepository(transaction).createNextShelf(userId);
        },
        transactionOptions,
      );
    },

    async remove(userId: number, shelfId: number) {
      return withTransaction(
        db,
        async (transaction) => {
          await lockUserOrThrow(transaction, userId);
          const transactionRepository = shelfRepository(transaction);

          const shelf = await transactionRepository.findShelfForUpdate(userId, shelfId);
          if (!shelf) {
            throw new AppError(404, "Prateleira não encontrada.", "SHELF_NOT_FOUND");
          }

          const occupancy = await transactionRepository.shelfOccupancy(shelfId);
          if (occupancy.has_books || occupancy.has_decorations) {
            throw new AppError(
              409,
              "Só é possível excluir uma prateleira vazia. Transfira os itens manualmente antes.",
              "SHELF_NOT_EMPTY",
              { shelf_id: shelfId },
            );
          }

          await transactionRepository.deleteShelf(userId, shelfId);
          return { id: shelfId };
        },
        transactionOptions,
      );
    },

    async saveLayout(userId: number, rawBody: unknown) {
      const input = shelfLayoutSchema.parse(rawBody);
      const submittedShelfIds = input.shelves.map((shelf) => shelf.id);
      const submittedBookIds = input.shelves.flatMap((shelf) =>
        shelf.books.map((book) => book.id),
      );
      const submittedDecorationIds = input.shelves.flatMap((shelf) =>
        shelf.decorations.map((decoration) => decoration.id),
      );

      assertUniqueIds(submittedShelfIds, "prateleiras");
      assertUniqueIds(submittedBookIds, "livros");
      assertUniqueIds(submittedDecorationIds, "decorações");

      return withTransaction(
        db,
        async (transaction) => {
          await lockUserOrThrow(transaction, userId);
          const transactionRepository = shelfRepository(transaction);

          // Ordem determinística de bloqueio: usuário, prateleiras, livros e decorações.
          const currentShelves = await transactionRepository.shelvesForUpdate(userId);
          const currentBooks = await transactionRepository.booksForUpdate(userId);
          const currentDecorations = await transactionRepository.decorationsForUpdate(userId);

          assertSameIds(
            (currentShelves as ShelfRow[]).map((shelf) => Number(shelf.id)),
            submittedShelfIds,
            "prateleira",
          );
          assertSameIds(
            (currentBooks as BookPlacementRow[]).map((book) => Number(book.id)),
            submittedBookIds,
            "livro",
          );
          assertSameIds(
            (currentDecorations as DecorationPlacementRow[]).map((decoration) => Number(decoration.id)),
            submittedDecorationIds,
            "decoração posicionada",
          );

          const currentBooksById = new Map(
            (currentBooks as BookPlacementRow[]).map((book) => [Number(book.id), book]),
          );
          const currentDecorationsById = new Map(
            (currentDecorations as DecorationPlacementRow[]).map((decoration) => [Number(decoration.id), decoration]),
          );

          for (const shelf of input.shelves) {
            validateShelfLayoutOccupancy(shelf, currentDecorationsById);
          }

          for (const shelf of input.shelves) {
            for (const book of shelf.books) {
              const current = currentBooksById.get(book.id);
              if (!current) {
                throw new AppError(400, "Livro não pertence a esta organização.", "INVALID_LAYOUT_BOOK");
              }
              if (
                Number(current.shelf_id) !== shelf.id ||
                Number(current.shelf_position) !== book.position
              ) {
                const updated = await transactionRepository.updateBookPlacement(
                  userId,
                  book.id,
                  shelf.id,
                  book.position,
                );
                if (!updated) {
                  throw new AppError(409, "Um livro mudou durante o salvamento. Atualize a estante e tente novamente.", "SHELF_LAYOUT_CONFLICT");
                }
              }
            }

            for (const decoration of shelf.decorations) {
              const current = currentDecorationsById.get(decoration.id);
              if (!current) {
                throw new AppError(400, "Decoração não pertence a esta organização.", "INVALID_LAYOUT_DECORATION");
              }
              if (
                Number(current.shelf_id) !== shelf.id ||
                Number(current.position_start) !== decoration.position_start
              ) {
                const updated = await transactionRepository.updateDecorationPlacement(
                  userId,
                  decoration.id,
                  shelf.id,
                  decoration.position_start,
                );
                if (!updated) {
                  throw new AppError(409, "Uma decoração mudou durante o salvamento. Atualize a estante e tente novamente.", "SHELF_LAYOUT_CONFLICT");
                }
              }
            }
          }

          return { shelves: await transactionRepository.listForUser(userId) };
        },
        transactionOptions,
      );
    },
  };
}

