import type {
  CatalogCoverAsset,
  CatalogCoverProvider,
} from "../books/book-covers.port";
import { AppError } from "../errors";
import { parseOpenLibraryCoverUrl } from "./open-library-cover-url";
import { MAX_COVER_SIZE_BYTES } from "../media/cover-policy";
import {
  openLibraryUserAgent,
  withOpenLibraryRateLimit,
  type OpenLibraryRequestOptions,
} from "./open-library-request";

const OPEN_LIBRARY_TIMEOUT_MS = 8_000;
const MAX_COVER_REDIRECTS = 2;
const OPEN_LIBRARY_COVER_HOST = "covers.openlibrary.org";
const ARCHIVE_HOST = "archive.org";
const ARCHIVE_MIRROR_HOST = /^ia\d{6}\.us\.archive\.org$/;

export interface OpenLibraryCoverClientOptions extends OpenLibraryRequestOptions {
  fetcher?: typeof fetch;
  /** Permite reduzir o prazo nos testes; em produção o padrão é oito segundos. */
  requestTimeoutMs?: number;
}

interface ArchiveDownloadTarget {
  collection: string;
  archiveFile: string;
  coverFile: string;
}

function resolveRequestTimeoutMs(value: number | undefined): number {
  if (value === undefined) return OPEN_LIBRARY_TIMEOUT_MS;
  if (!Number.isSafeInteger(value) || value < 1 || value > 60_000) {
    return OPEN_LIBRARY_TIMEOUT_MS;
  }
  return value;
}

function trustedCoverUrl(value: string): { url: URL; coverId: string } {
  const parsed = parseOpenLibraryCoverUrl(value);
  if (!parsed) {
    throw new AppError(
      400,
      "A importação aceita somente capas no endereço oficial da Open Library.",
      "INVALID_CATALOG_COVER_URL",
    );
  }

  // Evita que a API devolva a imagem branca de fallback quando a capa não existe.
  const url = new URL(parsed.url);
  url.searchParams.set("default", "false");
  return { url, coverId: parsed.coverId };
}

async function cancelResponseBody(response: Response): Promise<void> {
  await response.body?.cancel().catch(() => undefined);
}

function responseError(
  status: number,
  message: string,
  code: string,
): AppError {
  return new AppError(status, message, code);
}

function isSafeHttpsUrl(url: URL): boolean {
  return (
    url.protocol === "https:" &&
    url.username.length === 0 &&
    url.password.length === 0 &&
    (url.port === "" || url.port === "443") &&
    url.hash.length === 0
  );
}

function expectedCoverFilename(coverId: string): string {
  return `${coverId.padStart(10, "0")}-M.jpg`;
}

function parseArchiveDownloadTarget(
  url: URL,
  coverId: string,
): ArchiveDownloadTarget | null {
  if (
    !isSafeHttpsUrl(url) ||
    url.hostname !== ARCHIVE_HOST ||
    url.search.length > 0
  ) {
    return null;
  }

  const match = /^\/download\/(m_covers_\d{4})\/(m_covers_\d{4}_\d+\.zip)\/(\d+-M\.jpg)$/.exec(
    url.pathname,
  );
  if (!match) return null;

  const [, collection, archiveFile, coverFile] = match;
  if (
    !archiveFile.startsWith(`${collection}_`) ||
    !/^m_covers_\d{4}_\d+\.zip$/.test(archiveFile) ||
    coverFile !== expectedCoverFilename(coverId)
  ) {
    return null;
  }

  return { collection, archiveFile, coverFile };
}

function isArchiveMirrorUrl(
  url: URL,
  target: ArchiveDownloadTarget,
): boolean {
  if (
    !isSafeHttpsUrl(url) ||
    !ARCHIVE_MIRROR_HOST.test(url.hostname) ||
    url.pathname !== "/view_archive.php"
  ) {
    return false;
  }

  const archiveValues = url.searchParams.getAll("archive");
  const fileValues = url.searchParams.getAll("file");
  const parameters = [...url.searchParams.keys()];
  if (
    archiveValues.length !== 1 ||
    fileValues.length !== 1 ||
    parameters.length !== 2 ||
    parameters.some((name) => name !== "archive" && name !== "file")
  ) {
    return false;
  }

  const archivePathMatch = /^\/(\d+)\/items\/(m_covers_\d{4})\/(m_covers_\d{4}_\d+\.zip)$/.exec(
    archiveValues[0],
  );

  return (
    archivePathMatch !== null &&
    archivePathMatch[2] === target.collection &&
    archivePathMatch[3] === target.archiveFile &&
    fileValues[0] === target.coverFile
  );
}

function resolveTrustedRedirect(
  currentUrl: URL,
  location: string | null,
  coverId: string,
  archiveTarget: ArchiveDownloadTarget | null,
): { url: URL; archiveTarget: ArchiveDownloadTarget } | null {
  if (!location) return null;

  let nextUrl: URL;
  try {
    nextUrl = new URL(location);
  } catch {
    return null;
  }

  if (!isSafeHttpsUrl(nextUrl)) return null;

  if (
    currentUrl.hostname === OPEN_LIBRARY_COVER_HOST &&
    archiveTarget === null
  ) {
    const target = parseArchiveDownloadTarget(nextUrl, coverId);
    return target ? { url: nextUrl, archiveTarget: target } : null;
  }

  if (
    currentUrl.hostname === ARCHIVE_HOST &&
    archiveTarget !== null &&
    isArchiveMirrorUrl(nextUrl, archiveTarget)
  ) {
    return { url: nextUrl, archiveTarget };
  }

  return null;
}

function isRedirectStatus(status: number): boolean {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
}

async function fetchResponseWithTrustedRedirects(
  initialUrl: URL,
  coverId: string,
  options: OpenLibraryCoverClientOptions,
  fetcher: typeof fetch,
  timeoutSignal: AbortSignal,
): Promise<Response> {
  let currentUrl = initialUrl;
  let archiveTarget: ArchiveDownloadTarget | null = null;
  let redirectsFollowed = 0;

  while (true) {
    let response: Response;
    try {
      response = await fetcher(currentUrl, {
        method: "GET",
        credentials: "omit",
        redirect: "manual",
        signal: timeoutSignal,
        headers: {
          Accept: "image/jpeg, image/png, image/webp",
          // O contato identifica a aplicação na Open Library; não é repassado ao Archive.org.
          "User-Agent": openLibraryUserAgent(
            currentUrl.hostname === OPEN_LIBRARY_COVER_HOST ? options.contact : null,
          ),
        },
      });
    } catch {
      if (timeoutSignal.aborted) {
        throw responseError(
          504,
          "A Open Library demorou demais para responder à solicitação.",
          "CATALOG_COVER_TIMEOUT",
        );
      }

      throw responseError(
        502,
        "Não foi possível recuperar a capa da Open Library.",
        "CATALOG_COVER_UNAVAILABLE",
      );
    }

    if (!isRedirectStatus(response.status)) return response;

    if (redirectsFollowed >= MAX_COVER_REDIRECTS) {
      await cancelResponseBody(response);
      throw responseError(
        502,
        "A Open Library excedeu o limite de redirecionamentos da capa.",
        "CATALOG_COVER_UNAVAILABLE",
      );
    }

    const redirect = resolveTrustedRedirect(
      currentUrl,
      response.headers.get("location"),
      coverId,
      archiveTarget,
    );
    await cancelResponseBody(response);

    if (!redirect) {
      throw responseError(
        502,
        "A Open Library enviou um redirecionamento para um destino não autorizado.",
        "CATALOG_COVER_UNAVAILABLE",
      );
    }

    currentUrl = redirect.url;
    archiveTarget = redirect.archiveTarget;
    redirectsFollowed += 1;
  }
}

async function readResponseWithLimit(
  response: Response,
  timeoutSignal: AbortSignal,
): Promise<Buffer> {
  const contentEncoding = response.headers.get("content-encoding")?.trim().toLowerCase();
  const contentLength = response.headers.get("content-length");
  const canTrustContentLength = !contentEncoding || contentEncoding === "identity";

  if (canTrustContentLength && contentLength !== null) {
    if (!/^\d+$/.test(contentLength)) {
      await cancelResponseBody(response);
      throw responseError(
        502,
        "A Open Library enviou um tamanho de arquivo inválido.",
        "CATALOG_COVER_UNAVAILABLE",
      );
    }

    if (BigInt(contentLength) > BigInt(MAX_COVER_SIZE_BYTES)) {
      await cancelResponseBody(response);
      throw responseError(
        502,
        "A capa retornada pela Open Library excede o limite de 5 MiB.",
        "CATALOG_COVER_TOO_LARGE",
      );
    }
  }

  if (!response.body) {
    throw responseError(
      502,
      "A Open Library não retornou o conteúdo da capa.",
      "CATALOG_COVER_UNAVAILABLE",
    );
  }

  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;

      totalBytes += chunk.value.byteLength;
      if (totalBytes > MAX_COVER_SIZE_BYTES) {
        throw responseError(
          502,
          "A capa retornada pela Open Library excede o limite de 5 MiB.",
          "CATALOG_COVER_TOO_LARGE",
        );
      }

      chunks.push(Buffer.from(chunk.value));
    }
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    if (error instanceof AppError) throw error;
    if (timeoutSignal.aborted) {
      throw responseError(
        504,
        "A Open Library demorou demais para transferir a capa.",
        "CATALOG_COVER_TIMEOUT",
      );
    }

    throw responseError(
      502,
      "A transferência da capa da Open Library foi interrompida.",
      "CATALOG_COVER_UNAVAILABLE",
    );
  } finally {
    reader.releaseLock();
  }

  if (totalBytes === 0) {
    throw responseError(
      502,
      "A Open Library retornou uma capa vazia.",
      "CATALOG_COVER_UNAVAILABLE",
    );
  }

  return Buffer.concat(chunks, totalBytes);
}

async function downloadOpenLibraryCover(
  coverUrl: string,
  options: OpenLibraryCoverClientOptions,
): Promise<CatalogCoverAsset | null> {
  const { url, coverId } = trustedCoverUrl(coverUrl);
  const fetcher = options.fetcher ?? fetch;
  const timeoutSignal = AbortSignal.timeout(resolveRequestTimeoutMs(options.requestTimeoutMs));

  const response = await withOpenLibraryRateLimit(
    () => fetchResponseWithTrustedRedirects(
      url,
      coverId,
      options,
      fetcher,
      timeoutSignal,
    ),
    options,
  );

  if (response.status === 404) {
    await cancelResponseBody(response);
    return null;
  }

  if (response.status === 403 || response.status === 429) {
    await cancelResponseBody(response);
    throw responseError(
      503,
      "A Open Library limitou temporariamente as solicitações. Tente novamente mais tarde.",
      "OPEN_LIBRARY_RATE_LIMITED",
    );
  }

  if (!response.ok) {
    await cancelResponseBody(response);
    throw responseError(
      502,
      "A Open Library não disponibilizou a imagem desta capa.",
      "CATALOG_COVER_UNAVAILABLE",
    );
  }

  return {
    coverId,
    fileData: await readResponseWithLimit(response, timeoutSignal),
    declaredMimeType: response.headers.get("content-type"),
  };
}

/** Cria o adaptador HTTP que implementa a porta de capas de catálogo. */
export function createOpenLibraryCoverClient(
  options: OpenLibraryCoverClientOptions = {},
): CatalogCoverProvider {
  return {
    download: (coverUrl) => downloadOpenLibraryCover(coverUrl, options),
  };
}
