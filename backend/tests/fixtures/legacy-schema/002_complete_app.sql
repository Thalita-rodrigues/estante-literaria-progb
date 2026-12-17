-- Extensão da estrutura original: preserva livros e citações existentes.
ALTER TABLE users ADD COLUMN password_hash TEXT;
ALTER TABLE users ADD COLUMN shelf_theme VARCHAR(20) NOT NULL DEFAULT 'oak';
ALTER TABLE users ADD COLUMN shelf_decorations JSONB NOT NULL DEFAULT '["plant"]';
CREATE UNIQUE INDEX users_email_lower_unique ON users (lower(email));
ALTER TABLE books ADD COLUMN cover_url TEXT;
ALTER TABLE books ADD COLUMN source_id VARCHAR(100);
CREATE INDEX books_user_idx ON books(user_id);
CREATE INDEX quotes_book_idx ON quotes(book_id);
CREATE TABLE sessions (
  token_hash VARCHAR(64) PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX sessions_expiry_idx ON sessions(expires_at);
ALTER TABLE reviews DROP CONSTRAINT reviews_book_id_fkey;
ALTER TABLE reviews ADD CONSTRAINT reviews_book_id_fkey FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE;
ALTER TABLE quotes DROP CONSTRAINT quotes_book_id_fkey;
ALTER TABLE quotes ADD CONSTRAINT quotes_book_id_fkey FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE;
