
-- 006_open_library_only.sql
-- Restringe o provedor externo do catalogo a Open Library.
-- Livros cadastrados manualmente continuam com source_provider NULL.

ALTER TABLE books
    DROP CONSTRAINT books_source_provider_valid;

ALTER TABLE books
    ADD CONSTRAINT books_source_provider_valid
    CHECK (source_provider IS NULL OR source_provider = 'open_library');
