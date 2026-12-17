export interface OpenLibraryRequestOptions {
  contact?: string | null;
  minimumIntervalMs?: number;
}

const APPLICATION_USER_AGENT = "EstanteLiteraria/1.0";
const UNIDENTIFIED_REQUEST_INTERVAL_MS = 1_000;
const IDENTIFIED_REQUEST_INTERVAL_MS = 334;

let schedulingQueue: Promise<void> = Promise.resolve();
let nextRequestAllowedAt = 0;

export function normalizeOpenLibraryContact(
  contact: string | null | undefined,
): string | null {
  if (typeof contact !== "string") return null;

  const normalized = contact.trim();
  if (
    normalized.length === 0 ||
    normalized.length > 254 ||
    !/^[\x20-\x7e]+$/.test(normalized)
  ) {
    return null;
  }

  // A Open Library pede um contato real (e-mail ou telefone) para identificar
  // aplicações que usam a cota ampliada; texto arbitrário não deve habilitá-la.
  const looksLikeEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized);
  const phoneDigits = normalized.replace(/\D/g, "");
  const looksLikePhone = /^[+0-9(). -]+$/.test(normalized) &&
    phoneDigits.length >= 7 && phoneDigits.length <= 15;

  return looksLikeEmail || looksLikePhone ? normalized : null;
}

export function openLibraryUserAgent(contact?: string | null): string {
  const normalizedContact = normalizeOpenLibraryContact(contact);
  return normalizedContact
    ? `${APPLICATION_USER_AGENT} (${normalizedContact})`
    : APPLICATION_USER_AGENT;
}

function requestInterval(options: OpenLibraryRequestOptions): number {
  const fallback = normalizeOpenLibraryContact(options.contact)
    ? IDENTIFIED_REQUEST_INTERVAL_MS
    : UNIDENTIFIED_REQUEST_INTERVAL_MS;
  const requested = options.minimumIntervalMs;

  if (requested === undefined) return fallback;
  if (!Number.isFinite(requested) || requested < 0) return fallback;

  return Math.trunc(requested);
}

/**
 * Agenda o início das chamadas feitas por este processo, sem serializar o
 * tempo de transferência das respostas. Isso limita a frequência sem reduzir
 * desnecessariamente a concorrência permitida pelo provedor.
 */
export function withOpenLibraryRateLimit<T>(
  operation: () => Promise<T>,
  options: OpenLibraryRequestOptions = {},
): Promise<T> {
  const intervalMs = requestInterval(options);

  const startSlot = schedulingQueue.then(async () => {
    const waitMs = Math.max(0, nextRequestAllowedAt - Date.now());
    if (waitMs > 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, waitMs));
    }

    nextRequestAllowedAt = Date.now() + intervalMs;
  });

  schedulingQueue = startSlot.then(
    () => undefined,
    () => undefined,
  );

  return startSlot.then(operation);
}
