import "../openapi/zod-openapi.setup";
import { z } from "zod";
import { colorSchema, coverUrlSchema } from "./book-fields.schemas";

export { colorSchema, coverUrlSchema };

export const optionalText = (max: number) =>
  z.preprocess(
    (value) => {
      if (value === undefined || value === null) return null;
      if (typeof value === "string") return value.trim() || null;
      return value;
    },
    z.string().max(max).nullable(),
  );

const optionalIsbn = z.preprocess(
  (value) => {
    if (value === undefined || value === null) return null;
    if (typeof value !== "string") return value;
    const compact = value.replace(/[\s-]/g, "").toUpperCase();
    return compact || null;
  },
  z.string().max(32).nullable(),
);

/**
 * Representa os dados completos depois que valores padrão e dados existentes
 * foram combinados. Não deve ser usado diretamente como corpo HTTP.
 */
export const bookWriteSchema = z.object({
  title: z.string().trim().min(1, "Informe o título.").max(300),
  author: optionalText(300),
  publisher: optionalText(200),
  publication_date: optionalText(30),
  edition_label: optionalText(150),
  isbn_10: optionalIsbn,
  isbn_13: optionalIsbn,
  total_pages: z.number().int().positive().max(1_000_000).nullable(),
  pages_read: z.number().int().min(0).max(1_000_000),
  spine_size: z.enum(["pequeno", "medio", "grande"]),
  quote_card_color: colorSchema.nullable(),
  spine_color: colorSchema.optional(),
  source_provider: z.enum(["open_library"]).nullable(),
  source_id: optionalText(255),
  external_cover_url: coverUrlSchema,
  cover_url: coverUrlSchema.optional(),
  confirm_possible_duplicate: z.boolean().optional(),
});

/** Corpo aceito por POST /books: os valores omitidos recebem padrões no serviço. */
export const bookCreateRequestSchema = bookWriteSchema
  .partial()
  .extend({ title: bookWriteSchema.shape.title })
  .passthrough();

/** Valida que o corpo de PATCH seja um objeto antes de aplicar o contrato parcial. */
export const bookUpdateBodySchema = z.record(z.string(), z.unknown());

/** Corpo aceito por PATCH /books/:id: somente os campos enviados são alterados. */
export const bookUpdateRequestSchema = bookWriteSchema.partial().passthrough();

export const reviewRequestSchema = z.object({
  rating: z.number().min(0.5).max(5).multipleOf(0.5),
  opinion: optionalText(5000).optional(),
});

export const quoteCreateRequestSchema = z.object({
  quote_text: z.string().trim().min(1).max(5000),
  page_number: z.number().int().positive().max(1_000_000).nullable().default(null),
});

export const quoteUpdateRequestSchema = z
  .object({
    quote_text: z.string().trim().min(1).max(5000).optional(),
    page_number: z.number().int().positive().max(1_000_000).nullable().optional(),
  })
  .refine(
    (data) => Object.keys(data).length > 0,
    "Informe ao menos um campo para atualizar a citação.",
  );

export type BookWriteInput = z.infer<typeof bookWriteSchema>;
