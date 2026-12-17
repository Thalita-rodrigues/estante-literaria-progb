import {
  SHELF_CAPACITY,
  getDecorationSlotSize,
  getShelfOccupancySlots,
  type ShelfOccupancyDecoration,
} from "@estante/shared";
import { AppError } from "../errors";

export interface ShelfOccupancyInput {
  bookPositions: number[];
  decorations: ShelfOccupancyDecoration[];
}

export function assertShelfCapacity(
  usedSlots: number,
  options: {
    shelfId?: number;
    status?: number;
    capacityMessage: string;
    capacityDetails?: Record<string, unknown>;
  },
): void {
  if (usedSlots <= SHELF_CAPACITY) return;

  throw new AppError(
    options.status ?? 409,
    options.capacityMessage,
    "SHELF_CAPACITY_EXCEEDED",
    options.capacityDetails ?? {
      ...(options.shelfId !== undefined ? { shelf_id: options.shelfId } : {}),
      rule: `ocupação <= ${SHELF_CAPACITY}`,
    },
  );
}

/**
 * Constrói o mapa de ocupação física (posições 1..SHELF_CAPACITY) validando
 * a capacidade máxima de 12 espaços e a ausência de sobreposição entre itens.
 */
export function buildOccupancyMap(
  input: ShelfOccupancyInput,
  options: {
    shelfId?: number;
    status?: number;
    capacityMessage: string;
    overlapMessage: string;
    invalidRangeMessage?: string;
    invalidRangeCode?: string;
    capacityDetails?: Record<string, unknown>;
  },
): boolean[] {
  const status = options.status ?? 409;
  const occupied = Array<boolean>(SHELF_CAPACITY + 1).fill(false);

  assertShelfCapacity(
    getShelfOccupancySlots(input.bookPositions.length, input.decorations),
    options,
  );

  for (const position of input.bookPositions) {
    if (position < 1 || position > SHELF_CAPACITY || occupied[position]) {
      throw new AppError(
        status,
        options.invalidRangeMessage ?? options.overlapMessage,
        position < 1 || position > SHELF_CAPACITY
          ? (options.invalidRangeCode ?? "SHELF_INTEGRITY_CONFLICT")
          : "SHELF_LAYOUT_OVERLAP",
        options.shelfId !== undefined ? { shelf_id: options.shelfId, position } : undefined,
      );
    }
    occupied[position] = true;
  }

  for (const decoration of input.decorations) {
    const start = decoration.position_start;
    const slotSize = getDecorationSlotSize(decoration.decoration_key);
    const end = start + slotSize - 1;
    const outOfRange = start < 1 || end > SHELF_CAPACITY;
    let overlaps = false;

    if (!outOfRange) {
      for (let slot = start; slot <= end; slot += 1) {
        if (occupied[slot]) {
          overlaps = true;
          break;
        }
      }
    }

    if (outOfRange || overlaps) {
      throw new AppError(
        status,
        options.invalidRangeMessage ?? options.overlapMessage,
        outOfRange
          ? (options.invalidRangeCode ?? "SHELF_INTEGRITY_CONFLICT")
          : "SHELF_LAYOUT_OVERLAP",
        options.shelfId !== undefined
          ? {
              shelf_id: options.shelfId,
              position_start: start,
              occupied_positions: Array.from({ length: slotSize }, (_, i) => start + i),
            }
          : undefined,
      );
    }

    for (let slot = start; slot <= end; slot += 1) {
      occupied[slot] = true;
    }
  }

  return occupied;
}

export function findFirstFreeSlot(occupied: boolean[]): number | null {
  for (let position = 1; position <= SHELF_CAPACITY; position += 1) {
    if (!occupied[position]) return position;
  }
  return null;
}

export function canPlaceDecorationAt(
  occupied: boolean[],
  positionStart: number,
  decorationKey: string,
): boolean {
  const slotSize = getDecorationSlotSize(decorationKey);
  if (positionStart < 1 || positionStart + slotSize - 1 > SHELF_CAPACITY) {
    return false;
  }
  for (let offset = 0; offset < slotSize; offset += 1) {
    if (occupied[positionStart + offset]) return false;
  }
  return true;
}
