import type { RequestHandler } from "express";
import { positiveIdParam } from "../http/route-params";
import { shelfService } from "./shelf.service";
import type { Database, TransactionOptions } from "../db";

export function shelfController(
  db: Database,
  transactionOptions: TransactionOptions = {},
) {
  const service = shelfService(db, transactionOptions);

  const list: RequestHandler = async (_req, res) => {
    res.json(await service.list(res.locals.user.id));
  };

  const create: RequestHandler = async (_req, res) => {
    res.status(201).json(await service.create(res.locals.user.id));
  };

  const remove: RequestHandler = async (req, res) => {
    await service.remove(res.locals.user.id, positiveIdParam(req.params.id));
    res.status(204).end();
  };

  const saveLayout: RequestHandler = async (req, res) => {
    res.json(await service.saveLayout(res.locals.user.id, req.body));
  };

  return { list, create, remove, saveLayout };
}
