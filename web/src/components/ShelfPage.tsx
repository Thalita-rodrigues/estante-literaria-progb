import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  Columns2,
  Move,
  Pencil,
  Plus,
  Rows3,
  X,
} from "lucide-react";
import {
  formatNumber,
  type Book,
  type Profile,
  type Shelf,
  type ShelfBookItem,
} from "@estante/shared";
import { api } from "../api";
import { assets } from "../assets";
import {
  moveSelectedItem,
  toShelfLayoutPayload,
  type SelectedShelfItem,
} from "../utils/shelfLayout";
import { AuthenticatedCover } from "./AuthenticatedCover";
import type { NavPageId } from "./PageHeader";
import { ShelfBoard } from "./ShelfBoard";

interface ShelfPageProps {
  profile: Profile;
  shelves: Shelf[];
  books: Book[];
  onNavigate: (page: NavPageId) => void;
  onSelectBook: (book: ShelfBookItem | Book) => void;
  onRefresh: () => Promise<void>;
}

const LEVEL_TITLES = [
  "Leitora iniciante",
  "Caçadora de histórias",
  "Exploradora de histórias",
  "Guardiã de páginas",
  "Colecionadora de mundos",
];

function getLevelSubtitle(level: number): string {
  return LEVEL_TITLES[Math.min(level - 1, LEVEL_TITLES.length - 1)] ?? "Mestra da estante";
}

export function ShelfPage({
  profile,
  shelves,
  books,
  onNavigate,
  onSelectBook,
  onRefresh,
}: ShelfPageProps) {
  const [editMode, setEditMode] = useState(false);
  const [draftShelves, setDraftShelves] = useState<Shelf[]>(shelves);
  const [selectedItem, setSelectedItem] = useState<SelectedShelfItem | null>(null);
  const [mobileView, setMobileView] = useState<"detailed" | "compact">("detailed");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!editMode) {
      setDraftShelves(shelves);
      setSelectedItem(null);
    }
  }, [shelves, editMode]);

  const firstName = profile.name.trim().split(/\s+/)[0] || "Leitora";
  const activeShelves = editMode ? draftShelves : shelves;

  const currentReading =
    books.find((b) => b.pages_read > 0 && (!b.total_pages || b.pages_read < b.total_pages)) ??
    books[0] ??
    null;

  async function handleAddShelf() {
    setBusy(true);
    setError("");
    try {
      await api.createShelf();
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteShelf(shelfId: number) {
    setBusy(true);
    setError("");
    try {
      await api.deleteShelf(shelfId);
      setDraftShelves((prev) => prev.filter((s) => s.id !== shelfId));
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function handlePlaceAtSlot(targetShelfId: number, targetPosition: number) {
    if (!selectedItem) return;
    const next = moveSelectedItem(draftShelves, selectedItem, targetShelfId, targetPosition);
    if (!next) {
      setError("Não há espaço suficiente nessa posição.");
      return;
    }
    setError("");
    setDraftShelves(next);
    setSelectedItem(null);
  }

  async function handleSaveLayout() {
    setBusy(true);
    setError("");
    try {
      await api.saveShelfLayout(toShelfLayoutPayload(draftShelves));
      setEditMode(false);
      setSelectedItem(null);
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function handleCancelEdit() {
    setEditMode(false);
    setSelectedItem(null);
    setDraftShelves(shelves);
    setError("");
  }

  return (
    <div className="shelf-page">
      <section className="editorial-panel shelf-hero-panel">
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

        <div className="shelf-hero-top">
          <div className="shelf-hero-copy">
            <span className="eyebrow-slogan shelf-eyebrow-indigo">
              BEM-VINDA AO SEU REFÚGIO
            </span>
            <h1 className="shelf-hero-title">Seu mundo de histórias, {firstName}.</h1>
            <p className="shelf-hero-subtitle">
              Acompanhe suas leituras e deixe seu cantinho cada vez mais seu.
            </p>
          </div>

          <div className="shelf-hero-buttons">
            <button
              type="button"
              className="editorial-pink-btn"
              onClick={() => onNavigate("decor")}
            >
              <span>Personalizar</span>
              <Pencil size={14} aria-hidden="true" />
            </button>

            <button
              type="button"
              className={`editorial-nav-btn ${editMode ? "is-active" : ""}`}
              onClick={() => {
                if (editMode) {
                  handleCancelEdit();
                } else {
                  setDraftShelves(shelves);
                  setEditMode(true);
                  setError("");
                }
              }}
            >
              <Move size={14} aria-hidden="true" />
              <span>Modo de edição</span>
            </button>

            <button
              type="button"
              className="editorial-nav-btn shelf-mobile-view-btn"
              onClick={() =>
                setMobileView((prev) => (prev === "detailed" ? "compact" : "detailed"))
              }
              aria-label="Alternar visualização mobile da estante"
            >
              {mobileView === "detailed" ? (
                <>
                  <Columns2 size={14} aria-hidden="true" />
                  <span>Visão compacta</span>
                </>
              ) : (
                <>
                  <Rows3 size={14} aria-hidden="true" />
                  <span>Visão detalhada</span>
                </>
              )}
            </button>
          </div>
        </div>

        {editMode && (
          <div className="shelf-edit-banner" role="region" aria-label="Controles do modo de edição">
            <p className="shelf-edit-hint">
              {selectedItem
                ? "Agora toque em uma posição livre (+) para mover o item selecionado."
                : "Selecione um livro ou decoração na prateleira para reposicionar."}
            </p>
            <div className="shelf-edit-actions">
              <button
                type="button"
                className="editorial-nav-btn"
                onClick={handleCancelEdit}
                disabled={busy}
              >
                <X size={14} aria-hidden="true" />
                <span>Cancelar</span>
              </button>
              <button
                type="button"
                className="editorial-primary-btn"
                onClick={handleSaveLayout}
                disabled={busy}
              >
                <Check size={14} aria-hidden="true" />
                <span>{busy ? "Salvando…" : "Salvar layout"}</span>
              </button>
            </div>
          </div>
        )}

        {error && (
          <p className="editorial-alert is-error" role="alert">
            {error}
          </p>
        )}

        <div className="shelf-boards-stack">
          {activeShelves.map((shelf) => (
            <ShelfBoard
              key={shelf.id}
              shelf={shelf}
              editMode={editMode}
              compact={mobileView === "compact"}
              selectedItem={selectedItem}
              canDeleteShelf={activeShelves.length > 1}
              onBookClick={onSelectBook}
              onSelectItem={setSelectedItem}
              onPlaceAtSlot={handlePlaceAtSlot}
              onDeleteShelf={handleDeleteShelf}
            />
          ))}
        </div>

        {!editMode && (
          <div className="shelf-ghost-preview">
            <div className="shelf-ghost-board" aria-hidden="true">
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

            <button
              type="button"
              className="shelf-add-btn"
              onClick={handleAddShelf}
              disabled={busy}
            >
              <Plus size={15} aria-hidden="true" />
              <span>{busy ? "Adicionando…" : "Adicione outra prateleira"}</span>
            </button>
          </div>
        )}
      </section>

      <section className="shelf-bottom-grid" aria-label="Resumo e destaques">
        <article className="editorial-panel shelf-stat-card">
          <div className="shelf-stat-metrics">
            <div className="shelf-stat-col">
              <span className="stat-dot is-green" aria-hidden="true" />
              <strong>{formatNumber(profile.totalPages)}</strong>
              <small>páginas lidas</small>
            </div>
            <div className="shelf-stat-col">
              <span className="stat-dot is-pink" aria-hidden="true" />
              <strong>{formatNumber(profile.totalBooks)}</strong>
              <small>livros na estante</small>
            </div>
            <div className="shelf-stat-col">
              <span className="stat-dot is-indigo" aria-hidden="true" />
              <strong>{formatNumber(profile.finishedBooks)}</strong>
              <small>leituras concluídas</small>
            </div>
          </div>

          <div className="shelf-level-block">
            <div className="shelf-level-hex" aria-hidden="true">
              <span>{profile.level}</span>
            </div>
            <div className="shelf-level-info">
              <strong>Nível {profile.level}</strong>
              <small>{getLevelSubtitle(profile.level)}</small>
            </div>
          </div>

          <div className="editorial-progress-track">
            <div
              className="editorial-progress-fill"
              style={{ width: `${profile.percent}%` }}
            />
          </div>
          <p className="shelf-level-next">
            Mais {formatNumber(profile.pagesToNext)} páginas para o próximo nível
          </p>
        </article>

        <article className="editorial-panel shelf-current-card">
          <div className="shelf-current-header">
            <h2>Entre capítulos</h2>
          </div>

          {currentReading ? (
            <div className="shelf-current-body">
              <button
                type="button"
                className="shelf-current-cover-btn"
                onClick={() => onSelectBook(currentReading)}
                aria-label={`Abrir ${currentReading.title}`}
              >
                <AuthenticatedCover
                  bookId={currentReading.id}
                  title={currentReading.title}
                  author={currentReading.author}
                  coverUrl={currentReading.cover_url}
                  externalCoverUrl={currentReading.external_cover_url}
                  spineColor={currentReading.spine_color}
                  quoteCardColor={currentReading.quote_card_color}
                />
              </button>

              <div className="shelf-current-meta">
                <h3>{currentReading.title}</h3>
                <p>{currentReading.author ?? "Autor não informado"}</p>
                <div className="editorial-progress-track">
                  <div
                    className="editorial-progress-fill"
                    style={{
                      width: `${
                        currentReading.total_pages
                          ? Math.min(100, (currentReading.pages_read / currentReading.total_pages) * 100)
                          : 0
                      }%`,
                    }}
                  />
                </div>
                <span className="meta-detail shelf-current-pages">
                  {formatNumber(currentReading.pages_read)} de{" "}
                  {currentReading.total_pages ? formatNumber(currentReading.total_pages) : "—"}{" "}
                  páginas
                </span>
                <button
                  type="button"
                  className="editorial-link-btn"
                  onClick={() => onNavigate("books")}
                >
                  <span>Todas as leituras</span>
                  <ArrowUpRight size={14} aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : (
            <div className="shelf-current-empty">
              <p>Adicione seu primeiro livro para acompanhar sua leitura aqui.</p>
              <button
                type="button"
                className="editorial-link-btn"
                onClick={() => onNavigate("books")}
              >
                <span>Todas as leituras</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </button>
            </div>
          )}
        </article>

        <article className="editorial-panel shelf-achievements-card">
          <div className="shelf-achievements-copy">
            <h2>Cada página lida faz seu cantinho florescer.</h2>
            <button
              type="button"
              className="editorial-outline-btn"
              onClick={() => onNavigate("decor")}
            >
              <span>Veja suas conquistas</span>
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          </div>
          <img
            src={assets.ui.pilhaDeLivros}
            alt="Pilha ilustrada de livros"
            className="shelf-achievements-art"
          />
        </article>

        <article className="editorial-panel shelf-quote-card">
          <span className="surprise-quote-mark" aria-hidden="true">
            “
          </span>
          <blockquote>
            Sempre imaginei que o paraíso fosse uma espécie de biblioteca.”
          </blockquote>
          <cite className="eyebrow-slogan">— JORGE LUIS BORGES</cite>
          <img
            src={assets.ui.livroAbertoFolha}
            alt=""
            className="shelf-quote-art"
          />
        </article>
      </section>
    </div>
  );
}
