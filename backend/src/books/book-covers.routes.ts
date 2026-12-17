import express, { Router } from "express";
import type { Database } from "../db";
import { MAX_COVER_SIZE_BYTES } from "../media/cover-policy";
import { bookCoversController } from "./book-covers.controller";
import type { BookCoversServiceOptions } from "./book-covers.service";

export function bookCoversRoutes(
  db: Database,
  options: BookCoversServiceOptions = {},
) {
  const router = Router();
  const controller = bookCoversController(db, options);

  // O parser raw preserva os bytes originais e limita o corpo antes da validação.
  router.put(
    "/books/:id/cover",
    express.raw({ type: "*/*", limit: MAX_COVER_SIZE_BYTES }),
    controller.save,
  );
  router.post("/books/:id/cover/import", controller.importFromCatalog);
  router.get("/books/:id/cover", controller.get);

  return router;
}
