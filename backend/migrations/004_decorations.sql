-- 004_decorations.sql
-- Separa o inventario desbloqueado das instancias posicionadas na estante.
-- O catalogo valido (nome, nivel, asset) permanece centralizado em shared.

CREATE TABLE user_unlocked_decorations (
    user_id INTEGER NOT NULL,
    decoration_key VARCHAR(80) NOT NULL,
    unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT user_unlocked_decorations_pk
        PRIMARY KEY (user_id, decoration_key),
    CONSTRAINT user_unlocked_decoration_key_not_blank
        CHECK (length(btrim(decoration_key)) > 0),
    CONSTRAINT user_unlocked_decorations_user_fk
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE shelf_decorations (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id INTEGER NOT NULL,
    shelf_id INTEGER NOT NULL,
    decoration_key VARCHAR(80) NOT NULL,
    position_start SMALLINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT shelf_decorations_position_range
        CHECK (position_start BETWEEN 1 AND 7),
    CONSTRAINT shelf_decorations_key_not_blank
        CHECK (length(btrim(decoration_key)) > 0),

    CONSTRAINT shelf_decorations_user_fk
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT shelf_decorations_shelf_owner_fk
        FOREIGN KEY (shelf_id, user_id)
        REFERENCES shelves(id, user_id)
        ON DELETE NO ACTION
        DEFERRABLE INITIALLY DEFERRED,
    CONSTRAINT shelf_decorations_unlock_fk
        FOREIGN KEY (user_id, decoration_key)
        REFERENCES user_unlocked_decorations(user_id, decoration_key)
        ON DELETE NO ACTION
        DEFERRABLE INITIALLY DEFERRED
);

CREATE INDEX shelf_decorations_shelf_position_idx
    ON shelf_decorations (shelf_id, position_start);

-- A ausencia de sobreposicao entre livros e decoracoes e validada pelo backend
-- dentro de transacao, bloqueando a linha da prateleira com FOR UPDATE.
