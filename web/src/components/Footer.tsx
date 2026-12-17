import { BookOpen } from "lucide-react";

export function Footer() {
  return (
    <footer className="editorial-footer">
      <div className="editorial-footer-inner">
        <div className="editorial-footer-brand">
          <BookOpen size={18} className="editorial-brand-icon" aria-hidden="true" />
          <span>Estante Literária</span>
        </div>
        <p className="editorial-footer-tagline">
          Histórias guardadas. Um cantinho cultivado.
        </p>
      </div>
    </footer>
  );
}
