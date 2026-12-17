import { Router } from "express";
import type { Database, TransactionOptions } from "../db";
import { decorationsController } from "./decorations.controller";

export function decorationsRoutes(
  db: Database,
  transactionOptions: TransactionOptions = {},
) {
  const router = Router();
  const controller = decorationsController(db, transactionOptions);

  router.get("/decorations", controller.catalog);
  router.post("/me/shelves/:shelfId/decorations", controller.add);
  router.delete("/me/decorations/:id", controller.remove);

  return router;
}
