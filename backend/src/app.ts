import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import type { Database, TransactionOptions } from "./db";
import { loadConfig } from "./config";
import { AppError, errorHandler } from "./errors";
import { authController } from "./auth/auth.controller";
import { authPublicRoutes } from "./auth/auth.routes";
import { booksRoutes } from "./books/books.routes";
import { bookCoversRoutes } from "./books/book-covers.routes";
import { catalogRoutes } from "./catalog/catalog.routes";
import { decorationsRoutes } from "./decorations/decorations.routes";
import { profileRoutes } from "./profile/profile.routes";
import { shelfRoutes } from "./shelf/shelf.routes";
import { createOpenLibraryCoverClient } from "./catalog/open-library-cover.client";
import { openApiRoutes } from "./openapi/openapi.routes";

export function createApp(
  db: Database,
  options: {
    testing?: boolean;
    /** Fetch injetável para testes isolados da Open Library. */
    bookCoverFetch?: typeof fetch;
    catalogFetch?: typeof fetch;
    openLibraryContact?: string | null;
    transactionOptions?: TransactionOptions;
  } = {},
) {
  const app = express();
  const config = loadConfig();
  const openLibraryContact = options.openLibraryContact !== undefined
    ? options.openLibraryContact
    : config.openLibraryContact;
  const catalogCoverProvider = createOpenLibraryCoverClient({
    fetcher: options.bookCoverFetch,
    contact: openLibraryContact,
    minimumIntervalMs: options.testing ? 0 : undefined,
  });
  const authHandlers = authController(db, options.transactionOptions);

  app.disable("x-powered-by");
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          ...helmet.contentSecurityPolicy.getDefaultDirectives(),
          "style-src": ["'self'", "https:"],
        },
      },
    }),
  );
  app.use(
    cors({
      origin: (origin, callback) =>
        callback(null, !origin || config.origins.includes(origin)),
    }),
  );

  // Limita uploads e importações antes do parser JSON e da autenticação.
  if (!options.testing) {
    app.put(
      "/api/books/:id/cover",
      rateLimit({
        windowMs: 60_000,
        limit: 20,
        standardHeaders: true,
        legacyHeaders: false,
        message: {
          error: {
            code: "COVER_UPLOAD_RATE_LIMITED",
            message: "Muitos envios de capas. Tente novamente em um minuto.",
          },
        },
      }),
    );

    app.post(
      "/api/books/:id/cover/import",
      rateLimit({
        windowMs: 60_000,
        limit: 10,
        standardHeaders: true,
        legacyHeaders: false,
        message: {
          error: {
            code: "COVER_IMPORT_RATE_LIMITED",
            message: "Muitas solicitações de importação de capas. Tente novamente em um minuto.",
          },
        },
      }),
    );
  }

  app.use(express.json({ limit: "64kb" }));
  // Documentação pública; as operações da API continuam protegidas.
  app.use("/api", openApiRoutes());
  app.get("/api/health", async (_req, res) => {
    await db.query("SELECT 1");
    res.json({ status: "ok" });
  });

  app.use("/api", authPublicRoutes(db, options));

  // Todas as rotas seguintes exigem uma sessão válida.
  app.use("/api", authHandlers.requireSession);
  app.post("/api/auth/logout", authHandlers.logout);

  app.use("/api", profileRoutes(db, options.transactionOptions));
  app.use("/api", decorationsRoutes(db, options.transactionOptions));
  app.use("/api", shelfRoutes(db, options.transactionOptions));
  app.use("/api", catalogRoutes({
    testing: options.testing,
    fetcher: options.catalogFetch,
    contact: openLibraryContact,
    minIntervalMs: options.testing ? 0 : undefined,
  }));
  app.use("/api", booksRoutes(db, options.transactionOptions));
  app.use("/api", bookCoversRoutes(db, {
    transactionOptions: options.transactionOptions,
    catalogCoverProvider,
  }));

  app.use((_req, _res, next) =>
    next(new AppError(404, "Caminho não encontrado.", "NOT_FOUND")),
  );
  app.use(errorHandler);
  return app;
}
