import { useCallback, useEffect, useRef, useState } from "react";
import type { Book, Profile, Quote, Shelf, ShelfBookItem, User } from "@estante/shared";
import { api } from "./api";
import { AuthPage } from "./components/AuthPage";
import { BookDetail } from "./components/BookDetail";
import { BookForm } from "./components/BookForm";
import { BooksPage } from "./components/BooksPage";
import { DecorationsPage } from "./components/DecorationsPage";
import { Footer } from "./components/Footer";
import { LevelUpModal } from "./components/LevelUpModal";
import { PageHeader, type NavPageId } from "./components/PageHeader";
import { QuotesPage } from "./components/QuotesPage";
import { ShelfPage } from "./components/ShelfPage";
import { SurpriseQuoteModal } from "./components/SurpriseQuoteModal";

const TOKEN_STORAGE_KEY = "estante_token";

export function App() {
  const [token, setToken] = useState<string | null>(() => {
    const stored = localStorage.getItem(TOKEN_STORAGE_KEY);
    api.token = stored;
    return stored;
  });
  const [profile, setProfile] = useState<Profile | null>(null);
  const [shelves, setShelves] = useState<Shelf[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [activePage, setActivePage] = useState<NavPageId>("shelf");
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState("");

  const [formBook, setFormBook] = useState<Book | undefined>(undefined);
  const [formOpen, setFormOpen] = useState(false);
  const [detailBookId, setDetailBookId] = useState<number | null>(null);
  const [levelUpTo, setLevelUpTo] = useState<number | null>(null);
  const previousLevelRef = useRef<number | null>(null);
  const [surpriseBook, setSurpriseBook] = useState<{
    id: number;
    title: string;
    author: string | null;
    quoteCardColor: string | null;
    quotes: Quote[];
  } | null>(null);

  const loadWorkspace = useCallback(async () => {
    if (!api.token) return;
    setError("");
    try {
      const [meData, shelvesData, booksData, quotesData] = await Promise.all([
        api.me(),
        api.shelves(),
        api.books(),
        api.quotes(),
      ]);
      if (
        previousLevelRef.current !== null &&
        meData.level > previousLevelRef.current
      ) {
        setLevelUpTo(meData.level);
      }
      previousLevelRef.current = meData.level;

      setProfile(meData);
      setShelves(shelvesData.shelves);
      setBooks(booksData);
      setQuotes(quotesData);
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (status === 401) {
        api.token = null;
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        previousLevelRef.current = null;
        setToken(null);
        setProfile(null);
      } else {
        setError((err as Error).message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token) {
      api.token = token;
      setLoading(true);
      void loadWorkspace();
    } else {
      previousLevelRef.current = null;
      setLoading(false);
    }
  }, [token, loadWorkspace]);

  function handleAuthSuccess(payload: { token: string; user: User }) {
    previousLevelRef.current = null;
    api.token = payload.token;
    localStorage.setItem(TOKEN_STORAGE_KEY, payload.token);
    setToken(payload.token);
  }

  async function handleLogout() {
    await api.logout().catch(() => undefined);
    api.token = null;
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    previousLevelRef.current = null;
    setToken(null);
    setProfile(null);
    setShelves([]);
    setBooks([]);
    setQuotes([]);
    setLevelUpTo(null);
    setActivePage("shelf");
  }

  function handleShelfBookClick(book: ShelfBookItem | Book) {
    const bookQuotes = quotes.filter((q) => q.book_id === book.id);
    if (bookQuotes.length > 0) {
      setSurpriseBook({
        id: book.id,
        title: book.title,
        author: book.author,
        quoteCardColor: book.quote_card_color ?? null,
        quotes: bookQuotes,
      });
    } else {
      setDetailBookId(book.id);
    }
  }

  if (!token) {
    return <AuthPage onSuccess={handleAuthSuccess} />;
  }

  if (loading && !profile) {
    return (
      <div className="app-loading-shell">
        <div className="editorial-panel app-loading-card">
          <span className="eyebrow-slogan">ESTANTE LITERÁRIA</span>
          <p>Preparando seu cantinho de leitura…</p>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="app-loading-shell">
        <div className="editorial-panel app-loading-card">
          <p className="editorial-alert is-error" role="alert">
            {error || "Não foi possível carregar sua estante."}
          </p>
          <button
            type="button"
            className="editorial-primary-btn"
            onClick={() => void loadWorkspace()}
          >
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <div className="app-container">
        <PageHeader
          activePage={activePage}
          userName={profile.name}
          onNavigate={setActivePage}
          onAddBook={() => {
            setFormBook(undefined);
            setFormOpen(true);
          }}
          onLogout={() => void handleLogout()}
        />

        {error && (
          <p className="editorial-alert is-error" role="alert">
            {error}
          </p>
        )}

        <main className="app-main">
          {activePage === "shelf" && (
            <ShelfPage
              profile={profile}
              shelves={shelves}
              books={books}
              onNavigate={setActivePage}
              onSelectBook={handleShelfBookClick}
              onRefresh={loadWorkspace}
            />
          )}

          {activePage === "books" && (
            <BooksPage
              profile={profile}
              books={books}
              onSelectBook={(b) => setDetailBookId(b.id)}
              onAddBook={() => {
                setFormBook(undefined);
                setFormOpen(true);
              }}
            />
          )}

          {activePage === "quotes" && (
            <QuotesPage
              profile={profile}
              quotes={quotes}
              onOpenBook={(bookId) => setDetailBookId(bookId)}
            />
          )}

          {activePage === "decor" && (
            <DecorationsPage shelves={shelves} onRefresh={loadWorkspace} />
          )}
        </main>
      </div>

      <Footer />

      {formOpen && (
        <BookForm
          book={formBook}
          onClose={() => {
            setFormOpen(false);
            setFormBook(undefined);
          }}
          onSaved={loadWorkspace}
        />
      )}

      {surpriseBook && (
        <SurpriseQuoteModal
          bookTitle={surpriseBook.title}
          bookAuthor={surpriseBook.author}
          quotes={surpriseBook.quotes}
          quoteCardColor={surpriseBook.quoteCardColor}
          onClose={() => setSurpriseBook(null)}
          onOpenBookDetail={() => {
            const targetId = surpriseBook.id;
            setSurpriseBook(null);
            setDetailBookId(targetId);
          }}
        />
      )}

      {detailBookId !== null && (
        <BookDetail
          id={detailBookId}
          currentTotalPages={profile.totalPages}
          currentLevel={profile.level}
          onClose={() => setDetailBookId(null)}
          onChanged={loadWorkspace}
          onEdit={(b) => {
            setDetailBookId(null);
            setFormBook(b);
            setFormOpen(true);
          }}
        />
      )}

      {levelUpTo !== null && (
        <LevelUpModal
          newLevel={levelUpTo}
          onClose={() => setLevelUpTo(null)}
          onGoToDecor={() => {
            setLevelUpTo(null);
            setDetailBookId(null);
            setActivePage("decor");
          }}
        />
      )}
    </div>
  );
}
export default App;
