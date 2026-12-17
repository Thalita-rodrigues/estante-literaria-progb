import { createHash } from "node:crypto";
import type { Database, TransactionOptions } from "../db";
import { withTransaction } from "../transactions";
import { AppError } from "../errors";
import { lockUserOrThrow } from "../user-lock";
import { buildOccupancyMap, findFirstFreeSlot } from "../shelf/shelf-occupancy";
import { booksRepository, type BookWriteData } from "./books.repository";
import { canonicalizeIsbn } from "./isbn";
import { synchronizeUserDecorationUnlocks } from "../decorations/unlocks";
import {
  bookCreateRequestSchema,
  bookUpdateBodySchema,
  bookUpdateRequestSchema,
  bookWriteSchema,
  quoteCreateRequestSchema,
  quoteUpdateRequestSchema,
  reviewRequestSchema,
} from "./books.schemas";

const createDefaults = {
  author: null,
  publisher: null,
  publication_date: null,
  edition_label: null,
  isbn_10: null,
  isbn_13: null,
  total_pages: null,
  pages_read: 0,
  spine_size: "medio" as const,
  quote_card_color: null,
  source_provider: null,
  source_id: null,
  external_cover_url: null,
};

function normalizeBibliographicText(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLocaleLowerCase("pt-BR")
    .replace(/\s+/g, " ");
}

function editionFingerprint(data: {
  title: string;
  author: string | null;
  publisher: string | null;
  publication_date: string | null;
  edition_label: string | null;
}): string {
  const canonical = [
    data.title,
    data.author,
    data.publisher,
    data.publication_date,
    data.edition_label,
  ].map(normalizeBibliographicText);
  return createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}

const fallbackSpinePalette = [
  "#503426",
  "#28533D",
  "#D99A32",
  "#315B70",
  "#648DA3",
  "#873F46",
  "#B96559",
  "#674568",
  "#96749A",
];

function fallbackSpineColor(title: string, author: string | null): string {
  const digest = createHash("sha256")
    .update(`${normalizeBibliographicText(title)}|${normalizeBibliographicText(author)}`)
    .digest();
  return fallbackSpinePalette[digest[0] % fallbackSpinePalette.length]!;
}

function prepareBookInput(
  rawBody: unknown,
  existing?: Record<string, unknown> | null,
): { data: BookWriteData; confirmPossibleDuplicate: boolean } {
  const incoming = (existing ? bookUpdateRequestSchema : bookCreateRequestSchema).parse(rawBody);
  const merged: Record<string, unknown> = { ...createDefaults, ...(existing ?? {}), ...incoming };
  // cover_url é apenas um alias de resposta para clientes antigos, não uma coluna canônica.
  if (!Object.hasOwn(incoming, "cover_url")) delete merged.cover_url;

  // Compatibilidade temporária: clientes antigos enviam spine_color para a cor dos cards.
  if (Object.hasOwn(incoming, "spine_color") && !Object.hasOwn(incoming, "quote_card_color")) {
    merged.quote_card_color = incoming.spine_color;
  }
  // Compatibilidade temporária com a propriedade antiga cover_url.
  if (Object.hasOwn(incoming, "cover_url") && !Object.hasOwn(incoming, "external_cover_url")) {
    merged.external_cover_url = incoming.cover_url;
  }
  // Clientes antigos da busca Open Library enviam source_id sem source_provider.
  // Se o cliente antigo limpar source_id, limpamos o provedor junto.
  if (Object.hasOwn(incoming, "source_id") && !Object.hasOwn(incoming, "source_provider")) {
    merged.source_provider = incoming.source_id ? "open_library" : null;
  } else if (merged.source_id && !merged.source_provider) {
    merged.source_provider = "open_library";
  }

  const parsed = bookWriteSchema.parse(merged);
  const isbn13Key = canonicalizeIsbn(parsed.isbn_10, parsed.isbn_13);
  const sourceProvider = parsed.source_provider;

  if (Boolean(parsed.source_id) !== Boolean(sourceProvider)) {
    throw new AppError(400, "Informe source_provider e source_id juntos.", "INVALID_SOURCE");
  }
  if (parsed.total_pages !== null && parsed.pages_read > parsed.total_pages) {
    throw new AppError(400, "Páginas lidas não podem ultrapassar o total do livro.", "INVALID_PROGRESS");
  }
  if (parsed.cover_url && parsed.external_cover_url && parsed.cover_url !== parsed.external_cover_url) {
    throw new AppError(400, "Informe apenas uma URL de capa.", "INVALID_COVER_URL");
  }

  const fingerprint = editionFingerprint(parsed);
  const spineColor = typeof existing?.spine_color === "string"
    ? existing.spine_color
    : fallbackSpineColor(parsed.title, parsed.author);

  return {
    confirmPossibleDuplicate: parsed.confirm_possible_duplicate ?? false,
    data: {
      title: parsed.title,
      author: parsed.author,
      publisher: parsed.publisher,
      publication_date: parsed.publication_date,
      edition_label: parsed.edition_label,
      isbn_10: parsed.isbn_10,
      isbn_13: parsed.isbn_13,
      isbn13_key: isbn13Key,
      total_pages: parsed.total_pages,
      pages_read: parsed.pages_read,
      spine_size: parsed.spine_size,
      spine_color: spineColor,
      quote_card_color: parsed.quote_card_color,
      source_provider: sourceProvider,
      source_id: parsed.source_id,
      external_cover_url: parsed.external_cover_url ?? parsed.cover_url ?? null,
      edition_fingerprint: fingerprint,
    },
  };
}

function sameBibliographicCandidate(
  candidate: Record<string, unknown>,
  data: BookWriteData,
): boolean {
  if (normalizeBibliographicText(String(candidate.title ?? "")) !== normalizeBibliographicText(data.title)) {
    return false;
  }

  // ISBNs diferentes e ambos presentes identificam edições distintas.
  const existingIsbn = typeof candidate.isbn13_key === "string" ? candidate.isbn13_key : null;
  if (existingIsbn && data.isbn13_key && existingIsbn !== data.isbn13_key) return false;

  const comparableFields: Array<[unknown, string | null]> = [
    [candidate.author, data.author],
    [candidate.publisher, data.publisher],
    [candidate.publication_date, data.publication_date],
    [candidate.edition_label, data.edition_label],
  ];

  for (const [existingValue, newValue] of comparableFields) {
    if (existingValue && newValue && normalizeBibliographicText(String(existingValue)) !== normalizeBibliographicText(newValue)) {
      return false;
    }
  }
  return true;
}

function mapUniqueConstraint(error: unknown): never | void {
  const databaseError = error as { code?: string; constraint?: string };
  if (databaseError?.code !== "23505") return;
  if (databaseError.constraint === "books_user_isbn13_key_unique") {
    throw new AppError(409, "Esta edição já está cadastrada na sua biblioteca.", "DUPLICATE_ISBN");
  }
  if (databaseError.constraint === "books_user_provider_id_unique") {
    throw new AppError(409, "Este registro do catálogo já está cadastrado na sua biblioteca.", "DUPLICATE_SOURCE");
  }
  if (databaseError.constraint === "books_shelf_position_unique") {
    throw new AppError(409, "A posição da prateleira foi ocupada por outra operação. Tente novamente.", "SHELF_POSITION_CONFLICT");
  }
}

export function booksService(db: Database, transactionOptions: TransactionOptions = {}) {
  const repository = booksRepository(db);

  async function owned(userId: number, id: number) {
    const book = await repository.findById(userId, id);
    if (!book) throw new AppError(404, "Livro não encontrado.", "NOT_FOUND");
    return book;
  }

  async function withOwnedBookTransaction<T>(
    userId: number,
    id: number,
    operation: (
      transactionRepository: ReturnType<typeof booksRepository>,
      book: Record<string, unknown>,
    ) => Promise<T>,
  ): Promise<T> {
    return withTransaction(
      db,
      async (transaction) => {
        await lockUserOrThrow(
          transaction,
          userId,
          "Entre novamente para alterar os registros do livro.",
        );
        const transactionRepository = booksRepository(transaction);
        const book = await transactionRepository.findById(userId, id, true);
        if (!book) throw new AppError(404, "Livro não encontrado.", "NOT_FOUND");
        return operation(transactionRepository, book as Record<string, unknown>);
      },
      transactionOptions,
    );
  }

  async function assertNoHardDuplicate(
    transactionRepository: ReturnType<typeof booksRepository>,
    userId: number,
    data: BookWriteData,
    excludingId?: number,
  ) {
    if (data.isbn13_key) {
      const matches = await transactionRepository.findByIsbn(userId, data.isbn13_key, excludingId);
      if (matches.length) {
        throw new AppError(409, "Esta edição já está cadastrada na sua biblioteca.", "DUPLICATE_ISBN", { matches });
      }
    }
    if (data.source_provider && data.source_id) {
      const matches = await transactionRepository.findBySource(
        userId,
        data.source_provider,
        data.source_id,
        excludingId,
      );
      if (matches.length) {
        throw new AppError(409, "Este registro do catálogo já está cadastrado na sua biblioteca.", "DUPLICATE_SOURCE", { matches });
      }
    }
  }

  async function possibleDuplicates(
    transactionRepository: ReturnType<typeof booksRepository>,
    userId: number,
    data: BookWriteData,
    excludingId?: number,
  ) {
    const candidates = await transactionRepository.findBibliographicCandidates(
      userId,
      data.title,
      data.edition_fingerprint,
      excludingId,
    );
    return candidates.filter((candidate: Record<string, unknown>) => sameBibliographicCandidate(candidate, data));
  }

  async function firstAvailablePosition(transactionRepository: ReturnType<typeof booksRepository>, userId: number) {
    const shelves = await transactionRepository.shelvesForUpdate(userId);
    if (shelves.length === 0) {
      throw new AppError(409, "Sua estante ainda não possui uma prateleira. Adicione uma prateleira para cadastrar livros.", "NO_SHELF", { action: "ADD_SHELF" });
    }

    for (const shelf of shelves as Array<{ id: number; shelf_order: number }>) {
      const occupancy = await transactionRepository.shelfOccupancy(Number(shelf.id));
      const occupied = buildOccupancyMap(occupancy, {
        shelfId: Number(shelf.id),
        status: 409,
        capacityMessage:
          "A ocupação atual da prateleira apresenta posições conflitantes. Corrija a organização antes de cadastrar outro livro.",
        overlapMessage:
          "A ocupação atual da prateleira apresenta posições conflitantes. Corrija a organização antes de cadastrar outro livro.",
      });
      const position = findFirstFreeSlot(occupied);
      if (position !== null) {
        return { shelfId: Number(shelf.id), position };
      }
    }

    throw new AppError(
      409,
      "Não há espaço disponível nas suas prateleiras. Adicione outra prateleira para continuar.",
      "SHELF_FULL",
      { action: "ADD_SHELF" },
    );
  }

  return {
    list: repository.findAll,

    async detail(userId: number, id: number) {
      const book = await owned(userId, id);
      return {
        ...book,
        review: await repository.review(id),
        quotes: await repository.quotes(id),
      };
    },

    async create(userId: number, body: unknown) {
      const prepared = prepareBookInput(body);
      try {
        return await withTransaction(
          db,
          async (transaction) => {
            await lockUserOrThrow(
              transaction,
              userId,
              "Entre novamente para cadastrar livros.",
            );
            const transactionRepository = booksRepository(transaction);

            await assertNoHardDuplicate(transactionRepository, userId, prepared.data);
            const matches = await possibleDuplicates(transactionRepository, userId, prepared.data);
            if (matches.length && !prepared.confirmPossibleDuplicate) {
              throw new AppError(
                409,
                "Encontramos livros com dados bibliográficos semelhantes. Confira antes de cadastrar outra edição.",
                "POSSIBLE_DUPLICATE",
                {
                  confirmField: "confirm_possible_duplicate",
                  matches: matches.slice(0, 10),
                },
              );
            }

            const location = await firstAvailablePosition(transactionRepository, userId);
            const created = await transactionRepository.create(
              userId,
              location.shelfId,
              location.position,
              prepared.data,
            );
            await synchronizeUserDecorationUnlocks(transaction, userId);
            return created;
          },
          transactionOptions,
        );
      } catch (error) {
        mapUniqueConstraint(error);
        throw error;
      }
    },

    async update(userId: number, id: number, body: unknown) {
      const patch = bookUpdateBodySchema.parse(body);
      return withTransaction(
        db,
        async (transaction) => {
          await lockUserOrThrow(
            transaction,
            userId,
            "Entre novamente para atualizar livros.",
          );
          const transactionRepository = booksRepository(transaction);
          const current = await transactionRepository.findById(userId, id, true);
          if (!current) throw new AppError(404, "Livro não encontrado.", "NOT_FOUND");

          const prepared = prepareBookInput(patch, current as Record<string, unknown>);
          await assertNoHardDuplicate(transactionRepository, userId, prepared.data, id);
          const matches = await possibleDuplicates(transactionRepository, userId, prepared.data, id);
          if (matches.length && !prepared.confirmPossibleDuplicate) {
            throw new AppError(
              409,
              "A alteração aproxima este livro de outro cadastro. Confirme que se trata de outra edição.",
              "POSSIBLE_DUPLICATE",
              {
                confirmField: "confirm_possible_duplicate",
                matches: matches.slice(0, 10),
              },
            );
          }

          const updated = await transactionRepository.update(userId, id, prepared.data);
          if (!updated) throw new AppError(404, "Livro não encontrado.", "NOT_FOUND");
          await synchronizeUserDecorationUnlocks(transaction, userId);
          return updated;
        },
        transactionOptions,
      );
    },

    async remove(userId: number, id: number) {
      return withTransaction(
        db,
        async (transaction) => {
          await lockUserOrThrow(
            transaction,
            userId,
            "Entre novamente para excluir livros.",
          );
          const transactionRepository = booksRepository(transaction);
          const current = await transactionRepository.findById(userId, id, true);
          if (!current) throw new AppError(404, "Livro não encontrado.", "NOT_FOUND");
          await transactionRepository.remove(userId, id);
          await synchronizeUserDecorationUnlocks(transaction, userId);
        },
        transactionOptions,
      );
    },

    async review(userId: number, id: number, body: unknown) {
      const data = reviewRequestSchema.parse(body);
      return withOwnedBookTransaction(userId, id, (transactionRepository) =>
        transactionRepository.saveReview(id, data.rating, data.opinion ?? null),
      );
    },

    async removeReview(userId: number, id: number) {
      await withOwnedBookTransaction(userId, id, async (transactionRepository) => {
        if (!(await transactionRepository.removeReview(id))) {
          throw new AppError(404, "Avaliação não encontrada.", "NOT_FOUND");
        }
      });
    },

    async quote(userId: number, id: number, body: unknown) {
      const data = quoteCreateRequestSchema.parse(body);
      return withOwnedBookTransaction(userId, id, async (transactionRepository, book) => {
        if (
          data.page_number !== null &&
          book.total_pages !== null &&
          data.page_number > Number(book.total_pages)
        ) {
          throw new AppError(400, "A página da citação ultrapassa o total do livro.");
        }
        return transactionRepository.addQuote(id, data.quote_text, data.page_number);
      });
    },

    async updateQuote(userId: number, id: number, quoteId: number, body: unknown) {
      const patch = quoteUpdateRequestSchema.parse(body);

      return withOwnedBookTransaction(userId, id, async (transactionRepository, book) => {
        const current = await transactionRepository.findQuote(id, quoteId);
        if (!current) throw new AppError(404, "Citação não encontrada.", "NOT_FOUND");

        const quoteText = patch.quote_text ?? String(current.quote_text);
        const pageNumber = Object.hasOwn(patch, "page_number")
          ? patch.page_number ?? null
          : (current.page_number as number | null);

        if (
          pageNumber !== null &&
          book.total_pages !== null &&
          pageNumber > Number(book.total_pages)
        ) {
          throw new AppError(400, "A página da citação ultrapassa o total do livro.");
        }

        const updated = await transactionRepository.updateQuote(
          id,
          quoteId,
          quoteText,
          pageNumber,
        );
        if (!updated) throw new AppError(404, "Citação não encontrada.", "NOT_FOUND");
        return updated;
      });
    },

    async removeQuote(userId: number, id: number, quoteId: number) {
      await withOwnedBookTransaction(userId, id, async (transactionRepository) => {
        if (!(await transactionRepository.removeQuote(id, quoteId))) {
          throw new AppError(404, "Citação não encontrada.", "NOT_FOUND");
        }
      });
    },

    allQuotes: repository.allQuotes,
  };
}
