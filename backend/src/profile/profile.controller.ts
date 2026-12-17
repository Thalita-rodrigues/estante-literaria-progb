import type { RequestHandler } from "express";
import type { Database, TransactionOptions } from "../db";
import { AppError } from "../errors";
import { profileService } from "./profile.service";

export function profileController(
  db: Database,
  transactionOptions: TransactionOptions = {},
) {
  const service = profileService(db, transactionOptions);

  const get: RequestHandler = async (_req, res) => {
    res.json(await service.getProfile(res.locals.user.id));
  };

  const legacyShelfPatch: RequestHandler = async () => {
    throw new AppError(
      410,
      "A personalização antiga por tema foi substituída pelo editor físico da estante.",
      "SHELF_EDITOR_NOT_AVAILABLE",
    );
  };

  return { get, legacyShelfPatch };
}
