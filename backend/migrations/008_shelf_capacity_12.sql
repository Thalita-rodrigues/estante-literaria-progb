-- 008_shelf_capacity_12.sql
-- Amplia a capacidade física de cada prateleira de 8 para 12 posições (L + D <= 12).

ALTER TABLE books
    DROP CONSTRAINT IF EXISTS books_shelf_position_range;

ALTER TABLE books
    ADD CONSTRAINT books_shelf_position_range
        CHECK (shelf_position BETWEEN 1 AND 12);

ALTER TABLE shelf_decorations
    DROP CONSTRAINT IF EXISTS shelf_decorations_position_range;

ALTER TABLE shelf_decorations
    ADD CONSTRAINT shelf_decorations_position_range
        CHECK (position_start BETWEEN 1 AND 12);
