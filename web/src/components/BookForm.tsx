import { useState } from "react";
import type { FormEvent } from "react";
import { ArrowLeft, Check, PenLine, Search, Upload } from "lucide-react";
import { emptyBook, type Book, type BookInput, type CatalogBook } from "@estante/shared";
import { api } from "../api";
import { extractDominantColorFromBlob } from "../utils/extractCoverColor";
import { Modal } from "./Modal";

interface BookFormProps {
  book?: Book;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

const DEFAULT_QUOTE_COLOR = "#d96b84";

export function BookForm({ book, onClose, onSaved }: BookFormProps) {
  const [data, setData] = useState<BookInput>(
    book
      ? {
          ...book,
          quote_card_color: book.quote_card_color || DEFAULT_QUOTE_COLOR,
        }
      : {
          ...emptyBook,
          quote_card_color: DEFAULT_QUOTE_COLOR,
        },
  );
  const [mode, setMode] = useState<"search" | "manual">(book ? "manual" : "search");
  const [q, setQ] = useState("");
  const [results, setResults] = useState<CatalogBook[]>([]);
  const [searched, setSearched] = useState(false);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const field = <K extends keyof BookInput>(k: K, v: BookInput[K]) =>
    setData((prev) => ({ ...prev, [k]: v }));

  async function handleSearch(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      setResults(await api.catalog(q));
      setSearched(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      let extractedSpineColor: string | null = null;
      if (coverFile) {
        extractedSpineColor = await extractDominantColorFromBlob(coverFile);
      }

      const payload: BookInput = {
        ...data,
        spine_color: extractedSpineColor ?? data.spine_color,
      };
      const saved = await api.saveBook(payload, book?.id);

      if (coverFile) {
        await api.uploadBookCover(saved.id, coverFile, coverFile.type, coverFile.name);
      } else if (!book && data.cover_url && data.cover_url.startsWith("http")) {
        const imported = await api.importBookCover(saved.id).catch(() => null);
        if (imported) {
          const blob = await api.fetchBookCoverBlob(saved.id).catch(() => null);
          if (blob) {
            const apiColor = await extractDominantColorFromBlob(blob);
            if (apiColor) {
              await api.saveBook({ ...payload, spine_color: apiColor }, saved.id).catch(() => undefined);
            }
          }
        }
      }

      await onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={book ? "Editar livro" : "Uma nova história"}
      onClose={onClose}
      wide
    >
      {!book && (
        <div className="editorial-segmented" role="tablist" aria-label="Modo de cadastro">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "search"}
            className={`editorial-segmented-btn ${mode === "search" ? "is-active" : ""}`}
            onClick={() => setMode("search")}
          >
            <Search size={15} aria-hidden="true" />
            <span>Buscar livro</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "manual"}
            className={`editorial-segmented-btn ${mode === "manual" ? "is-active" : ""}`}
            onClick={() => setMode("manual")}
          >
            <PenLine size={15} aria-hidden="true" />
            <span>Cadastrar manualmente</span>
          </button>
        </div>
      )}

      {error && (
        <p className="editorial-alert is-error" role="alert">
          {error}
        </p>
      )}

      {mode === "search" ? (
        <div className="book-search-pane">
          <p className="book-search-lead">
            Encontre um título ou autor na Open Library e dê a ele um lugar na sua estante.
          </p>

          <form onSubmit={handleSearch} className="book-search-row">
            <label className="editorial-search-box is-grow">
              <Search size={16} aria-hidden="true" />
              <input
                aria-label="Título, autor ou ISBN"
                placeholder="Título, autor ou ISBN…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                minLength={2}
                maxLength={120}
                required
              />
            </label>
            <button type="submit" className="editorial-primary-btn" disabled={busy}>
              {busy ? "Buscando…" : "Buscar"}
            </button>
          </form>

          <div className="book-search-results-box">
            {!searched && results.length === 0 && (
              <p className="book-search-placeholder">
                Os resultados da pesquisa aparecerão aqui.
              </p>
            )}

            {searched && results.length === 0 && (
              <div className="book-search-empty">
                <p>Nenhum resultado por aqui.</p>
                <button
                  type="button"
                  className="editorial-nav-btn"
                  onClick={() => {
                    setData({
                      ...emptyBook,
                      title: q,
                      quote_card_color: DEFAULT_QUOTE_COLOR,
                    });
                    setMode("manual");
                  }}
                >
                  Cadastrar esse livro manualmente
                </button>
              </div>
            )}

            {results.map((r, idx) => (
              <button
                type="button"
                className="book-catalog-item"
                key={`${r.source_provider}:${r.source_id || idx}`}
                onClick={() => {
                  setData({
                    ...emptyBook,
                    ...r,
                    quote_card_color: DEFAULT_QUOTE_COLOR,
                  });
                  setMode("manual");
                  setError("");
                }}
              >
                <div className="book-catalog-thumb">
                  {r.cover_url ? (
                    <img
                      src={r.cover_url}
                      alt=""
                      onError={(e) => {
                        e.currentTarget.style.visibility = "hidden";
                      }}
                    />
                  ) : (
                    <span>✦</span>
                  )}
                </div>
                <div className="book-catalog-info">
                  <strong>{r.title}</strong>
                  <span>{r.author ?? "Autor não informado"}</span>
                  <small className="meta-detail">
                    {r.total_pages
                      ? `${r.total_pages} páginas estimadas`
                      : "Complete os dados da edição"}
                    {" · Open Library"}
                  </small>
                </div>
                <Check size={17} aria-hidden="true" />
              </button>
            ))}
          </div>

          <p className="book-search-footnote">
            A busca depende de internet. O cadastro manual fica sempre disponível.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSave} className="editorial-form-stack">
          <label className="editorial-field">
            <span className="editorial-field-label">Título</span>
            <input
              value={data.title}
              onChange={(e) => field("title", e.target.value)}
              required
              maxLength={300}
              placeholder="Qual história você vai guardar?"
            />
          </label>

          <div className="editorial-form-grid">
            <label className="editorial-field">
              <span className="editorial-field-label">Autor</span>
              <input
                value={data.author ?? ""}
                onChange={(e) => field("author", e.target.value)}
                maxLength={300}
              />
            </label>

            <label className="editorial-field">
              <span className="editorial-field-label">
                Editora <small className="meta-detail">(opcional)</small>
              </span>
              <input
                value={data.publisher ?? ""}
                onChange={(e) => field("publisher", e.target.value)}
                maxLength={200}
              />
            </label>
          </div>

          <div className="editorial-form-grid">
            <label className="editorial-field">
              <span className="editorial-field-label">
                Total de páginas <small className="meta-detail">(opcional)</small>
              </span>
              <input
                type="number"
                min="1"
                max="1000000"
                value={data.total_pages ?? ""}
                onChange={(e) =>
                  field(
                    "total_pages",
                    e.target.value ? Number(e.target.value) : null,
                  )
                }
              />
            </label>

            <label className="editorial-field">
              <span className="editorial-field-label">Páginas lidas</span>
              <input
                type="number"
                min="0"
                max={data.total_pages ?? 1000000}
                value={data.pages_read}
                required
                onChange={(e) => field("pages_read", Number(e.target.value))}
              />
            </label>
          </div>

          <div className="editorial-form-grid">
            <label className="editorial-field">
              <span className="editorial-field-label">Cor do card de citação</span>
              <div className="editorial-color-box">
                <input
                  type="color"
                  value={data.quote_card_color || DEFAULT_QUOTE_COLOR}
                  onChange={(e) => field("quote_card_color", e.target.value)}
                />
                <span className="meta-detail">
                  {(data.quote_card_color || DEFAULT_QUOTE_COLOR).toLowerCase()}
                </span>
              </div>
            </label>

            <label className="editorial-field">
              <span className="editorial-field-label">Tamanho da lombada</span>
              <select
                value={data.spine_size}
                onChange={(e) =>
                  field("spine_size", e.target.value as BookInput["spine_size"])
                }
              >
                <option value="pequeno">Pequeno</option>
                <option value="medio">Médio</option>
                <option value="grande">Grande</option>
              </select>
            </label>
          </div>

          <label className="editorial-field">
            <span className="editorial-field-label">
              Capa do livro <small className="meta-detail">(opcional · define a cor da lombada)</small>
            </span>
            <div className="editorial-file-box">
              <Upload size={15} aria-hidden="true" />
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setCoverFile(e.target.files?.[0] ?? null)}
              />
            </div>
          </label>

          <div className="editorial-modal-footer">
            <button type="button" className="editorial-link-btn" onClick={onClose}>
              <ArrowLeft size={15} aria-hidden="true" />
              <span>Cancelar</span>
            </button>

            <button type="submit" className="editorial-primary-btn" disabled={busy}>
              {busy
                ? "Salvando…"
                : book
                  ? "Salvar alterações"
                  : "Adicionar à estante"}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
