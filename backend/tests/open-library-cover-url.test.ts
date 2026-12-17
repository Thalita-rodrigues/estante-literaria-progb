import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildOpenLibraryCoverUrl,
  isOpenLibraryCoverUrl,
  parseOpenLibraryCoverUrl,
} from "../src/catalog/open-library-cover-url";

const VALID_COVER_URL = "https://covers.openlibrary.org/b/id/12345-M.jpg";

test("aceita e interpreta somente URLs canônicas de capas Open Library", () => {
  const parsed = parseOpenLibraryCoverUrl(VALID_COVER_URL);

  assert.ok(parsed);
  assert.equal(parsed.coverId, "12345");
  assert.equal(parsed.url.origin, "https://covers.openlibrary.org");
  assert.equal(isOpenLibraryCoverUrl(VALID_COVER_URL), true);
  assert.equal(buildOpenLibraryCoverUrl(12345), VALID_COVER_URL);
});

test("rejeita hosts, caminhos, parâmetros e credenciais não permitidos", () => {
  const invalidUrls = [
    "http://covers.openlibrary.org/b/id/12345-M.jpg",
    "https://example.com/b/id/12345-M.jpg",
    "https://covers.openlibrary.org.evil.example/b/id/12345-M.jpg",
    "https://user@covers.openlibrary.org/b/id/12345-M.jpg",
    "https://covers.openlibrary.org:444/b/id/12345-M.jpg",
    "https://covers.openlibrary.org:443/b/id/12345-M.jpg",
    "https://COVERS.OPENLIBRARY.ORG/b/id/12345-M.jpg",
    "https:\\covers.openlibrary.org\\b\\id\\12345-M.jpg",
    "https://covers.openlibrary.org/b/id/12345-M.jpg?",
    "https://covers.openlibrary.org/b/id/12345-M.jpg#",
    "https://covers.openlibrary.org/b/id/12345-L.jpg",
    "https://covers.openlibrary.org/b/id/12345-M.jpg?redirect=https://example.com",
    "https://covers.openlibrary.org/b/id/12345-M.jpg#fragment",
    "https://covers.openlibrary.org/b/id/0-M.jpg",
    "https://covers.openlibrary.org/b/id/9007199254740992-M.jpg",
    "https://covers.openlibrary.org/b/id/12345-M.jpg/extra",
    " https://covers.openlibrary.org/b/id/12345-M.jpg",
  ];

  for (const value of invalidUrls) {
    assert.equal(isOpenLibraryCoverUrl(value), false, value);
  }
  assert.equal(parseOpenLibraryCoverUrl(null), null);
  assert.equal(parseOpenLibraryCoverUrl("x".repeat(2_049)), null);
});

test("constrói URLs somente para identificadores positivos e seguros", () => {
  assert.equal(buildOpenLibraryCoverUrl(0), null);
  assert.equal(buildOpenLibraryCoverUrl(-1), null);
  assert.equal(buildOpenLibraryCoverUrl(Number.MAX_SAFE_INTEGER + 1), null);
  assert.equal(buildOpenLibraryCoverUrl(1.5), null);
});
