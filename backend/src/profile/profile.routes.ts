import { Router } from "express";
import type { Database, TransactionOptions } from "../db";
import { profileController } from "./profile.controller";

export function profileRoutes(
  db: Database,
  transactionOptions: TransactionOptions = {},
) {
  const router = Router();
  const controller = profileController(db, transactionOptions);

  router.get("/me", controller.get);
  router.patch("/me/shelf", controller.legacyShelfPatch);

  return router;
}
