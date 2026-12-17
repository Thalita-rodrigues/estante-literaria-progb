import { useEffect, useState } from "react";
import { api } from "../api";

interface AuthenticatedCoverProps {
  bookId: number;
  title: string;
  author: string | null;
  coverUrl: string | null;
  externalCoverUrl?: string | null;
  spineColor: string;
  quoteCardColor?: string | null;
  className?: string;
}

export function AuthenticatedCover({
  bookId,
  title,
  author,
  coverUrl,
  externalCoverUrl,
  spineColor,
  quoteCardColor,
  className = "",
}: AuthenticatedCoverProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const isLocalPersistedCover = Boolean(coverUrl && coverUrl.includes(`/books/${bookId}/cover`));

  useEffect(() => {
    setFailed(false);
    if (!isLocalPersistedCover) {
      setObjectUrl(null);
      return;
    }

    let active = true;
    let createdUrl: string | null = null;

    api
      .fetchBookCoverBlob(bookId)
      .then((blob) => {
        if (!active || !blob) return;
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [bookId, coverUrl, isLocalPersistedCover]);

  const resolvedSrc = !failed
    ? isLocalPersistedCover
      ? objectUrl
      : (coverUrl || externalCoverUrl || null)
    : null;

  if (resolvedSrc) {
    return (
      <div className={`editorial-book-cover is-image ${className}`}>
        <img
          src={resolvedSrc}
          alt={`Capa de ${title}`}
          onError={() => setFailed(true)}
        />
      </div>
    );
  }

  const coverBg = quoteCardColor || spineColor || "#7C4E65";

  return (
    <div
      className={`editorial-book-cover is-typographic ${className}`}
      style={{ backgroundColor: coverBg }}
      aria-label={`Capa de ${title}`}
    >
      <div className="editorial-book-cover-inner">
        <span className="editorial-book-cover-star" aria-hidden="true">✦</span>
        <strong className="editorial-book-cover-title">{title}</strong>
        {author && <span className="editorial-book-cover-author">{author}</span>}
        <span className="editorial-book-cover-star" aria-hidden="true">✦</span>
      </div>
    </div>
  );
}
