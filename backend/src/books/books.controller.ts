import type { RequestHandler } from "express";
import type { Database, TransactionOptions } from "../db";
import { positiveIdParam } from "../http/route-params";
import { booksService } from "./books.service";

export function booksController(db: Database, transactionOptions: TransactionOptions = {}) {
  const service = booksService(db, transactionOptions);

  const list: RequestHandler = async (_req, res) => {
    res.json(await service.list(res.locals.user.id));
  };

  const detail: RequestHandler = async (req, res) => {
    res.json(await service.detail(res.locals.user.id, positiveIdParam(req.params.id)));
  };

  const create: RequestHandler = async (req, res) => {
    res.status(201).json(await service.create(res.locals.user.id, req.body));
  };

  const update: RequestHandler = async (req, res) => {
    res.json(await service.update(res.locals.user.id, positiveIdParam(req.params.id), req.body));
  };

  const remove: RequestHandler = async (req, res) => {
    await service.remove(res.locals.user.id, positiveIdParam(req.params.id));
    res.status(204).end();
  };

  const review: RequestHandler = async (req, res) => {
    res.json(await service.review(res.locals.user.id, positiveIdParam(req.params.id), req.body));
  };

  const removeReview: RequestHandler = async (req, res) => {
    await service.removeReview(res.locals.user.id, positiveIdParam(req.params.id));
    res.status(204).end();
  };

  const quote: RequestHandler = async (req, res) => {
    res.status(201).json(await service.quote(res.locals.user.id, positiveIdParam(req.params.id), req.body));
  };

  const updateQuote: RequestHandler = async (req, res) => {
    res.json(
      await service.updateQuote(
        res.locals.user.id,
        positiveIdParam(req.params.id),
        positiveIdParam(req.params.quoteId),
        req.body,
      ),
    );
  };

  const removeQuote: RequestHandler = async (req, res) => {
    await service.removeQuote(
      res.locals.user.id,
      positiveIdParam(req.params.id),
      positiveIdParam(req.params.quoteId),
    );
    res.status(204).end();
  };

  const allQuotes: RequestHandler = async (_req, res) => {
    res.json(await service.allQuotes(res.locals.user.id));
  };

  return {
    list,
    detail,
    create,
    update,
    remove,
    review,
    removeReview,
    quote,
    updateQuote,
    removeQuote,
    allQuotes,
  };
}
