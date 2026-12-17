import {
  SHELF_CAPACITY,
  buildShelfOccupiedSlots,
  canPlaceBookAtPosition,
  canPlaceDecorationAtPosition,
  findFirstFreeDecorationStartOnShelf,
  getShelfOccupancySlots,
  type Shelf,
  type ShelfBookItem,
  type ShelfDecorationItem,
  type ShelfLayoutPayload,
} from "@estante/shared";

export type SelectedShelfItem =
  | { kind: "book"; shelfId: number; item: ShelfBookItem }
  | { kind: "decoration"; shelfId: number; item: ShelfDecorationItem };

export function getShelfOccupancy(shelf: Pick<Shelf, "books" | "decorations">): number {
  return getShelfOccupancySlots(shelf.books.length, shelf.decorations);
}

export function buildOccupiedSlots(shelf: Pick<Shelf, "books" | "decorations">): Set<number> {
  return buildShelfOccupiedSlots(
    shelf.books.map((b) => b.shelf_position),
    shelf.decorations,
  );
}

export function findFirstFreeDecorationStart(
  shelf: Pick<Shelf, "books" | "decorations">,
  decorationKey: string,
): number | null {
  return findFirstFreeDecorationStartOnShelf(
    shelf.books.map((b) => b.shelf_position),
    shelf.decorations,
    decorationKey,
  );
}

export function canPlaceBookAt(
  shelf: Shelf,
  position: number,
  movingBookId?: number,
): boolean {
  if (position < 1 || position > SHELF_CAPACITY) return false;
  const booksExcludingSelf = shelf.books
    .filter((b) => b.id !== movingBookId)
    .map((b) => b.shelf_position);
  return canPlaceBookAtPosition(booksExcludingSelf, shelf.decorations, position);
}

export function canPlaceDecorationAt(
  shelf: Shelf,
  positionStart: number,
  decorationKey: string,
  movingDecorationId?: number,
): boolean {
  const decorsExcludingSelf = shelf.decorations.filter(
    (d) => d.id !== movingDecorationId,
  );
  return canPlaceDecorationAtPosition(
    shelf.books.map((b) => b.shelf_position),
    decorsExcludingSelf,
    decorationKey,
    positionStart,
  );
}

export function moveSelectedItem(
  shelves: Shelf[],
  selected: SelectedShelfItem,
  targetShelfId: number,
  targetPosition: number,
): Shelf[] | null {
  const targetShelf = shelves.find((s) => s.id === targetShelfId);
  if (!targetShelf) return null;

  if (selected.kind === "book") {
    if (!canPlaceBookAt(targetShelf, targetPosition, selected.item.id)) {
      return null;
    }
    const movedBook: ShelfBookItem = {
      ...selected.item,
      shelf_position: targetPosition,
    };
    return shelves.map((shelf) => {
      const withoutBook = shelf.books.filter((b) => b.id !== selected.item.id);
      if (shelf.id !== targetShelfId) {
        return { ...shelf, books: withoutBook };
      }
      return {
        ...shelf,
        books: [...withoutBook, movedBook].sort(
          (a, b) => a.shelf_position - b.shelf_position,
        ),
      };
    });
  }

  if (
    !canPlaceDecorationAt(
      targetShelf,
      targetPosition,
      selected.item.decoration_key,
      selected.item.id,
    )
  ) {
    return null;
  }
  const movedDecor: ShelfDecorationItem = {
    ...selected.item,
    position_start: targetPosition,
  };
  return shelves.map((shelf) => {
    const withoutDecor = shelf.decorations.filter(
      (d) => d.id !== selected.item.id,
    );
    if (shelf.id !== targetShelfId) {
      return { ...shelf, decorations: withoutDecor };
    }
    return {
      ...shelf,
      decorations: [...withoutDecor, movedDecor].sort(
        (a, b) => a.position_start - b.position_start,
      ),
    };
  });
}

export function toShelfLayoutPayload(shelves: Shelf[]): ShelfLayoutPayload {
  return {
    shelves: shelves.map((shelf) => ({
      id: shelf.id,
      books: shelf.books.map((b) => ({
        id: b.id,
        position: b.shelf_position,
      })),
      decorations: shelf.decorations.map((d) => ({
        id: d.id,
        position_start: d.position_start,
      })),
    })),
  };
}
