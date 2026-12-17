import {
  DECORATIONS,
  PAGES_PER_LEVEL,
  SHELF_CAPACITY,
  getDecorationSlotSize,
  getShelfOccupancySlots,
  type DecorationCatalogItem,
} from "@estante/shared";
import type { Database, TransactionOptions } from "../db";
import { AppError } from "../errors";
import { withTransaction } from "../transactions";
import { lockUserOrThrow } from "../user-lock";
import { buildOccupancyMap, canPlaceDecorationAt } from "../shelf/shelf-occupancy";
import { synchronizeUserDecorationUnlocks } from "./unlocks";
import { decorationsRepository } from "./decorations.repository";
import {
  addDecorationSchema,
  decorationFilterQuerySchema,
  type DecorationStatusFilter,
} from "./decorations.schemas";

function catalogItem(key: string) {
  return DECORATIONS.find((decoration) => decoration.id === key) ?? null;
}

function matchesFilter(
  item: DecorationCatalogItem,
  filter: DecorationStatusFilter | undefined,
): boolean {
  if (!filter || filter === "all") return true;
  if (filter === "unlocked") return item.unlocked;
  if (filter === "locked") return !item.unlocked;
  if (filter === "placed") return item.placed;
  return item.availableToPlace;
}

export function decorationsService(
  db: Database,
  transactionOptions: TransactionOptions = {},
) {
  return {
    async catalog(userId: number, rawQuery: unknown = {}) {
      const { status } = decorationFilterQuerySchema.parse(rawQuery ?? {});

      return withTransaction(
        db,
        async (transaction) => {
          await lockUserOrThrow(transaction, userId);
          const transactionRepository = decorationsRepository(transaction);
          const currentProgress = await synchronizeUserDecorationUnlocks(
            transaction,
            userId,
          );

          const [unlockedRows, placedRows] = await Promise.all([
            transactionRepository.listUnlocked(userId),
            transactionRepository.countPlacedByKey(userId),
          ]);

          const unlocked = new Map<string, string | Date>(
            unlockedRows.map((row) => [row.decoration_key, row.unlocked_at] as const),
          );
          const placed = new Map<string, number>(
            placedRows.map((row) => [row.decoration_key, Number(row.placed_count)] as const),
          );

          const allDecorations: DecorationCatalogItem[] = DECORATIONS.map((decoration) => {
            const rawUnlockedAt = unlocked.get(decoration.id) ?? null;
            const unlockedAt = rawUnlockedAt instanceof Date
              ? rawUnlockedAt.toISOString()
              : rawUnlockedAt;
            const placedCount = placed.get(decoration.id) ?? 0;
            const isUnlocked = unlocked.has(decoration.id);
            const isPlaced = placedCount > 0;
            return {
              ...decoration,
              unlocked: isUnlocked,
              unlockedAt,
              placed: isPlaced,
              placedCount,
              availableToPlace: isUnlocked && !isPlaced,
            };
          });

          const next = allDecorations.find((decoration) => !decoration.unlocked);
          const nextUnlock = next
            ? {
                id: next.id,
                name: next.name,
                level: next.level,
                asset: next.asset,
                slotSize: next.slotSize,
                displayWidth: next.displayWidth,
                shelfOffsetY: next.shelfOffsetY,
                ...(next.hangsOverFrontEdge ? { hangsOverFrontEdge: true } : {}),
                pagesToUnlock: Math.max(
                  0,
                  (next.level - 1) * PAGES_PER_LEVEL - currentProgress.totalPages,
                ),
              }
            : null;

          return {
            ...currentProgress,
            decorations: allDecorations.filter((item) => matchesFilter(item, status)),
            nextUnlock,
          };
        },
        transactionOptions,
      );
    },

    async add(userId: number, shelfId: number, rawBody: unknown) {
      const input = addDecorationSchema.parse(rawBody);
      const definition = catalogItem(input.decoration_key);
      if (!definition) {
        throw new AppError(404, "Decoração não encontrada no catálogo.", "DECORATION_NOT_FOUND");
      }

      return withTransaction(
        db,
        async (transaction) => {
          await lockUserOrThrow(transaction, userId);
          const transactionRepository = decorationsRepository(transaction);

          const shelf = await transactionRepository.findShelfForUpdate(userId, shelfId);
          if (!shelf) {
            throw new AppError(404, "Prateleira não encontrada.", "SHELF_NOT_FOUND");
          }

          if (!(await transactionRepository.isUnlocked(userId, definition.id))) {
            throw new AppError(
              403,
              `Esta decoração será desbloqueada no nível ${definition.level}.`,
              "DECORATION_LOCKED",
              { decoration_key: definition.id, required_level: definition.level },
            );
          }

          // Cada recompensa representa uma peça do inventário. Ela pode ser
          // retirada e reposicionada, mas não duplicada na mesma estante virtual.
          if (await transactionRepository.findPlacedByKey(userId, definition.id)) {
            throw new AppError(
              409,
              "Esta decoração já está posicionada. Retire-a antes de posicioná-la novamente.",
              "DECORATION_ALREADY_PLACED",
              { decoration_key: definition.id },
            );
          }

          const { bookPositions, decorations } =
            await transactionRepository.getShelfOccupancyForUpdate(userId, shelfId);
          const slotSize = getDecorationSlotSize(definition.id);
          const usedSlots = getShelfOccupancySlots(bookPositions.length, decorations);

          if (usedSlots + slotSize > SHELF_CAPACITY) {
            throw new AppError(
              409,
              "Não há capacidade física suficiente nesta prateleira. Transfira livros manualmente ou escolha outra prateleira.",
              "SHELF_CAPACITY_EXCEEDED",
              {
                shelf_id: shelfId,
                books: bookPositions.length,
                decorations: decorations.length + 1,
                rule: `ocupação <= ${SHELF_CAPACITY}`,
              },
            );
          }

          const occupied = buildOccupancyMap(
            { bookPositions, decorations },
            {
              shelfId,
              status: 409,
              capacityMessage:
                "A ocupação atual da prateleira apresenta posições conflitantes. Corrija a organização antes.",
              overlapMessage:
                "A ocupação atual da prateleira apresenta posições conflitantes. Corrija a organização antes.",
            },
          );

          if (!canPlaceDecorationAt(occupied, input.position_start, definition.id)) {
            throw new AppError(
              409,
              slotSize === 2
                ? "Esta decoração ocupa dois espaços consecutivos e não pode sobrepor outro item."
                : "A decoração não pode sobrepor outro item ou ultrapassar o limite da prateleira.",
              "SHELF_LAYOUT_OVERLAP",
              {
                shelf_id: shelfId,
                position_start: input.position_start,
                occupied_positions: Array.from({ length: slotSize }, (_, i) => input.position_start + i),
              },
            );
          }

          return transactionRepository.insertPlacement(
            userId,
            shelfId,
            definition.id,
            input.position_start,
          );
        },
        transactionOptions,
      );
    },

    async remove(userId: number, decorationId: number) {
      return withTransaction(
        db,
        async (transaction) => {
          await lockUserOrThrow(transaction, userId);
          const transactionRepository = decorationsRepository(transaction);

          const current = await transactionRepository.findPlacementForUpdate(userId, decorationId);
          if (!current) {
            throw new AppError(404, "Decoração posicionada não encontrada.", "DECORATION_PLACEMENT_NOT_FOUND");
          }
          await transactionRepository.deletePlacement(userId, decorationId);
          // O registro em user_unlocked_decorations é intencionalmente mantido.
          return { id: decorationId };
        },
        transactionOptions,
      );
    },
  };
}

