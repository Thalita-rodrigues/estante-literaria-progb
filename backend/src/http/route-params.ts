import { AppError } from "../errors";
import { positiveIdRouteParamSchema } from "./route-params.schemas";

/** Converte um parâmetro de rota validado em identificador inteiro do PostgreSQL. */
export function positiveIdParam(value: unknown): number {
  const parsed = positiveIdRouteParamSchema.safeParse(String(value));

  if (!parsed.success) {
    throw new AppError(400, "Identificador inválido.", "INVALID_ID");
  }

  return Number(parsed.data);
}
