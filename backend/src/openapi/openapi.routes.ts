import { Router } from "express";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";
import { openApiDocument } from "./document";

const swaggerContentSecurityPolicy = helmet.contentSecurityPolicy({
  useDefaults: true,
  directives: {
    "script-src": ["'self'", "'unsafe-inline'"],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:"],
    "connect-src": ["'self'"],
    "font-src": ["'self'", "data:"],
  },
});

export function openApiRoutes() {
  const router = Router();

  router.get("/openapi.json", (_req, res) => {
    res
      .status(200)
      .type("application/json")
      .set("Cache-Control", "public, max-age=300")
      .json(openApiDocument);
  });

  router.use(
    "/docs",
    swaggerContentSecurityPolicy,
    swaggerUi.serve,
    swaggerUi.setup(openApiDocument, {
      customSiteTitle: "Estante Literária — Documentação da API",
      swaggerOptions: {
        displayRequestDuration: true,
        docExpansion: "list",
        filter: true,
        persistAuthorization: false,
        tryItOutEnabled: true,
      },
    }),
  );

  return router;
}
