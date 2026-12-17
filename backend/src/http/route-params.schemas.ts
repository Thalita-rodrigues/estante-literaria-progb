import "../openapi/zod-openapi.setup";
import { z } from "zod";

const POSTGRES_INTEGER_MAX = 2_147_483_647;

/**
 * Contrato único para identificadores inteiros positivos recebidos em parâmetros
 * de rota. É compartilhado pela validação HTTP e pela documentação OpenAPI.
 */
export const positiveIdRouteParamSchema = z
  .string()
  .regex(/^[1-9]\d*$/, "Informe um identificador inteiro positivo.")
  .max(10, "O identificador excede o limite do PostgreSQL.")
  .refine(
    (value) => Number(value) <= POSTGRES_INTEGER_MAX,
    "O identificador excede o limite do PostgreSQL.",
  )
  .meta({
    description:
      "Identificador inteiro positivo, limitado ao tipo INTEGER do PostgreSQL.",
    example: "123",
  });
