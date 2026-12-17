import { Router } from "express";
import rateLimit from "express-rate-limit";
import { catalogController } from "./catalog.controller";
import type { CatalogSearchOptions } from "./catalog.service";

export function catalogRoutes(options: CatalogSearchOptions & { testing?: boolean } = {}) {
  const router = Router();
  const controller = catalogController(options);

  if (!options.testing) {
    router.use(
      "/catalog",
      rateLimit({
        windowMs: 60_000,
        limit: 20,
        standardHeaders: true,
        legacyHeaders: false,
        message: {
          error: {
            code: "CATALOG_RATE_LIMITED",
            message: "Aguarde um minuto para fazer novas buscas.",
          },
        },
      }),
    );
  }

  router.get("/catalog", controller.search);
  return router;
}
