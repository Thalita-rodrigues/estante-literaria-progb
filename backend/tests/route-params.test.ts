import assert from "node:assert/strict";
import { test } from "node:test";
import { AppError } from "../src/errors";
import { positiveIdParam } from "../src/http/route-params";
import { positiveIdRouteParamSchema } from "../src/http/route-params.schemas";

test("parâmetro de rota aceita identificadores positivos dentro do INTEGER", () => {
  assert.equal(positiveIdParam("1"), 1);
  assert.equal(positiveIdParam("123"), 123);
  assert.equal(positiveIdParam("2147483647"), 2_147_483_647);
});

test("parâmetro de rota rejeita valores fora do contrato", () => {
  for (const value of ["", "0", "-1", "+1", "01", "1.5", "abc", "2147483648"]) {
    assert.throws(
      () => positiveIdParam(value),
      (error: unknown) =>
        error instanceof AppError &&
        error.status === 400 &&
        error.code === "INVALID_ID",
    );
  }
});

test("schema de parâmetros documenta o mesmo limite usado pelo controlador", () => {
  assert.equal(positiveIdRouteParamSchema.safeParse("123").success, true);
  assert.equal(positiveIdRouteParamSchema.safeParse("0").success, false);
  assert.equal(positiveIdRouteParamSchema.safeParse("2147483648").success, false);
});
