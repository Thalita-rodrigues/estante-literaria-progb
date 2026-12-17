import type { RequestHandler } from "express";
import type { Database } from "../db";
import { positiveIdParam } from "../http/route-params";
import {
  bookCoversService,
  type BookCoversServiceOptions,
} from "./book-covers.service";

export function bookCoversController(
  db: Database,
  options: BookCoversServiceOptions = {},
) {
  const service = bookCoversService(db, options);

  const save: RequestHandler = async (req, res) => {
    const cover = await service.save(res.locals.user.id, positiveIdParam(req.params.id), {
      fileData: req.body,
      declaredMimeType: req.get("content-type"),
      originalFilename: req.get("x-file-name"),
    });

    res.status(200).json({ cover });
  };

  const importFromCatalog: RequestHandler = async (req, res) => {
    const cover = await service.importFromCatalog(
      res.locals.user.id,
      positiveIdParam(req.params.id),
    );
    res.status(200).json({ cover });
  };

  const get: RequestHandler = async (req, res) => {
    const cover = await service.get(res.locals.user.id, positiveIdParam(req.params.id));

    res
      .status(200)
      .set({
        "Content-Type": cover.mime_type,
        "Content-Length": String(cover.byte_size),
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      })
      .send(cover.file_data);
  };

  return { save, importFromCatalog, get };
}
