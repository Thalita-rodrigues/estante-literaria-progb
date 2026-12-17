-- 002_shelves.sql
-- Uma conta possui uma estante virtual composta por varias prateleiras.
-- A primeira prateleira e criada pelo fluxo de cadastro do backend.

CREATE TABLE shelves (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id INTEGER NOT NULL,
    shelf_order INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT shelves_order_positive CHECK (shelf_order > 0),
    CONSTRAINT shelves_user_fk
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT shelves_user_order_unique UNIQUE (user_id, shelf_order),
    -- Necessario para FKs compostas que garantem a propriedade da prateleira.
    CONSTRAINT shelves_id_user_unique UNIQUE (id, user_id)
);
