const OPEN_LIBRARY_COVER_ORIGIN = "https://covers.openlibrary.org";
const OPEN_LIBRARY_COVER_PATH = /^\/b\/id\/([1-9]\d*)-M\.jpg$/;
const MAX_COVER_URL_LENGTH = 2_048;

export interface ParsedOpenLibraryCoverUrl {
  url: URL;
  coverId: string;
}

/**
 * Aceita somente URLs canônicas de capas Open Library.
 * Rejeita credenciais, normalizações não canônicas, parâmetros, fragmentos e caminhos extras.
 */
export function parseOpenLibraryCoverUrl(value: unknown): ParsedOpenLibraryCoverUrl | null {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > MAX_COVER_URL_LENGTH ||
    value.trim() !== value ||
    value.includes("?") ||
    value.includes("#") ||
    value.includes("\\")
  ) {
    return null;
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }

  const coverId = OPEN_LIBRARY_COVER_PATH.exec(url.pathname)?.[1];
  const numericCoverId = coverId ? Number(coverId) : NaN;

  if (
    value !== url.href ||
    url.origin !== OPEN_LIBRARY_COVER_ORIGIN ||
    url.username.length > 0 ||
    url.password.length > 0 ||
    url.search.length > 0 ||
    url.hash.length > 0 ||
    !coverId ||
    !Number.isSafeInteger(numericCoverId) ||
    numericCoverId < 1
  ) {
    return null;
  }

  return { url, coverId };
}

export function isOpenLibraryCoverUrl(value: string): boolean {
  return parseOpenLibraryCoverUrl(value) !== null;
}

export function buildOpenLibraryCoverUrl(coverId: number): string | null {
  if (!Number.isSafeInteger(coverId) || coverId < 1) return null;
  return `${OPEN_LIBRARY_COVER_ORIGIN}/b/id/${coverId}-M.jpg`;
}
