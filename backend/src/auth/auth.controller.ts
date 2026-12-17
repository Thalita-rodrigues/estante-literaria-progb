import type { RequestHandler } from "express";
import type { Database, TransactionOptions } from "../db";
import { AppError } from "../errors";
import { authService } from "./auth.service";

export function authController(
  db: Database,
  transactionOptions: TransactionOptions = {},
) {
  const service = authService(db, transactionOptions);

  const register: RequestHandler = async (req, res) => {
    res.status(201).json(await service.register(req.body));
  };

  const login: RequestHandler = async (req, res) => {
    res.json(await service.login(req.body));
  };

  const logout: RequestHandler = async (_req, res) => {
    await service.logout(res.locals.token);
    res.status(204).end();
  };

  const requireSession: RequestHandler = async (req, res, next) => {
    const token = req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
    if (!token) {
      throw new AppError(401, "Entre para acessar sua estante.", "UNAUTHORIZED");
    }
    res.locals.user = await service.authenticate(token);
    res.locals.token = token;
    next();
  };

  return { register, login, logout, requireSession };
}
