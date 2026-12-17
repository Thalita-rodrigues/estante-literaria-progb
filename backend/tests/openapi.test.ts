import assert from "node:assert/strict";
import { test } from "node:test";
import SwaggerParser from "@apidevtools/swagger-parser";
import request from "supertest";
import { createApp } from "../src/app";
import type { Database, QueryResult } from "../src/db";

const unusedDatabase: Database = {
  async query(): Promise<QueryResult> {
    throw new Error("Este teste não deve acessar o banco de dados.");
  },
};

const app = createApp(unusedDatabase, { testing: true });

type OpenApiOperationForAssertions = {
  security?: unknown[];
  deprecated?: boolean;
};

type OpenApiPathItemForAssertions = {
  get?: OpenApiOperationForAssertions;
  post?: OpenApiOperationForAssertions;
  put?: OpenApiOperationForAssertions;
  patch?: OpenApiOperationForAssertions;
  delete?: OpenApiOperationForAssertions;
};

type OpenApiDocumentForAssertions = {
  openapi: string;
  info: { title: string };
  servers?: Array<{ url: string }>;
  components?: { securitySchemes?: Record<string, unknown> };
  paths: Record<string, OpenApiPathItemForAssertions>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOperationForAssertions(value: unknown): value is OpenApiOperationForAssertions {
  if (!isRecord(value)) return false;

  return (
    (value.security === undefined || Array.isArray(value.security)) &&
    (value.deprecated === undefined || typeof value.deprecated === "boolean")
  );
}

function isPathItemForAssertions(value: unknown): value is OpenApiPathItemForAssertions {
  if (!isRecord(value)) return false;

  const methods = ["get", "post", "put", "patch", "delete"] as const;
  return methods.every(
    (method) => value[method] === undefined || isOperationForAssertions(value[method]),
  );
}

function isOpenApiDocumentForAssertions(value: unknown): value is OpenApiDocumentForAssertions {
  if (!isRecord(value)) return false;
  if (typeof value.openapi !== "string") return false;
  if (!isRecord(value.info) || typeof value.info.title !== "string") return false;
  if (!isRecord(value.paths)) return false;

  if (
    value.servers !== undefined &&
    (!Array.isArray(value.servers) ||
      !value.servers.every((server) => isRecord(server) && typeof server.url === "string"))
  ) {
    return false;
  }

  if (value.components !== undefined) {
    if (!isRecord(value.components)) return false;
    const schemes = value.components.securitySchemes;
    if (schemes !== undefined && !isRecord(schemes)) return false;
  }

  return Object.values(value.paths).every(isPathItemForAssertions);
}

test("a especificação OpenAPI é pública, válida e descreve a API atual", async () => {
  const response = await request(app)
    .get("/api/openapi.json")
    .expect("Content-Type", /application\/json/)
    .expect(200);

  // O parser valida o documento em runtime. Sua declaração de tipos não expõe
  // todos os campos específicos de OpenAPI 3, então inspecionamos o JSON HTTP
  // original após validar estruturalmente os campos usados neste teste.
  await SwaggerParser.validate(response.body);

  const rawDocument: unknown = response.body;
  assert.ok(
    isOpenApiDocumentForAssertions(rawDocument),
    "A API deve retornar um documento OpenAPI com a estrutura esperada.",
  );
  const document = rawDocument;

  assert.equal(document.openapi, "3.0.3");
  assert.equal(document.info.title, "Estante Literária API");
  assert.equal(document.servers?.[0]?.url, "/api");
  assert.ok(document.components?.securitySchemes?.BearerAuth);

  const paths = document.paths;
  assert.ok(paths["/auth/register"]?.post);
  assert.ok(paths["/auth/login"]?.post);
  assert.ok(paths["/books"]?.get);
  assert.ok(paths["/books"]?.post);
  assert.ok(paths["/books/{id}"]?.patch);
  assert.ok(paths["/books/{id}/cover"]?.put);
  assert.ok(paths["/books/{id}/cover"]?.get);
  assert.ok(paths["/books/{id}/cover/import"]?.post);
  assert.ok(paths["/me/shelf-layout"]?.put);
  assert.equal(paths["/me/shelf"]?.patch?.deprecated, true);

  assert.deepEqual(paths["/auth/register"]?.post?.security, []);
  assert.deepEqual(paths["/auth/login"]?.post?.security, []);
});

test("Swagger UI é pública e recebe uma CSP restrita à documentação", async () => {
  const response = await request(app)
    .get("/api/docs/")
    .expect("Content-Type", /html/)
    .expect(200);

  const policy = String(response.headers["content-security-policy"] ?? "");
  assert.match(response.text, /swagger-ui/);
  assert.match(policy, /script-src[^;]*'unsafe-inline'/);
  assert.match(policy, /style-src[^;]*'unsafe-inline'/);
  assert.doesNotMatch(policy, /unsafe-eval/);
});

test("as operações da API permanecem protegidas e com CSP padrão", async () => {
  const response = await request(app).get("/api/books").expect(401);
  const policy = String(response.headers["content-security-policy"] ?? "");

  assert.match(policy, /default-src 'self'/);
  assert.doesNotMatch(policy, /'unsafe-inline'/);
});
