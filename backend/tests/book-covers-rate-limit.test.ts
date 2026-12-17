import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { createApp } from "../src/app";
import type { Database, QueryResult } from "../src/db";

const database: Database = {
  async query(): Promise<QueryResult> {
    throw new Error("O banco não deve ser consultado em requisições sem autenticação.");
  },
};

const app = createApp(database);

test("limita uploads e importações antes de autenticar a requisição", async () => {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    await request(app)
      .post("/api/books/1/cover/import")
      .expect(401);
  }

  const importLimit = await request(app)
    .post("/api/books/1/cover/import")
    .expect(429);
  assert.equal(importLimit.body.error.code, "COVER_IMPORT_RATE_LIMITED");

  for (let attempt = 0; attempt < 20; attempt += 1) {
    await request(app)
      .put("/api/books/1/cover")
      .set("Content-Type", "image/png")
      .send(Buffer.from("sem autenticacao"))
      .expect(401);
  }

  const uploadLimit = await request(app)
    .put("/api/books/1/cover")
    .set("Content-Type", "image/png")
    .send(Buffer.from("sem autenticacao"))
    .expect(429);
  assert.equal(uploadLimit.body.error.code, "COVER_UPLOAD_RATE_LIMITED");
});
