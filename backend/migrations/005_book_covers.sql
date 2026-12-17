-- 005_book_covers.sql
-- Capas enviadas manualmente. O binario fica no PostgreSQL (BYTEA).
-- O backend deve validar o conteudo real da imagem, nao apenas a extensao.

CREATE TABLE book_covers (
    book_id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL,
    original_filename VARCHAR(255) NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    byte_size INTEGER NOT NULL,
    file_data BYTEA NOT NULL,
    file_sha256 VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT book_covers_filename_not_blank
        CHECK (length(btrim(original_filename)) > 0),
    CONSTRAINT book_covers_mime_allowed
        CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
    CONSTRAINT book_covers_size_limit
        CHECK (byte_size BETWEEN 1 AND 5242880),
    CONSTRAINT book_covers_binary_size_matches
        CHECK (octet_length(file_data) = byte_size),
    CONSTRAINT book_covers_sha256_format
        CHECK (file_sha256 ~ '^[0-9a-f]{64}$'),
    CONSTRAINT book_covers_book_owner_fk
        FOREIGN KEY (book_id, user_id)
        REFERENCES books(id, user_id)
        ON DELETE CASCADE
);

CREATE INDEX book_covers_user_idx ON book_covers (user_id);

CREATE TRIGGER book_covers_set_updated_at
    BEFORE UPDATE ON book_covers
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
