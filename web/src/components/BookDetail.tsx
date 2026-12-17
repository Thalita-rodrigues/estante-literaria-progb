import { useEffect, useState } from "react";
import { Pencil, Shuffle, Star, Trash2 } from "lucide-react";
import { formatNumber, progress, readingStatus, type Book } from "@estante/shared";
import { api } from "../api";
import { Modal } from "./Modal";

interface BookDetailProps {
  id: number;
  currentTotalPages: number;
  currentLevel: number;
  onClose: () => void;
  onChanged: () => Promise<void>;
  onEdit: (b: Book) => void;
}

type DetailTab = "Leitura" | "Avaliação" | "Citações";

export function BookDetail({ id, currentTotalPages, currentLevel, onClose, onChanged, onEdit }: BookDetailProps) {
  const [book, setBook] = useState<Book | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState<DetailTab>("Leitura");
  const [pages, setPages] = useState(0);
  const [rating, setRating] = useState<number>(0);
  const [opinion, setOpinion] = useState("");
  const [quote, setQuote] = useState("");
  const [page, setPage] = useState("");
  const [randomIdx, setRandomIdx] = useState(0);
  const [busy, setBusy] = useState(false);

  async function reload() {
    const loaded = await api.book(id);
    setBook(loaded);
    setPages(loaded.pages_read);
    setRating(loaded.review?.rating ?? 0);
    setOpinion(loaded.review?.opinion ?? "");
    return loaded;
  }

  useEffect(() => {
    let active = true;
    api
      .book(id)
      .then((loaded) => {
        if (!active) return;
        setBook(loaded);
        setPages(loaded.pages_read);
        setRating(loaded.review?.rating ?? 0);
        setOpinion(loaded.review?.opinion ?? "");
        setRandomIdx(Math.floor(Math.random() * (loaded.quotes?.length || 1)));
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      });

    return () => {
      active = false;
    };
  }, [id]);

  async function runAction(fn: () => Promise<unknown>, successMessage: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
      await reload();
      await onChanged();
      setNotice(successMessage);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const selectedQuote = book?.quotes?.[randomIdx % (book?.quotes?.length || 1)];
  const status = book ? readingStatus(book) : "Quero ler";
  const pct =
    book && book.total_pages
      ? Math.min(100, (book.pages_read / book.total_pages) * 100)
      : 0;

  return (
    <Modal
      title={book?.title ?? "Seu livro"}
      onClose={onClose}
      wide
      headerExtra={
        book ? (
          <div className="book-detail-meta">
            <span
              className={`status-pill status-${
                status === "Concluído"
                  ? "done"
                  : status === "Lendo"
                    ? "reading"
                    : "want"
              }`}
            >
              {status}
            </span>
            <span className="book-detail-author">
              {book.author ?? "Autor não informado"}
            </span>
            <button
              type="button"
              className="editorial-pink-btn is-compact"
              onClick={() => onEdit(book)}
            >
              <span>Editar livro</span>
              <Pencil size={13} aria-hidden="true" />
            </button>
          </div>
        ) : null
      }
    >
      {error && (
        <p className="editorial-alert is-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="editorial-alert is-success" role="status">
          {notice}
        </p>
      )}

      {!book ? (
        <p className="meta-detail">
          {error
            ? "Feche esta janela e tente abrir o livro novamente."
            : "Abrindo seu livro…"}
        </p>
      ) : (
        <>
          <div className="book-detail-quote-banner">
            <span className="surprise-quote-mark" aria-hidden="true">
              “
            </span>
            <p className="book-detail-quote-text">
              {selectedQuote?.quote_text ??
                "Algumas palavras merecem ficar. Guarde sua citação na aba Citações."}
            </p>
            {(book.quotes?.length ?? 0) > 1 && (
              <button
                type="button"
                aria-label="Sortear outra citação"
                className="editorial-nav-btn is-small"
                onClick={() =>
                  setRandomIdx(
                    (n) =>
                      n +
                      1 +
                      Math.floor(Math.random() * ((book.quotes?.length ?? 2) - 1)),
                  )
                }
              >
                <Shuffle size={14} aria-hidden="true" />
              </button>
            )}
          </div>

          <div
            className="editorial-tabs-pill"
            role="tablist"
            aria-label="Informações do livro"
          >
            {(["Leitura", "Avaliação", "Citações"] as DetailTab[]).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                className={`editorial-tab-item ${tab === t ? "is-active" : ""}`}
                onClick={() => {
                  setTab(t);
                  setNotice("");
                }}
              >
                {t}
              </button>
            ))}
          </div>

          {tab === "Leitura" && (
            <form
              className="editorial-form-stack"
              onSubmit={(e) => {
                e.preventDefault();
                if (pages < book.pages_read) {
                  const nextTotal = Math.max(0, currentTotalPages - book.pages_read + pages);
                  if (
                    progress(nextTotal).level < currentLevel &&
                    !confirm(
                      "Cuidado! Reduzir páginas lidas diminui seu nível e pode fazer com que decorações da estante já desbloqueadas voltem a ficar indisponíveis.",
                    )
                  ) {
                    return;
                  }
                }
                void runAction(
                  () => api.pages(id, pages),
                  "Sua leitura foi atualizada.",
                );
              }}
            >
              <div className="book-detail-pages-row">
                <strong>{formatNumber(book.pages_read)}</strong>
                <span>
                  de {book.total_pages ? formatNumber(book.total_pages) : "—"} páginas
                </span>
              </div>

              <div className="editorial-progress-track">
                <div
                  className="editorial-progress-fill"
                  style={{ width: `${pct}%` }}
                />
              </div>

              <label className="editorial-field">
                <span className="editorial-field-label">Até qual página você leu?</span>
                <input
                  type="number"
                  min="0"
                  max={book.total_pages ?? 1000000}
                  value={pages}
                  required
                  onChange={(e) => setPages(Number(e.target.value))}
                />
              </label>

              <p className="book-detail-helper">
                Informe a página atual. Suas páginas e seu nível serão recalculados.
              </p>

              <div className="editorial-modal-footer">
                <button
                  type="button"
                  className="editorial-danger-link"
                  disabled={busy}
                  onClick={async () => {
                    const nextTotal = Math.max(0, currentTotalPages - book.pages_read);
                    const willDropLevel = progress(nextTotal).level < currentLevel;
                    const confirmMessage = willDropLevel
                      ? "Cuidado! Excluir leituras diminui seu nível e pode fazer com que decorações da estante já desbloqueadas voltem a ficar indisponíveis."
                      : "Excluir este livro e suas avaliações e citações? As páginas dele deixam de contar para o nível.";
                    if (!confirm(confirmMessage)) {
                      return;
                    }
                    setBusy(true);
                    try {
                      await api.deleteBook(id);
                      await onChanged();
                      onClose();
                    } catch (err) {
                      setError((err as Error).message);
                      setBusy(false);
                    }
                  }}
                >
                  <Trash2 size={15} aria-hidden="true" />
                  <span>Excluir livro</span>
                </button>

                <button type="submit" className="editorial-primary-btn" disabled={busy}>
                  {busy ? "Salvando…" : "Salvar leitura"}
                </button>
              </div>
            </form>
          )}

          {tab === "Avaliação" && (
            <form
              className="editorial-form-stack"
              onSubmit={(e) => {
                e.preventDefault();
                const finalRating = rating > 0 ? rating : 5;
                void runAction(
                  () => api.review(id, finalRating, opinion),
                  "Avaliação salva.",
                );
              }}
            >
              <p className="editorial-field-label">O que ficou dessa leitura?</p>

              <div
                className="star-picker-row"
                role="radiogroup"
                aria-label="Nota do livro"
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <div className="star-cell" key={n}>
                    <Star
                      size={32}
                      fill="transparent"
                      stroke="var(--brand-ink)"
                      strokeWidth={1.6}
                    />
                    <span
                      className="star-fill"
                      style={{
                        width: `${Math.max(0, Math.min(1, rating - (n - 1))) * 100}%`,
                      }}
                    >
                      <Star
                        size={32}
                        fill="var(--brand-yellow)"
                        stroke="var(--brand-ink)"
                        strokeWidth={1.6}
                      />
                    </span>
                    {[n - 0.5, n].map((v, i) => (
                      <button
                        type="button"
                        role="radio"
                        aria-checked={rating === v}
                        aria-label={`${v.toLocaleString("pt-BR")} estrelas`}
                        title={`${v.toLocaleString("pt-BR")} estrelas`}
                        key={v}
                        style={{ left: `${i * 50}%` }}
                        onClick={() => setRating(v)}
                      />
                    ))}
                  </div>
                ))}
                <span className="meta-detail star-picker-label">
                  {rating > 0 ? `${rating.toLocaleString("pt-BR")} / 5` : "Sem nota"}
                </span>
              </div>

              <label className="editorial-field">
                <span className="editorial-field-label">
                  Sua opinião <small className="meta-detail">opcional</small>
                </span>
                <textarea
                  value={opinion}
                  maxLength={5000}
                  rows={4}
                  onChange={(e) => setOpinion(e.target.value)}
                  placeholder="Escreva aqui suas impressões sobre a leitura…"
                />
              </label>

              <div className="editorial-modal-footer">
                <span className="book-detail-helper">
                  Clique em meia estrela ou em uma estrela inteira.
                </span>
                <button type="submit" className="editorial-primary-btn" disabled={busy}>
                  Salvar avaliação
                </button>
              </div>
            </form>
          )}

          {tab === "Citações" && (
            <div className="editorial-form-stack">
              <form
                className="editorial-form-stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await api.quote(id, quote, page ? Number(page) : null);
                    setQuote("");
                    setPage("");
                  }, "Citação guardada.");
                }}
              >
                <label className="editorial-field">
                  <span className="editorial-field-label">Trecho favorito</span>
                  <textarea
                    value={quote}
                    maxLength={5000}
                    required
                    rows={3}
                    placeholder="Escreva aqui o trecho que deseja guardar…"
                    onChange={(e) => setQuote(e.target.value)}
                  />
                </label>

                <div className="book-quote-form-row">
                  <label className="editorial-field">
                    <span className="editorial-field-label">
                      Página <small className="meta-detail">opcional</small>
                    </span>
                    <input
                      type="number"
                      min="1"
                      max={book.total_pages ?? 1000000}
                      placeholder="Ex.: 84"
                      value={page}
                      onChange={(e) => setPage(e.target.value)}
                    />
                  </label>

                  <button type="submit" className="editorial-primary-btn" disabled={busy}>
                    Guardar citação
                  </button>
                </div>
              </form>

              <div className="editorial-field">
                <span className="editorial-field-label">Citações salvas</span>
                <div className="book-saved-quotes-box">
                  {!book.quotes?.length ? (
                    <p className="book-search-placeholder">
                      Nenhuma citação salva ainda. Guarde seu primeiro trecho acima.
                    </p>
                  ) : (
                    book.quotes.map((q) => (
                      <article key={q.id} className="book-saved-quote-item">
                        <p>“{q.quote_text}”</p>
                        <div className="book-saved-quote-meta">
                          <span className="meta-detail">
                            {q.page_number
                              ? `Página ${q.page_number}`
                              : "Página não informada"}
                          </span>
                          <button
                            type="button"
                            className="editorial-danger-link"
                            aria-label="Excluir citação"
                            disabled={busy}
                            onClick={() => {
                              if (confirm("Excluir esta citação?")) {
                                void runAction(
                                  () => api.deleteQuote(id, q.id),
                                  "Citação excluída.",
                                );
                              }
                            }}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        </div>
                      </article>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </Modal>
  );
}
