import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { X } from "lucide-react";
import { assets } from "../assets";

export function Modal({
  title,
  children,
  onClose,
  wide = false,
  showFloralDivider = true,
  headerExtra,
  className = "",
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
  showFloralDivider?: boolean;
  headerExtra?: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      dialog?.close();
      document.body.style.overflow = oldOverflow;
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={`editorial-panel editorial-modal ${wide ? "is-wide" : ""} ${className}`.trim()}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <button
        type="button"
        className="editorial-modal-close"
        aria-label="Fechar"
        onClick={onClose}
      >
        <X size={16} />
      </button>

      <div className="editorial-modal-header">
        <span className="editorial-modal-eyebrow">ESTANTE LITERÁRIA</span>
        <h2 className="editorial-modal-title">{title}</h2>
        {headerExtra}
        {showFloralDivider && (
          <img
            src={assets.ui.ramoFloralDivisor}
            alt=""
            className="editorial-floral-divider"
          />
        )}
      </div>

      <div className="editorial-modal-body">{children}</div>
    </dialog>
  );
}
