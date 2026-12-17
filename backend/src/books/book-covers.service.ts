import type { Database, TransactionOptions } from "../db";
import { AppError } from "../errors";
import { withTransaction } from "../transactions";
import type { BookCoverMimeType } from "../media/cover-policy";
import {
  COVER_EXTENSION_BY_MIME,
  MAX_COVER_FILENAME_LENGTH,
} from "../media/cover-policy";
import type { CatalogCoverProvider } from "./book-covers.port";
import { bookCoversRepository } from "./book-covers.repository";
import {
  validateBookCover,
  type ValidatedBookCover,
} from "./cover-validation";

export interface SaveBookCoverInput {
  fileData: unknown;
  declaredMimeType?: string | null;
  originalFilename?: string | null;
}

export interface BookCoversServiceOptions {
  transactionOptions?: TransactionOptions;
  catalogCoverProvider?: CatalogCoverProvider;
}

type ExistingCoverPolicy = "replace" | "reject-if-existing";

interface PersistValidatedCoverInput {
  userId: number;
  bookId: number;
  fileData: Buffer;
  originalFilename?: string | null;
  validated: ValidatedBookCover;
  existingCoverPolicy: ExistingCoverPolicy;
  expectedCatalogCoverUrl?: string;
}

function requireImageBuffer(value: unknown): Buffer {
  if (!Buffer.isBuffer(value)) {
    throw new AppError(400, "Envie um arquivo de imagem válido.", "INVALID_COVER");
  }

  return value;
}

function safeOriginalFilename(
  value: string | null | undefined,
  mimeType: BookCoverMimeType,
): string {
  const extension = COVER_EXTENSION_BY_MIME[mimeType];
  const basename = typeof value === "string"
    ? value.replace(/\\/g, "/").split("/").at(-1) ?? ""
    : "";
  const cleaned = basename
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .replace(/\.(?:jpe?g|png|webp)$/i, "");
  const maxStemLength = MAX_COVER_FILENAME_LENGTH - extension.length - 1;
  const stem = Array.from(cleaned || "capa").slice(0, maxStemLength).join("");

  return `${stem}.${extension}`;
}

function translateCatalogValidationError(error: unknown): never {
  if (error instanceof AppError) {
    const exceedsCoverLimits =
      error.code === "COVER_TOO_LARGE" ||
      error.code === "COVER_DIMENSIONS_TOO_LARGE";

    throw new AppError(
      502,
      exceedsCoverLimits
        ? "A capa retornada pela Open Library excede os limites de tamanho aceitos."
        : "A Open Library retornou um arquivo que não é uma capa de imagem válida.",
      exceedsCoverLimits ? "CATALOG_COVER_TOO_LARGE" : "CATALOG_COVER_INVALID",
      { reason: error.code },
    );
  }

  throw error;
}

export function bookCoversService(
  db: Database,
  options: BookCoversServiceOptions = {},
) {
  const repository = bookCoversRepository(db);
  const transactionOptions = options.transactionOptions ?? {};

  async function persistValidated(input: PersistValidatedCoverInput) {
    const {
      userId,
      bookId,
      fileData,
      originalFilename,
      validated,
      existingCoverPolicy,
      expectedCatalogCoverUrl,
    } = input;

    return withTransaction(
      db,
      async (transaction) => {
        const transactionRepository = bookCoversRepository(transaction);
        const lockedBook = await transactionRepository.lockOwnedBook(userId, bookId);
        if (!lockedBook) {
          throw new AppError(404, "Livro não encontrado.", "NOT_FOUND");
        }

        if (
          expectedCatalogCoverUrl !== undefined &&
          (lockedBook.source_provider !== "open_library" ||
            lockedBook.external_cover_url !== expectedCatalogCoverUrl)
        ) {
          throw new AppError(
            409,
            "Os dados do catálogo foram alterados durante a importação. Tente novamente.",
            "CATALOG_COVER_CHANGED",
          );
        }

        if (
          existingCoverPolicy === "reject-if-existing" &&
          await transactionRepository.hasCover(userId, bookId)
        ) {
          throw new AppError(
            409,
            "Este livro já possui uma capa. Envie uma imagem manual para substituí-la.",
            "COVER_ALREADY_EXISTS",
          );
        }

        const saved = await transactionRepository.upsert(userId, bookId, {
          originalFilename: safeOriginalFilename(originalFilename, validated.mimeType),
          mimeType: validated.mimeType,
          byteSize: validated.byteSize,
          fileData,
          fileSha256: validated.fileSha256,
        });

        return {
          ...saved,
          width: validated.width,
          height: validated.height,
        };
      },
      transactionOptions,
    );
  }

  return {
    /** Valida os bytes recebidos e substitui a capa de forma atômica. */
    async save(userId: number, bookId: number, input: SaveBookCoverInput) {
      if (!(await repository.existsOwnedBook(userId, bookId))) {
        throw new AppError(404, "Livro não encontrado.", "NOT_FOUND");
      }

      const fileData = Buffer.from(requireImageBuffer(input.fileData));
      const validated = await validateBookCover(fileData, input.declaredMimeType);

      return persistValidated({
        userId,
        bookId,
        fileData,
        originalFilename: input.originalFilename,
        validated,
        existingCoverPolicy: "replace",
      });
    },

    /** Importa uma capa oficial e preserva qualquer capa manual já existente. */
    async importFromCatalog(userId: number, bookId: number) {
      const book = await repository.findOwnedBookWithCatalogCover(userId, bookId);
      if (!book) {
        throw new AppError(404, "Livro não encontrado.", "NOT_FOUND");
      }

      if (book.source_provider !== "open_library" || !book.external_cover_url) {
        throw new AppError(
          404,
          "Este livro não possui uma capa disponível no catálogo Open Library.",
          "CATALOG_COVER_NOT_AVAILABLE",
        );
      }

      // Evita consultar o provedor quando a capa já existe. A persistência
      // repete essa verificação sob bloqueio para proteger chamadas concorrentes.
      if (await repository.hasCover(userId, bookId)) {
        throw new AppError(
          409,
          "Este livro já possui uma capa. Envie uma imagem manual para substituí-la.",
          "COVER_ALREADY_EXISTS",
        );
      }

      const catalogCoverProvider = options.catalogCoverProvider;
      if (!catalogCoverProvider) {
        throw new AppError(
          503,
          "A importação de capas do catálogo não está disponível.",
          "CATALOG_COVER_IMPORT_UNAVAILABLE",
        );
      }

      const downloaded = await catalogCoverProvider.download(book.external_cover_url);

      if (!downloaded) {
        throw new AppError(
          404,
          "A Open Library não possui uma imagem para esta capa.",
          "CATALOG_COVER_NOT_AVAILABLE",
        );
      }

      const validated = await validateBookCover(
        downloaded.fileData,
        downloaded.declaredMimeType,
      ).catch(translateCatalogValidationError);

      return persistValidated({
        userId,
        bookId,
        fileData: downloaded.fileData,
        originalFilename: `openlibrary-${downloaded.coverId}`,
        validated,
        existingCoverPolicy: "reject-if-existing",
        expectedCatalogCoverUrl: book.external_cover_url,
      });
    },

    async get(userId: number, bookId: number) {
      if (!(await repository.existsOwnedBook(userId, bookId))) {
        throw new AppError(404, "Livro não encontrado.", "NOT_FOUND");
      }

      const cover = await repository.findByBook(userId, bookId);
      if (!cover) {
        throw new AppError(404, "Capa não encontrada.", "COVER_NOT_FOUND");
      }

      return {
        ...cover,
        file_data: Buffer.from(cover.file_data),
      };
    },
  };
}
