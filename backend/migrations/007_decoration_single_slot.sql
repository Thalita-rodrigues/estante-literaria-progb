-- 007_decoration_single_slot.sql
-- Atualiza a regra física para que cada decoração ocupe 1 espaço (1..8), seguindo L + D <= 8.

ALTER TABLE shelf_decorations
    DROP CONSTRAINT IF EXISTS shelf_decorations_position_range;

ALTER TABLE shelf_decorations
    ADD CONSTRAINT shelf_decorations_position_range
        CHECK (position_start BETWEEN 1 AND 8);
