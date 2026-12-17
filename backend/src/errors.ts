import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";

export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = "INVALID_REQUEST",
    public details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: err.issues
          .map((issue) => `${issue.path.join(".") || "dados"}: ${issue.message}`)
          .join("; "),
      },
    });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.status).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err?.code === "23505") {
    res.status(409).json({
      error: {
        code: "CONFLICT",
        message: "Este registro já existe. Confira os dados informados.",
      },
    });
    return;
  }

  if (err?.type === "entity.parse.failed") {
    res.status(400).json({
      error: {
        code: "INVALID_JSON",
        message: "O corpo da requisição não é um JSON válido.",
      },
    });
    return;
  }

  if (err?.type === "entity.too.large") {
    res.status(413).json({
      error: {
        code: "PAYLOAD_TOO_LARGE",
        message: "O conteúdo enviado é muito grande.",
      },
    });
    return;
  }

  console.error("Erro interno na API:", err?.code ?? err?.name ?? "UNKNOWN");
  res.status(500).json({
    error: {
      code: "INTERNAL_ERROR",
      message: "Não foi possível concluir a operação. Tente novamente.",
    },
  });
};
