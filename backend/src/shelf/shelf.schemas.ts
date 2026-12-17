import { z } from "zod";
import { MAX_DECORATION_START, SHELF_CAPACITY } from "@estante/shared";

const positiveId = z.number().int().positive().max(2_147_483_647);

export const shelfLayoutSchema = z.object({
  shelves: z.array(
    z.object({
      id: positiveId,
      books: z.array(
        z.object({
          id: positiveId,
          position: z.number().int().min(1).max(SHELF_CAPACITY),
        }).strict(),
      ),
      decorations: z.array(
        z.object({
          id: positiveId,
          position_start: z.number().int().min(1).max(MAX_DECORATION_START),
        }).strict(),
      ),
    }).strict(),
  ),
}).strict();

export type ShelfLayoutInput = z.infer<typeof shelfLayoutSchema>;
