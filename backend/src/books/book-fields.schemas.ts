
import { z } from "zod";
import { isOpenLibraryCoverUrl } from "../catalog/open-library-cover-url";

/** Validação compartilhada de cores hexadecimais. */
export const colorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Use uma cor hexadecimal como #503426.");

/** Validação compartilhada de URLs oficiais de capas da Open Library. */
export const coverUrlSchema = z
  .string()
  .url()
  .refine(
    isOpenLibraryCoverUrl,
    "A capa deve usar o endereço oficial de uma imagem da Open Library.",
  )
  .nullable();
