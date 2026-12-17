import { Router } from "express";
import type { Database, TransactionOptions } from "../db";
import { booksController } from "./books.controller";

export function booksRoutes(db: Database, transactionOptions: TransactionOptions = {}) {
  const router = Router();
  const controller = booksController(db, transactionOptions);
  router.get("/books", controller.list);
  router.get("/books/:id", controller.detail);
  router.post("/books", controller.create);
  router.patch("/books/:id", controller.update);
  router.delete("/books/:id", controller.remove);
  router.post("/books/:id/reviews", controller.review);
  router.delete("/books/:id/reviews", controller.removeReview);
  router.post("/books/:id/quotes", controller.quote);
  router.patch("/books/:id/quotes/:quoteId", controller.updateQuote);
  router.delete("/books/:id/quotes/:quoteId", controller.removeQuote);
  router.get("/quotes", controller.allQuotes);
  return router;
}
