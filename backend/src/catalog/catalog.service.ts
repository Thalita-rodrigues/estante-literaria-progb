import type { CatalogBook } from "@estante/shared";
import { AppError } from "../errors";
import {
  isValidIsbn10,
  isValidIsbn13,
  isbn10ToIsbn13,
} from "../books/isbn";
import { catalogSearchTermSchema } from "./catalog.schemas";
import { buildOpenLibraryCoverUrl } from "./open-library-cover-url";
import {
  normalizeOpenLibraryContact,
  openLibraryUserAgent,
  withOpenLibraryRateLimit,
} from "./open-library-request";

export interface CatalogSearchOptions {
  fetcher?: typeof fetch;
  contact?: string | null;
  /** Substitui o intervalo padrão somente em testes isolados. */
  minIntervalMs?: number;
}

type CacheEntry = { expiresAt: number; books: CatalogBook[] };

const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_MAX_ENTRIES = 100;
const REQUEST_TIMEOUT_MS = 8000;
const RESULT_LIMIT = 12;
const cache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<CatalogBook[]>>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cleanString(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLength) : null;
}

function cleanStringArray(value: unknown, maxLength: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => cleanString(item, maxLength))
    .filter((item): item is string => item !== null);
}

function positivePageCount(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? Math.min(value, 1_000_000)
    : null;
}

function positiveCoverId(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? value
    : null;
}

function normalizeIdentifiers(values: unknown): { isbn_10: string | null; isbn_13: string | null } {
  const candidates = Array.isArray(values) ? values : [];
  let isbn10: string | null = null;
  let isbn13: string | null = null;

  for (const candidate of candidates) {
    const raw = typeof candidate === "string"
      ? candidate
      : isRecord(candidate) && typeof candidate.identifier === "string"
        ? candidate.identifier
        : null;
    if (!raw) continue;
    const compact = raw.replace(/[\s-]/g, "").toUpperCase();
    if (!isbn10 && isValidIsbn10(compact)) isbn10 = compact;
    if (!isbn13 && isValidIsbn13(compact)) isbn13 = compact;
  }

  // Evita enviar ao backend dois ISBNs que identificam edições diferentes.
  if (isbn10 && isbn13 && isbn10ToIsbn13(isbn10) !== isbn13) isbn10 = null;
  return { isbn_10: isbn10, isbn_13: isbn13 };
}

function normalizeOpenLibraryBook(item: unknown): CatalogBook | null {
  if (!isRecord(item)) return null;
  const title = cleanString(item.title, 300);
  // Mantém o identificador de obra usado pela integração anterior; edition_key
  // é fallback quando a resposta não trouxer key.
  const sourceId = cleanString(item.key, 255) ?? cleanStringArray(item.edition_key, 255)[0] ?? null;
  if (!title || !sourceId) return null;

  const identifiers = normalizeIdentifiers(item.isbn);
  const publishDates = cleanStringArray(item.publish_date, 30);
  const firstPublishYear = Number.isInteger(item.first_publish_year)
    ? String(item.first_publish_year)
    : null;
  const coverId = positiveCoverId(item.cover_i);

  return {
    title,
    author: cleanStringArray(item.author_name, 300).join(", ").slice(0, 300) || null,
    publisher: cleanStringArray(item.publisher, 200)[0] ?? null,
    publication_date: publishDates[0] ?? firstPublishYear,
    edition_label: null,
    isbn_10: identifiers.isbn_10,
    isbn_13: identifiers.isbn_13,
    total_pages: positivePageCount(item.number_of_pages_median),
    source_provider: "open_library",
    source_id: sourceId,
    cover_url: coverId ? buildOpenLibraryCoverUrl(coverId) : null,
  };
}

async function requestJson(fetcher: typeof fetch, url: URL, userAgent: string): Promise<unknown> {
  const response = await fetcher(url, {
    method: "GET",
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers: { Accept: "application/json", "User-Agent": userAgent },
  });
  if (!response.ok) throw new Error(`Open Library returned HTTP ${response.status}.`);
  return response.json() as Promise<unknown>;
}

async function searchOpenLibrary(
  query: string,
  fetcher: typeof fetch,
  contact: string | null,
  minimumIntervalMs: number,
): Promise<CatalogBook[]> {
  const url = new URL("https://openlibrary.org/search.json");
  url.search = new URLSearchParams({
    q: query,
    limit: String(RESULT_LIMIT),
    lang: "pt",
    fields: "key,edition_key,title,author_name,publisher,publish_date,first_publish_year,number_of_pages_median,cover_i,isbn",
  }).toString();

  const data = await withOpenLibraryRateLimit(
    () => requestJson(fetcher, url, openLibraryUserAgent(contact)),
    { contact, minimumIntervalMs },
  );
  if (!isRecord(data) || !Array.isArray(data.docs)) {
    throw new Error("Invalid Open Library response.");
  }
  return data.docs
    .map(normalizeOpenLibraryBook)
    .filter((book): book is CatalogBook => book !== null)
    .slice(0, RESULT_LIMIT);
}

function getCache(key: string): CatalogBook[] | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return null;
  }
  // Atualiza a ordem para remover primeiro a entrada menos recentemente usada.
  cache.delete(key);
  cache.set(key, entry);
  return entry.books;
}

function setCache(key: string, books: CatalogBook[]): void {
  while (cache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey === undefined) break;
    cache.delete(oldestKey);
  }
  cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, books });
}

// A busca usa exclusivamente a API pública da Open Library. Nenhuma URL
// arbitrária enviada pelo cliente é acessada pelo servidor.
export async function searchCatalog(
  input: unknown,
  options: CatalogSearchOptions = {},
): Promise<CatalogBook[]> {
  const query = catalogSearchTermSchema.parse(input).replace(/\s+/g, " ");
  const cacheKey = query.toLocaleLowerCase("pt-BR");
  const cached = getCache(cacheKey);
  if (cached) return cached;

  const existing = inFlight.get(cacheKey);
  if (existing) return existing;

  const contact = normalizeOpenLibraryContact(options.contact);
  // Open Library documenta 1 req/s sem identificação e 3 req/s identificada.
  const minimumIntervalMs = options.minIntervalMs ?? (contact ? 334 : 1000);
  const task = (async () => {
    try {
      const books = await searchOpenLibrary(
        query,
        options.fetcher ?? fetch,
        contact,
        minimumIntervalMs,
      );
      setCache(cacheKey, books);
      return books;
    } catch {
      throw new AppError(
        503,
        "A busca de livros está indisponível. Você pode cadastrar manualmente.",
        "CATALOG_UNAVAILABLE",
      );
    }
  })();

  inFlight.set(cacheKey, task);
  try {
    return await task;
  } finally {
    if (inFlight.get(cacheKey) === task) inFlight.delete(cacheKey);
  }
}
