import "../openapi/zod-openapi.setup";
import { z } from "zod";

export const credentialsSchema = z.object({
  email: z
    .email("Informe um e-mail válido.")
    .max(200)
    .transform((value) => value.toLowerCase()),
  password: z.string().min(8, "Use ao menos 8 caracteres.").max(128),
});

export const registrationSchema = credentialsSchema.extend({
  name: z.string().trim().min(2, "Informe seu nome.").max(100),
});
