import assert from "node:assert/strict";
import { test } from "node:test";
import {
  openLibraryUserAgent,
  withOpenLibraryRateLimit,
} from "../src/catalog/open-library-request";

test("identifica a aplicação e rejeita quebras de linha no contato do User-Agent", () => {
  assert.equal(
    openLibraryUserAgent("dev@example.test"),
    "EstanteLiteraria/1.0 (dev@example.test)",
  );
  assert.equal(
    openLibraryUserAgent("dev@example.test\r\nX-Injected: true"),
    "EstanteLiteraria/1.0",
  );
  assert.equal(
    openLibraryUserAgent(`dev-${"a".repeat(260)}@example.test`),
    "EstanteLiteraria/1.0",
  );
  assert.equal(
    openLibraryUserAgent("contato\t@example.test"),
    "EstanteLiteraria/1.0",
  );
  assert.equal(openLibraryUserAgent("texto-sem-contato"), "EstanteLiteraria/1.0");
  assert.equal(
    openLibraryUserAgent("+55 79 99999-0000"),
    "EstanteLiteraria/1.0 (+55 79 99999-0000)",
  );
});

test("compartilha o intervalo mínimo entre chamadas concorrentes", async () => {
  const startedAt: number[] = [];

  await Promise.all(
    Array.from({ length: 3 }, () =>
      withOpenLibraryRateLimit(
        async () => {
          startedAt.push(Date.now());
        },
        { minimumIntervalMs: 20 },
      ),
    ),
  );

  assert.equal(startedAt.length, 3);
  assert.ok(startedAt[1]! - startedAt[0]! >= 15);
  assert.ok(startedAt[2]! - startedAt[1]! >= 15);
});


test("usa intervalo padrão de um segundo sem contato identificado", async () => {
  const startedAt: number[] = [];

  await Promise.all(
    Array.from({ length: 2 }, () =>
      withOpenLibraryRateLimit(async () => {
        startedAt.push(Date.now());
      }),
    ),
  );

  assert.equal(startedAt.length, 2);
  assert.ok(
    startedAt[1]! - startedAt[0]! >= 900,
    "O intervalo sem contato deve ser aproximadamente um segundo.",
  );
});

test("usa intervalo padrão identificado de aproximadamente 334 ms", async () => {
  const startedAt: number[] = [];

  await Promise.all(
    Array.from({ length: 2 }, () =>
      withOpenLibraryRateLimit(
        async () => {
          startedAt.push(Date.now());
        },
        { contact: "estante@example.test" },
      ),
    ),
  );

  assert.equal(startedAt.length, 2);
  assert.ok(
    startedAt[1]! - startedAt[0]! >= 300,
    "O intervalo identificado deve ser aproximadamente 334 ms.",
  );
});