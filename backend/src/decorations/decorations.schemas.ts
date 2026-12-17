import "../openapi/zod-openapi.setup";
import { z } from "zod";
import { MAX_DECORATION_START } from "@estante/shared";

export const addDecorationSchema = z.object({
  decoration_key: z.string().trim().min(1).max(80),
  position_start: z.number().int().min(1).max(MAX_DECORATION_START),
}).strict();

export const decorationFilterQuerySchema = z.object({
  status: z.enum(["all", "unlocked", "locked", "placed", "available"]).optional(),
});

export type DecorationStatusFilter = NonNullable<
  z.infer<typeof decorationFilterQuerySchema>["status"]
>;
