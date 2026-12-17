import { useState } from "react";
import { BookOpen, Shuffle } from "lucide-react";
import type { Quote } from "@estante/shared";
import { Modal } from "./Modal";

interface SurpriseQuoteModalProps {
  bookTitle: string;
  bookAuthor: string | null;
  quotes: Quote[];
  quoteCardColor?: string | null;
  onClose: () => void;
  onOpenBookDetail: () => void;
}

export function SurpriseQuoteModal({
  bookTitle,
  bookAuthor,
  quotes,
  quoteCardColor,
  onClose,
  onOpenBookDetail,
}: SurpriseQuoteModalProps) {
  const [index, setIndex] = useState(() =>
    quotes.length > 1 ? Math.floor(Math.random() * quotes.length) : 0,
  );

  const activeQuote = quotes[index % quotes.length];

  function drawAnother() {
    if (quotes.length <= 1) return;
    setIndex((prev) => (prev + 1 + Math.floor(Math.random() * (quotes.length - 1))) % quotes.length);
  }

  return (
    <Modal
      title={bookTitle}
      onClose={onClose}
      headerExtra={
        <p className="surprise-book-author">{bookAuthor ?? "Autor não informado"}</p>
      }
    >
      <div
        className="surprise-quote-card"
        style={{
          borderColor: quoteCardColor || "var(--brand-pink)",
          boxShadow: `inset 0 0 0 2px ${quoteCardColor || "var(--brand-pink)"}22`,
        }}
      >
        <span
          className="surprise-quote-mark"
          style={{ color: quoteCardColor || "var(--brand-pink)" }}
          aria-hidden="true"
        >
          “
        </span>
        <p className="surprise-quote-text">{activeQuote.quote_text}</p>
        <span className="meta-detail surprise-quote-page">
          {activeQuote.page_number
            ? `Página ${activeQuote.page_number}`
            : "Trecho favorito"}
        </span>
      </div>

      <div className="editorial-modal-footer">
        {quotes.length > 1 ? (
          <button type="button" className="editorial-nav-btn" onClick={drawAnother}>
            <Shuffle size={15} aria-hidden="true" />
            <span>Sortear outra</span>
          </button>
        ) : (
          <span />
        )}

        <button
          type="button"
          className="editorial-primary-btn"
          onClick={onOpenBookDetail}
        >
          <BookOpen size={15} aria-hidden="true" />
          <span>Abrir detalhes do livro</span>
        </button>
      </div>
    </Modal>
  );
}
