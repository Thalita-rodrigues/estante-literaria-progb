import { useEffect, useRef, useState } from "react";
import { BookOpen, ChevronDown, LogOut, Plus } from "lucide-react";

export type NavPageId = "shelf" | "books" | "quotes" | "decor";

interface PageHeaderProps {
  activePage: NavPageId;
  userName: string;
  onNavigate: (page: NavPageId) => void;
  onAddBook: () => void;
  onLogout: () => void;
}

const NAV_ITEMS: Array<{ id: NavPageId; label: string }> = [
  { id: "shelf", label: "Minha estante" },
  { id: "books", label: "Minhas leituras" },
  { id: "quotes", label: "Citações favoritas" },
  { id: "decor", label: "Decorar estante" },
];

export function PageHeader({
  activePage,
  userName,
  onNavigate,
  onAddBook,
  onLogout,
}: PageHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const initial = userName.trim().charAt(0).toUpperCase() || "L";

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [menuOpen]);

  return (
    <header className="editorial-panel editorial-header">
      <button
        type="button"
        className="editorial-brand"
        onClick={() => onNavigate("shelf")}
      >
        <BookOpen size={22} className="editorial-brand-icon" aria-hidden="true" />
        <span className="editorial-brand-lines">
          <span>Estante</span>
          <span>Literária</span>
        </span>
      </button>

      <nav className="editorial-nav-capsule" aria-label="Navegação principal">
        {NAV_ITEMS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            className={`editorial-nav-tab ${activePage === id ? "is-active" : ""}`}
            onClick={() => onNavigate(id)}
            aria-current={activePage === id ? "page" : undefined}
          >
            {label}
          </button>
        ))}
      </nav>

      <div className="editorial-actions">
        <div className="editorial-profile-menu" ref={menuRef}>
          <button
            type="button"
            className="editorial-profile-chip"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
          >
            <span className="editorial-profile-avatar" aria-hidden="true">
              {initial}
            </span>
            <span className="editorial-profile-name">{userName}</span>
            <ChevronDown size={15} aria-hidden="true" />
          </button>

          {menuOpen && (
            <div className="editorial-dropdown" role="menu">
              <button
                type="button"
                role="menuitem"
                className="editorial-dropdown-item"
                onClick={() => {
                  setMenuOpen(false);
                  onLogout();
                }}
              >
                <LogOut size={15} aria-hidden="true" />
                <span>Sair da conta</span>
              </button>
            </div>
          )}
        </div>

        <button type="button" className="editorial-primary-btn" onClick={onAddBook}>
          <Plus size={16} aria-hidden="true" />
          <span>Adicionar livro</span>
        </button>
      </div>
    </header>
  );
}
