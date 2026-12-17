import type { CSSProperties } from "react";
import { Trash2 } from "lucide-react";
import { DECORATIONS, SHELF_CAPACITY, getDecorationSlotSize } from "@estante/shared";
import type { Shelf, ShelfBookItem, ShelfDecorationItem } from "@estante/shared";
import { assets } from "../assets";
import { getDecorationAssetUrl } from "../utils/decorations";
import {
  canPlaceBookAt,
  canPlaceDecorationAt,
  getShelfOccupancy,
  type SelectedShelfItem,
} from "../utils/shelfLayout";

interface ShelfBoardProps {
  shelf: Shelf;
  editMode?: boolean;
  compact?: boolean;
  selectedItem?: SelectedShelfItem | null;
  canDeleteShelf?: boolean;
  onBookClick?: (book: ShelfBookItem) => void;
  onSelectItem?: (item: SelectedShelfItem) => void;
  onPlaceAtSlot?: (shelfId: number, position: number) => void;
  onDeleteShelf?: (shelfId: number) => void;
}

const SLOTS = Array.from({ length: SHELF_CAPACITY }, (_, i) => i + 1);

export function ShelfBoard({
  shelf,
  editMode = false,
  compact = false,
  selectedItem = null,
  canDeleteShelf = false,
  onBookClick,
  onSelectItem,
  onPlaceAtSlot,
  onDeleteShelf,
}: ShelfBoardProps) {
  const occupancy = getShelfOccupancy(shelf);
  const isEmpty = shelf.books.length === 0 && shelf.decorations.length === 0;

  return (
    <div className={`shelf-unit ${compact ? "is-compact" : ""}`}>
      {editMode && (
        <div className="shelf-unit-toolbar">
          <span className="meta-detail shelf-unit-label">
            Prateleira {shelf.shelf_order} · {occupancy}/{SHELF_CAPACITY} espaços
          </span>
          {canDeleteShelf && isEmpty && onDeleteShelf && (
            <button
              type="button"
              className="editorial-danger-link"
              onClick={() => onDeleteShelf(shelf.id)}
            >
              <Trash2 size={14} aria-hidden="true" />
              <span>Remover prateleira vazia</span>
            </button>
          )}
        </div>
      )}

      <div className={`shelf-scroll-track ${compact ? "is-compact" : ""}`}>
        <div className="shelf-stage">
          <div className="shelf-slots-grid">
            {SLOTS.map((slot) => {
              const book = shelf.books.find((b) => b.shelf_position === slot);
              const decorStart = shelf.decorations.find(
                (d) => d.position_start === slot,
              );
              const coveredByDecor = shelf.decorations.some(
                (d) => slot > d.position_start && slot < d.position_start + getDecorationSlotSize(d.decoration_key),
              );

              if (coveredByDecor) {
                return null;
              }

              if (decorStart) {
                const def = DECORATIONS.find(
                  (item) => item.id === decorStart.decoration_key,
                );
                const slotSize = getDecorationSlotSize(decorStart.decoration_key);
                const hangsOverFrontEdge = Boolean(def?.hangsOverFrontEdge);
                const imgClass = [
                  "shelf-decor-img",
                  `is-span-${slotSize}`,
                  `decor-${decorStart.decoration_key}`,
                  hangsOverFrontEdge ? "is-front-edge-hanging" : "",
                ]
                  .filter(Boolean)
                  .join(" ");
                const imageStyle = {
                  "--decoration-display-width": `${def?.displayWidth ?? 68}px`,
                  "--decoration-shelf-offset-y": `${def?.shelfOffsetY ?? 0}px`,
                } as CSSProperties;
                const isSelected =
                  selectedItem?.kind === "decoration" &&
                  selectedItem.item.id === decorStart.id;

                return (
                  <div
                    key={`decor-${decorStart.id}`}
                    className={`shelf-slot is-decor-span is-span-${slotSize} ${hangsOverFrontEdge ? "is-front-edge-hanging" : ""} ${isSelected ? "is-selected" : ""}`}
                    style={{ gridColumn: `${slot} / span ${slotSize}` }}
                  >
                    {editMode ? (
                      <button
                        type="button"
                        className={`shelf-decor-btn ${isSelected ? "is-selected" : ""}`}
                        onClick={() =>
                          onSelectItem?.({
                            kind: "decoration",
                            shelfId: shelf.id,
                            item: decorStart,
                          })
                        }
                        title={`Mover ${def?.name ?? decorStart.decoration_key}`}
                      >
                        <img
                          src={getDecorationAssetUrl(def?.asset ?? "")}
                          alt={def?.name ?? decorStart.decoration_key}
                          className={imgClass}
                          style={imageStyle}
                        />
                      </button>
                    ) : (
                      <div
                        className="shelf-decor-display"
                        title={def?.name ?? decorStart.decoration_key}
                      >
                        <img
                          src={getDecorationAssetUrl(def?.asset ?? "")}
                          alt={def?.name ?? decorStart.decoration_key}
                          className={imgClass}
                          style={imageStyle}
                        />
                      </div>
                    )}
                  </div>
                );
              }

              if (book) {
                const isSelected =
                  selectedItem?.kind === "book" && selectedItem.item.id === book.id;

                return (
                  <div
                    key={`book-${book.id}`}
                    className={`shelf-slot ${isSelected ? "is-selected" : ""}`}
                    style={{ gridColumn: `${slot} / span 1` }}
                  >
                    <button
                      type="button"
                      className={`shelf-book-spine size-${book.spine_size} ${isSelected ? "is-selected" : ""}`}
                      style={
                        {
                          "--spine-color": book.spine_color || "#8d5557",
                        } as CSSProperties
                      }
                      onClick={() => {
                        if (editMode) {
                          onSelectItem?.({
                            kind: "book",
                            shelfId: shelf.id,
                            item: book,
                          });
                        } else {
                          onBookClick?.(book);
                        }
                      }}
                      title={`${book.title}${book.author ? ` — ${book.author}` : ""}`}
                      aria-label={
                        editMode ? `Selecionar ${book.title} para mover` : `Abrir ${book.title}`
                      }
                    >
                      <span className="shelf-spine-ornament" aria-hidden="true">✦</span>
                      <span className="shelf-spine-band" aria-hidden="true" />
                      <span className="shelf-spine-title">{book.title}</span>
                      <span className="shelf-spine-band" aria-hidden="true" />
                      <span className="shelf-spine-author">
                        {book.author?.split(" ").slice(-1)[0] ?? "✦"}
                      </span>
                    </button>
                  </div>
                );
              }

              const canDropHere =
                editMode &&
                selectedItem &&
                (selectedItem.kind === "book"
                  ? canPlaceBookAt(shelf, slot, selectedItem.item.id)
                  : canPlaceDecorationAt(shelf, slot, selectedItem.item.decoration_key, selectedItem.item.id));

              return (
                <div
                  key={`empty-${slot}`}
                  className="shelf-slot is-empty"
                  style={{ gridColumn: `${slot} / span 1` }}
                >
                  {editMode && selectedItem && (
                    <button
                      type="button"
                      className={`shelf-slot-target ${canDropHere ? "is-valid" : "is-invalid"}`}
                      disabled={!canDropHere}
                      onClick={() => canDropHere && onPlaceAtSlot?.(shelf.id, slot)}
                      aria-label={`Mover para espaço ${slot}`}
                      title={
                        canDropHere
                          ? `Mover para posição ${slot}`
                          : "Sem espaço suficiente aqui"
                      }
                    >
                      {canDropHere ? `+${slot}` : "×"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="shelf-wood-assembly" aria-hidden="true">
            <div className="shelf-board-row">
              <img src={assets.shelf.boardLeftEnd} alt="" className="shelf-board-end" />
              <div
                className="shelf-board-center"
                style={{ backgroundImage: `url(${assets.shelf.boardCenterTile})` }}
              />
              <img src={assets.shelf.boardRightEnd} alt="" className="shelf-board-end" />
            </div>
            <div className="shelf-brackets-row">
              <img src={assets.shelf.bracketLeft} alt="" className="shelf-bracket is-left" />
              <img src={assets.shelf.bracketRight} alt="" className="shelf-bracket is-right" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
