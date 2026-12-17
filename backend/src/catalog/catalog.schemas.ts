import "../openapi/zod-openapi.setup";
import { z } from "zod";

/** Termo de busca aceito por GET /api/catalog?q=... */
export const catalogSearchTermSchema = z
  .string()
  .trim()
  .min(2, "Digite ao menos dois caracteres.")
  .max(120);
