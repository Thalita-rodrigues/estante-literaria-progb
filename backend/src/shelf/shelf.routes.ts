import { Router } from "express";
import type { Database, TransactionOptions } from "../db";
import { shelfController } from "./shelf.controller";

export function shelfRoutes(
  db: Database,
  transactionOptions: TransactionOptions = {},
) {
  const router = Router();
  const controller = shelfController(db, transactionOptions);

  router.get("/me/shelves", controller.list);
  router.post("/me/shelves", controller.create);
  router.delete("/me/shelves/:id", controller.remove);
  router.put("/me/shelf-layout", controller.saveLayout);

  return router;
}
