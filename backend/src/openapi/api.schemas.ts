import "./zod-openapi.setup";
import { z } from "zod";
import { colorSchema, coverUrlSchema } from "../books/book-fields.schemas";
import { SHELF_CAPACITY } from "@estante/shared";
import type {
  CatalogBook,
  DecorationCatalogItem,
  DecorationsCatalogResponse,
  Profile,
  ShelfDecoration,
} from "@estante/shared";

const identifier = z.number().int().positive();
const nullableString = z.string().nullable();
const timestamp = z.iso.datetime();

export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.record(z.string(), z.unknown()).optional(),
  }),
});

export const UserSchema = z.object({
  id: identifier,
  name: z.string(),
  email: z.email(),
});

export const AuthResponseSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/),
  user: UserSchema,
});

export const HealthResponseSchema = z.object({
  status: z.literal("ok"),
});

export const ProfileResponseSchema: z.ZodType<Profile> = z.object({
  id: identifier,
  name: z.string(),
  email: z.email(),
  totalPages: z.number().int().nonnegative(),
  level: z.number().int().positive(),
  inLevel: z.number().int().nonnegative(),
  pagesToNext: z.number().int().positive(),
  nextLevelAt: z.number().int().positive(),
  percent: z.number().min(0).max(100),
  totalBooks: z.number().int().nonnegative(),
  finishedBooks: z.number().int().nonnegative(),
  theme: z.string(),
  decorations: z.array(z.string()),
  unlockedDecorations: z.array(z.string()),
});

export const ReviewResponseSchema = z.object({
  id: identifier,
  rating: z.number().min(0.5).max(5),
  opinion: nullableString,
});

export const QuoteResponseSchema = z.object({
  id: identifier,
  book_id: identifier,
  quote_text: z.string(),
  page_number: identifier.nullable(),
  created_at: timestamp,
  updated_at: timestamp,
});

export const BookResponseSchema = z.object({
  id: identifier,
  user_id: identifier,
  shelf_id: identifier,
  shelf_position: z.number().int().min(1).max(SHELF_CAPACITY),
  title: z.string(),
  author: nullableString,
  publisher: nullableString,
  publication_date: nullableString,
  edition_label: nullableString,
  isbn_10: nullableString,
  isbn_13: nullableString,
  isbn13_key: nullableString,
  total_pages: identifier.nullable(),
  pages_read: z.number().int().nonnegative(),
  spine_size: z.enum(["pequeno", "medio", "grande"]),
  spine_color: colorSchema,
  quote_card_color: colorSchema.nullable(),
  source_id: nullableString,
  external_cover_url: coverUrlSchema,
  edition_fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
  created_at: timestamp,
  updated_at: timestamp,
  cover_url: z.url().nullable(),
  reading_status: z.enum(["Quero ler", "Lendo", "Concluído"]),
});

export const BookListItemSchema = BookResponseSchema.extend({
  rating: z.number().min(0.5).max(5).nullable(),
});

export const BookDetailResponseSchema = BookResponseSchema.extend({
  review: ReviewResponseSchema.nullable(),
  quotes: z.array(QuoteResponseSchema),
});

export const QuoteListItemSchema = QuoteResponseSchema.extend({
  title: z.string(),
  author: nullableString,
  quote_card_color: colorSchema.nullable(),
});

export const CatalogBookResponseSchema: z.ZodType<CatalogBook> = z.object({
  title: z.string(),
  author: nullableString,
  publisher: nullableString,
  publication_date: nullableString,
  edition_label: nullableString,
  isbn_10: nullableString,
  isbn_13: nullableString,
  total_pages: identifier.nullable(),
  source_provider: z.literal("open_library"),
  source_id: z.string(),
  cover_url: z.url().nullable(),
});

export const DecorationCatalogItemSchema: z.ZodType<DecorationCatalogItem> = z.object({
  id: z.string(),
  name: z.string(),
  level: z.number().int().positive(),
  asset: z.string(),
  slotSize: z.union([z.literal(1), z.literal(2)]),
  displayWidth: z.number().positive(),
  shelfOffsetY: z.number(),
  hangsOverFrontEdge: z.boolean().optional(),
  symbol: z.string().optional(),
  description: z.string().optional(),
  unlocked: z.boolean(),
  unlockedAt: timestamp.nullable(),
  placed: z.boolean(),
  placedCount: z.number().int().nonnegative(),
  availableToPlace: z.boolean(),
});

export const DecorationsCatalogResponseSchema: z.ZodType<DecorationsCatalogResponse> = z.object({
  totalPages: z.number().int().nonnegative(),
  level: z.number().int().positive(),
  inLevel: z.number().int().nonnegative(),
  pagesToNext: z.number().int().positive(),
  nextLevelAt: z.number().int().positive(),
  percent: z.number().min(0).max(100),
  decorations: z.array(DecorationCatalogItemSchema),
  nextUnlock: z.object({
    id: z.string(),
    name: z.string(),
    level: z.number().int().positive(),
    asset: z.string(),
    slotSize: z.union([z.literal(1), z.literal(2)]),
    displayWidth: z.number().positive(),
    shelfOffsetY: z.number(),
    hangsOverFrontEdge: z.boolean().optional(),
    symbol: z.string().optional(),
    description: z.string().optional(),
    pagesToUnlock: z.number().int().nonnegative(),
  }).nullable(),
});

export const ShelfBookSchema = z.object({
  id: identifier,
  title: z.string(),
  author: nullableString,
  total_pages: identifier.nullable(),
  pages_read: z.number().int().nonnegative(),
  spine_size: z.enum(["pequeno", "medio", "grande"]),
  spine_color: colorSchema,
  quote_card_color: colorSchema.nullable(),
  external_cover_url: coverUrlSchema,
  cover_url: z.url().nullable(),
  shelf_position: z.number().int().min(1).max(SHELF_CAPACITY),
  reading_status: z.enum(["Quero ler", "Lendo", "Concluído"]),
  rating: z.number().min(0.5).max(5).nullable(),
});

export const ShelfDecorationSchema = z.object({
  id: identifier,
  decoration_key: z.string(),
  position_start: z.number().int().min(1).max(SHELF_CAPACITY),
});

export const ShelfResponseSchema = z.object({
  id: identifier,
  shelf_order: z.number().int().positive(),
  books: z.array(ShelfBookSchema),
  decorations: z.array(ShelfDecorationSchema),
});

export const ShelvesResponseSchema = z.object({
  shelves: z.array(ShelfResponseSchema),
});

export const ShelfCreatedResponseSchema = z.object({
  id: identifier,
  shelf_order: z.number().int().positive(),
});

export const ShelfLayoutSavedResponseSchema = ShelvesResponseSchema;

export const ShelfDecorationCreatedResponseSchema: z.ZodType<ShelfDecoration> = z.object({
  id: identifier,
  user_id: identifier,
  shelf_id: identifier,
  decoration_key: z.string(),
  position_start: z.number().int().min(1).max(SHELF_CAPACITY),
  created_at: timestamp,
});

export const BookCoverMetadataSchema = z.object({
  book_id: identifier,
  user_id: identifier,
  original_filename: z.string().min(1).max(255),
  mime_type: z.enum(["image/jpeg", "image/png", "image/webp"]),
  byte_size: z.number().int().min(1).max(5 * 1024 * 1024),
  file_sha256: z.string().regex(/^[a-f0-9]{64}$/),
  created_at: timestamp,
  updated_at: timestamp,
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

export const BookCoverSavedResponseSchema = z.object({
  cover: BookCoverMetadataSchema,
});

