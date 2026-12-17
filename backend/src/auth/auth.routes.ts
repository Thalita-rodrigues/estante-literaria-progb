import { Router } from "express";
import rateLimit from "express-rate-limit";
import type { Database, TransactionOptions } from "../db";
import { authController } from "./auth.controller";

export function authPublicRoutes(
  db: Database,
  options: { testing?: boolean; transactionOptions?: TransactionOptions } = {},
) {
  const router = Router();
  const controller = authController(db, options.transactionOptions);

  if (!options.testing) {
    router.use(
      "/auth",
      rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 30,
        standardHeaders: true,
        legacyHeaders: false,
        message: {
          error: {
            code: "AUTH_RATE_LIMITED",
            message: "Muitas tentativas. Aguarde 15 minutos.",
          },
        },
      }),
    );
  }

  router.post("/auth/register", controller.register);
  router.post("/auth/login", controller.login);
  return router;
}
