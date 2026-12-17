import { useMemo, useState } from "react";
import { Search, Star } from "lucide-react";
import {
  formatNumber,
  readingStatus,
  type Book,
  type Profile,
  type ReadingStatusLabel,
} from "@estante/shared";
import { assets } from "../assets";
import { AuthenticatedCover } from "./AuthenticatedCover";
import { StatsStrip } from "./StatsStrip";

interface BooksPageProps {
  profile: Profile;
  books: Book[];
  onSelectBook: (book: Book) => void;
  onAddBook: () => void;
}

type StatusFilter = "Todos" | ReadingStatusLabel;

const FILTERS: StatusFilter[] = ["Todos", "Lendo", "Quero ler", "Concluído"];

export function BooksPage({
  profile,
  books,
  onSelectBook,
  onAddBook,
}: BooksPageProps) {
  const [filter, setFilter] = useState<StatusFilter>("Todos");
  const [search, setSearch] = useState("");

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return books.filter((book) => {
      const status = readingStatus(book);
      if (filter !== "Todos" && status !== filter) return false;
      if (!q) return true;
      return (
        book.title.toLowerCase().includes(q) ||
        (book.author ?? "").toLowerCase().includes(q)
      );
    });
  }, [books, filter, search]);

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
        <span className="eyebrow-slogan page-eyebrow">CADA HISTÓRIA CONTA</span>
        <h1 className="page-title">Um capítulo de cada vez.</h1>
        <p className="page-subtitle">
          Das próximas aventuras às histórias que já ficaram com você.
        </p>
      </header>

      <StatsStrip profile={profile} />

      <div className="books-controls">
        <div className="editorial-filter-group" role="tablist" aria-label="Filtrar por status">
          {FILTERS.map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={filter === item}
              className={`editorial-filter-pill ${filter === item ? "is-active" : ""}`}
              onClick={() => setFilter(item)}
            >
              {item}
            </button>
          ))}
        </div>

        <label className="editorial-search-box">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar na sua estante"
            aria-label="Buscar na sua estante"
          />
        </label>
      </div>

      {filteredBooks.length === 0 ? (
        <div className="editorial-empty-panel">
          <p>
            {books.length === 0
              ? "Sua estante ainda está esperando a primeira história."
              : "Nenhum livro encontrado com esse filtro."}
          </p>
          {books.length === 0 && (
            <button type="button" className="editorial-primary-btn" onClick={onAddBook}>
              Adicionar primeiro livro
            </button>
          )}
        </div>
      ) : (
        <div className="books-grid">
          {filteredBooks.map((book) => {
            const status = readingStatus(book);
            const pct = book.total_pages
              ? Math.min(100, (book.pages_read / book.total_pages) * 100)
              : 0;

            return (
              <button
                key={book.id}
                type="button"
                className="editorial-panel book-grid-card"
                onClick={() => onSelectBook(book)}
              >
                <div className="book-grid-cover-wrap">
                  <AuthenticatedCover
                    bookId={book.id}
                    title={book.title}
                    author={book.author}
                    coverUrl={book.cover_url}
                    externalCoverUrl={book.external_cover_url}
                    spineColor={book.spine_color}
                    quoteCardColor={book.quote_card_color}
                  />
                </div>

                <div className="book-grid-body">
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

                  <h2 className="book-grid-title">{book.title}</h2>
                  <p className="book-grid-author">
                    {book.author ?? "Autor não informado"}
                  </p>

                  <div className="editorial-progress-track">
                    <div
                      className="editorial-progress-fill"
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="book-grid-footer">
                    <span className="meta-detail">
                      {formatNumber(book.pages_read)} /{" "}
                      {book.total_pages ? formatNumber(book.total_pages) : "—"} páginas
                    </span>
                    <span className="meta-detail book-grid-rating">
                      {book.rating != null ? (
                        <>
                          <Star size={12} fill="var(--brand-yellow)" stroke="var(--brand-ink)" />
                          <span>{book.rating.toLocaleString("pt-BR")}</span>
                        </>
                      ) : (
                        "Sem nota"
                      )}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
