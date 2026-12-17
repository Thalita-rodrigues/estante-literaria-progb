import type { RequestHandler } from "express";
import type { Database, TransactionOptions } from "../db";
import { positiveIdParam } from "../http/route-params";
import { decorationsService } from "./decorations.service";

export function decorationsController(
  db: Database,
  transactionOptions: TransactionOptions = {},
) {
  const service = decorationsService(db, transactionOptions);

  const catalog: RequestHandler = async (req, res) => {
    res.json(await service.catalog(res.locals.user.id, req.query));
  };

  const add: RequestHandler = async (req, res) => {
    res.status(201).json(
      await service.add(
        res.locals.user.id,
        positiveIdParam(req.params.shelfId),
        req.body,
      ),
    );
  };

  const remove: RequestHandler = async (req, res) => {
    await service.remove(
      res.locals.user.id,
      positiveIdParam(req.params.id),
    );
    res.status(204).end();
  };

  return { catalog, add, remove };
}
