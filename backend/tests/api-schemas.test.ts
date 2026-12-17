
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BookResponseSchema,
  ShelfBookSchema,
} from "../src/openapi/api.schemas";

const validCoverUrl =
  "https://covers.openlibrary.org/b/id/12345-M.jpg";

const invalidCoverUrl = "https://example.com/capa.jpg";

test("BookResponseSchema valida URL oficial da Open Library", () => {
  const schema = BookResponseSchema.shape.external_cover_url;

  assert.equal(schema.safeParse(validCoverUrl).success, true);
  assert.equal(schema.safeParse(null).success, true);
  assert.equal(schema.safeParse(invalidCoverUrl).success, false);
});

test("ShelfBookSchema valida URL oficial da Open Library", () => {
  const schema = ShelfBookSchema.shape.external_cover_url;

  assert.equal(schema.safeParse(validCoverUrl).success, true);
  assert.equal(schema.safeParse(null).success, true);
  assert.equal(schema.safeParse(invalidCoverUrl).success, false);
});

test("BookResponseSchema exige cores hexadecimais válidas", () => {
  assert.equal(
    BookResponseSchema.shape.spine_color.safeParse("#503426").success,
    true,
  );

  assert.equal(
    BookResponseSchema.shape.spine_color.safeParse("vermelho").success,
    false,
  );

  assert.equal(
    BookResponseSchema.shape.quote_card_color.safeParse(null).success,
    true,
  );
});

test("ShelfBookSchema exige cores hexadecimais válidas", () => {
  assert.equal(
    ShelfBookSchema.shape.spine_color.safeParse("#503426").success,
    true,
  );

  assert.equal(
    ShelfBookSchema.shape.spine_color.safeParse("azul").success,
    false,
  );

  assert.equal(
    ShelfBookSchema.shape.quote_card_color.safeParse(null).success,
    true,
  );
});
