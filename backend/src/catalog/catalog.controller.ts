import type { RequestHandler } from "express";
import { searchCatalog, type CatalogSearchOptions } from "./catalog.service";

export function catalogController(options: CatalogSearchOptions = {}) {
  const search: RequestHandler = async (req, res) => {
    res.json(await searchCatalog(req.query.q, options));
  };

  return { search };
}
