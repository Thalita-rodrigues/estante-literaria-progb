import type { Profile, Quote } from "@estante/shared";
import { assets } from "../assets";
import { StatsStrip } from "./StatsStrip";

interface QuotesPageProps {
  profile: Profile;
  quotes: Quote[];
  onOpenBook: (bookId: number) => void;
}

export function QuotesPage({ profile, quotes, onOpenBook }: QuotesPageProps) {
  return (
    <section className="editorial-panel page-panel quotes-page-panel">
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
        <span className="eyebrow-slogan page-eyebrow">PALAVRAS QUE FICAM</span>
        <h1 className="page-title">Memórias entre páginas.</h1>
        <p className="page-subtitle">
          Seus trechos favoritos, guardados em um lugar especial.
        </p>
      </header>

      <StatsStrip profile={profile} />

      {quotes.length === 0 ? (
        <div className="editorial-empty-panel">
          <p>
            Você ainda não guardou nenhuma citação. Abra qualquer livro e adicione
            seus trechos preferidos na aba Citações.
          </p>
        </div>
      ) : (
        <div className="quotes-grid">
          {quotes.map((quote) => {
            const accent = quote.quote_card_color || "#D96B84";
            return (
              <button
                key={quote.id}
                type="button"
                className="editorial-panel quote-masonry-card"
                style={{ borderTopColor: accent, borderTopWidth: "5px" }}
                onClick={() => onOpenBook(quote.book_id)}
              >
                <span
                  className="surprise-quote-mark"
                  style={{ color: accent }}
                  aria-hidden="true"
                >
                  “
                </span>

                <p className="quote-masonry-text">{quote.quote_text}</p>

                <div className="quote-masonry-footer">
                  <strong>{quote.title ?? "Livro da estante"}</strong>
                  <span className="meta-detail">
                    {quote.author ?? "Autor não informado"}
                    {quote.page_number ? ` · página ${quote.page_number}` : ""}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      <img
        src={assets.ui.conjuntoLivrosEmPe}
        alt=""
        className="quotes-bottom-art"
        aria-hidden="true"
      />
    </section>
  );
}
