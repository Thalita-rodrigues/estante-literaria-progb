import { useEffect, useState } from "react";
import { Lock, Plus, Trash2 } from "lucide-react";
import {
  DECORATIONS,
  formatNumber,
  type DecorationStatusFilter,
  type DecorationsCatalogResponse,
  type Shelf,
} from "@estante/shared";
import { api } from "../api";
import { assets } from "../assets";
import { getDecorationAssetUrl } from "../utils/decorations";
import {
  findFirstFreeDecorationStart,
  moveSelectedItem,
  toShelfLayoutPayload,
  type SelectedShelfItem,
} from "../utils/shelfLayout";
import { ShelfBoard } from "./ShelfBoard";

interface DecorationsPageProps {
  shelves: Shelf[];
  onRefresh: () => Promise<void>;
}

const FILTER_OPTIONS: Array<{ id: DecorationStatusFilter; label: string }> = [
  { id: "all", label: "Todos" },
  { id: "unlocked", label: "Desbloqueados" },
  { id: "placed", label: "Na estante" },
  { id: "locked", label: "Bloqueados" },
];

export function DecorationsPage({ shelves, onRefresh }: DecorationsPageProps) {
  const [filter, setFilter] = useState<DecorationStatusFilter>("all");
  const [catalog, setCatalog] = useState<DecorationsCatalogResponse | null>(null);
  const [selectedShelfId, setSelectedShelfId] = useState<number>(shelves[0]?.id ?? 0);
  const [selectedItem, setSelectedItem] = useState<SelectedShelfItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (shelves.length && !shelves.some((s) => s.id === selectedShelfId)) {
      setSelectedShelfId(shelves[0].id);
    }
  }, [shelves, selectedShelfId]);

  async function loadCatalog(status: DecorationStatusFilter) {
    try {
      const data = await api.decorationCatalog(status);
      setCatalog(data);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  useEffect(() => {
    void loadCatalog(filter);
  }, [filter, shelves]);

  const placedItems = shelves.flatMap((shelf) =>
    shelf.decorations.map((dec) => ({
      ...dec,
      shelfOrder: shelf.shelf_order,
      def: DECORATIONS.find((d) => d.id === dec.decoration_key),
    })),
  );

  const previewShelf =
    shelves.find((s) => s.id === selectedShelfId) ?? shelves[0] ?? null;

  async function handlePlace(decorationKey: string) {
    if (!previewShelf) return;
    const freeStart = findFirstFreeDecorationStart(previewShelf, decorationKey);
    if (freeStart === null) {
      setError(
        `A Prateleira ${previewShelf.shelf_order} não tem espaços livres. Selecione outra prateleira ou adicione uma nova na estante.`,
      );
      return;
    }

    setBusy(true);
    setError("");
    try {
      await api.addDecoration(previewShelf.id, decorationKey, freeStart);
      setSelectedItem(null);
      await onRefresh();
      await loadCatalog(filter);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove(decorationId: number) {
    setBusy(true);
    setError("");
    try {
      await api.removeDecoration(decorationId);
      setSelectedItem(null);
      await onRefresh();
      await loadCatalog(filter);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleMoveInPreview(targetShelfId: number, targetPosition: number) {
    if (!selectedItem || busy) return;
    const nextShelves = moveSelectedItem(
      shelves,
      selectedItem,
      targetShelfId,
      targetPosition,
    );
    if (!nextShelves) {
      setError("Não há espaço suficiente nessa posição.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      await api.saveShelfLayout(toShelfLayoutPayload(nextShelves));
      setSelectedItem(null);
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="editorial-panel page-panel">
      <img
        src={assets.ui.floralCantoSuperiorEsquerdo}
        alt=""
        className="panel-corner-floral is-top-left"
      />
      <img
        src={assets.ui.floralCantoSuperiorDireito}
        alt=""
        className="panel-corner-floral is-top-right"
      />

      <header className="page-hero-center">
        <span className="eyebrow-slogan page-eyebrow">DO SEU JEITO</span>
        <h1 className="page-title">Ateliê da sua estante.</h1>
        <img
          src={assets.ui.ramoFloralDivisor}
          alt=""
          className="editorial-floral-divider"
        />
      </header>

      <div className="editorial-panel decor-preview-box">
        <div className="decor-preview-header">
          <div>
            <span className="eyebrow-slogan">PRÉ-VISUALIZAÇÃO AO VIVO</span>
            <p className="meta-detail" style={{ margin: "0.2rem 0 0", fontSize: "0.8rem" }}>
              {selectedItem
                ? "Agora clique em uma posição livre (+) para mover o item selecionado."
                : "Clique em qualquer livro ou decoração na prateleira para reposicionar."}
            </p>
          </div>
          {shelves.length > 1 && (
            <label className="decor-shelf-select">
              <span className="meta-detail">Prateleira alvo:</span>
              <select
                value={previewShelf?.id ?? ""}
                onChange={(e) => {
                  setSelectedShelfId(Number(e.target.value));
                  setSelectedItem(null);
                }}
              >
                {shelves.map((s) => (
                  <option key={s.id} value={s.id}>
                    Prateleira {s.shelf_order}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {previewShelf && (
          <ShelfBoard
            shelf={previewShelf}
            editMode
            compact
            selectedItem={selectedItem}
            onSelectItem={(item) =>
              setSelectedItem((prev) =>
                prev?.kind === item.kind && prev.item.id === item.item.id
                  ? null
                  : item,
              )
            }
            onPlaceAtSlot={(shelfId, pos) => void handleMoveInPreview(shelfId, pos)}
          />
        )}
      </div>

      {error && (
        <p className="editorial-alert is-error" role="alert">
          {error}
        </p>
      )}

      <div className="decor-columns">
        <aside className="decor-sidebar">
          <div className="editorial-panel decor-placed-card">
            <h2>Na sua estante ({placedItems.length})</h2>
            <p className="decor-unlimited-note">
              Sem limite de itens: adicione quantos quiser.
            </p>

            {placedItems.length === 0 ? (
              <p className="meta-detail decor-empty-note">
                Nenhuma decoração posicionada ainda.
              </p>
            ) : (
              <ul className="decor-placed-list">
                {placedItems.map((item) => (
                  <li key={item.id} className="decor-placed-row">
                    <img
                      src={getDecorationAssetUrl(item.def?.asset ?? "")}
                      alt=""
                      className="decor-placed-thumb"
                    />
                    <div className="decor-placed-info">
                      <strong>{item.def?.name ?? item.decoration_key}</strong>
                      <small className="meta-detail">
                        Prateleira {item.shelfOrder} · pos. {item.position_start}
                      </small>
                    </div>
                    <button
                      type="button"
                      className="editorial-danger-link"
                      onClick={() => void handleRemove(item.id)}
                      disabled={busy}
                      aria-label={`Remover ${item.def?.name ?? item.decoration_key}`}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {catalog?.nextUnlock && (
            <div className="editorial-panel decor-next-card">
              <span className="eyebrow-slogan page-eyebrow">PRÓXIMA RECOMPENSA</span>
              <div className="decor-next-body">
                <img
                  src={getDecorationAssetUrl(catalog.nextUnlock.asset)}
                  alt={catalog.nextUnlock.name}
                  className="decor-next-img"
                />
                <div>
                  <strong>{catalog.nextUnlock.name}</strong>
                  <p className="meta-detail">
                    Nível {catalog.nextUnlock.level} · faltam{" "}
                    {formatNumber(catalog.nextUnlock.pagesToUnlock)} páginas
                  </p>
                </div>
              </div>
            </div>
          )}
        </aside>

        <div className="decor-catalog-col">
          <div className="decor-catalog-top">
            <h2>Coleção de detalhes</h2>
            <div className="editorial-filter-group" role="tablist" aria-label="Filtrar decorações">
              {FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === opt.id}
                  className={`editorial-filter-pill ${filter === opt.id ? "is-active" : ""}`}
                  onClick={() => setFilter(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="decor-catalog-grid">
            {(catalog?.decorations ?? []).map((item) => {
              const placedInstance = previewShelf?.decorations.find(
                (d) => d.decoration_key === item.id,
              );

              return (
                <article
                  key={item.id}
                  className={`editorial-panel decor-item-card ${!item.unlocked ? "is-locked" : ""}`}
                >
                  <div className="decor-item-art">
                    <img
                      src={getDecorationAssetUrl(item.asset)}
                      alt={item.name}
                    />
                  </div>

                  <h3 className="decor-item-name">{item.name}</h3>
                  {item.description && (
                    <p className="decor-item-desc">{item.description}</p>
                  )}

                  {item.unlocked ? (
                    <div
                      className={`decor-item-actions ${placedInstance ? "is-placed" : ""}`}
                    >
                      <button
                        type="button"
                        className="editorial-primary-btn is-small"
                        onClick={() => void handlePlace(item.id)}
                        disabled={busy}
                      >
                        <Plus size={14} aria-hidden="true" />
                        <span>Colocar</span>
                      </button>

                      {placedInstance && (
                        <button
                          type="button"
                          className="editorial-nav-btn is-small"
                          onClick={() => void handleRemove(placedInstance.id)}
                          disabled={busy}
                        >
                          Remover
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="decor-lock-badge">
                      <Lock size={13} aria-hidden="true" />
                      <span className="meta-detail">
                        Nível {item.level} · {formatNumber((item.level - 1) * 250)} pág.
                      </span>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
