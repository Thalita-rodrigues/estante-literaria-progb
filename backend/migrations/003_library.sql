-- 003_library.sql
-- Livros, avaliacoes e citacoes.
-- A origem externa e opcional: livros manuais nao possuem provider/source_id.

CREATE TABLE books (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id INTEGER NOT NULL,
    shelf_id INTEGER NOT NULL,
    shelf_position SMALLINT NOT NULL,

    title VARCHAR(300) NOT NULL,
    author VARCHAR(300),
    publisher VARCHAR(200),
    publication_date VARCHAR(30),
    edition_label VARCHAR(150),

    isbn_10 VARCHAR(10),
    isbn_13 VARCHAR(13),
    isbn13_key VARCHAR(13),

    total_pages INTEGER,
    pages_read INTEGER NOT NULL DEFAULT 0,

    spine_size VARCHAR(10) NOT NULL DEFAULT 'medio',
    spine_color VARCHAR(7) NOT NULL,
    quote_card_color VARCHAR(7),

    source_provider VARCHAR(30),
    source_id VARCHAR(255),
    external_cover_url TEXT,
    edition_fingerprint VARCHAR(64) NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT books_title_not_blank CHECK (length(btrim(title)) > 0),
    CONSTRAINT books_author_not_blank CHECK (author IS NULL OR length(btrim(author)) > 0),
    CONSTRAINT books_publisher_not_blank CHECK (publisher IS NULL OR length(btrim(publisher)) > 0),

    CONSTRAINT books_shelf_position_range CHECK (shelf_position BETWEEN 1 AND 8),
    CONSTRAINT books_shelf_position_unique
        UNIQUE (shelf_id, shelf_position)
        DEFERRABLE INITIALLY DEFERRED,

    CONSTRAINT books_total_pages_positive CHECK (total_pages IS NULL OR total_pages > 0),
    CONSTRAINT books_pages_read_nonnegative CHECK (pages_read >= 0),
    CONSTRAINT books_pages_read_not_over_total
        CHECK (total_pages IS NULL OR pages_read <= total_pages),

    CONSTRAINT books_spine_size_valid
        CHECK (spine_size IN ('pequeno', 'medio', 'grande')),
    CONSTRAINT books_spine_color_format
        CHECK (spine_color ~ '^#[0-9A-Fa-f]{6}$'),
    CONSTRAINT books_quote_card_color_format
        CHECK (quote_card_color IS NULL OR quote_card_color ~ '^#[0-9A-Fa-f]{6}$'),

    CONSTRAINT books_isbn10_format
        CHECK (isbn_10 IS NULL OR isbn_10 ~ '^[0-9]{9}[0-9X]$'),
    CONSTRAINT books_isbn13_format
        CHECK (isbn_13 IS NULL OR isbn_13 ~ '^[0-9]{13}$'),
    CONSTRAINT books_isbn13_key_format
        CHECK (isbn13_key IS NULL OR isbn13_key ~ '^[0-9]{13}$'),
    CONSTRAINT books_isbn_requires_canonical_key
        CHECK ((isbn_10 IS NULL AND isbn_13 IS NULL) OR isbn13_key IS NOT NULL),

    CONSTRAINT books_source_provider_valid
        CHECK (source_provider IS NULL OR source_provider IN ('google_books', 'open_library')),
    CONSTRAINT books_source_pair_consistent
        CHECK ((source_provider IS NULL) = (source_id IS NULL)),
    CONSTRAINT books_source_id_not_blank
        CHECK (source_id IS NULL OR length(btrim(source_id)) > 0),

    CONSTRAINT books_edition_fingerprint_format
        CHECK (edition_fingerprint ~ '^[0-9a-f]{64}$'),

    CONSTRAINT books_user_fk
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT books_shelf_owner_fk
        FOREIGN KEY (shelf_id, user_id)
        REFERENCES shelves(id, user_id)
        ON DELETE NO ACTION
        DEFERRABLE INITIALLY DEFERRED,

    -- Necessario para a FK composta da tabela book_covers.
    CONSTRAINT books_id_user_unique UNIQUE (id, user_id)
);

CREATE INDEX books_user_created_idx
    ON books (user_id, created_at DESC, id DESC);

-- O ISBN-13 canonico tambem representa um ISBN-10 convertido.
-- A conversao e a validacao do digito de controle ficam no backend.
CREATE UNIQUE INDEX books_user_isbn13_key_unique
    ON books (user_id, isbn13_key)
    WHERE isbn13_key IS NOT NULL;

CREATE UNIQUE INDEX books_user_provider_id_unique
    ON books (user_id, source_provider, source_id)
    WHERE source_provider IS NOT NULL AND source_id IS NOT NULL;

-- Fingerprint e indice de busca, nao restricao UNIQUE: casos bibliograficos
-- ambiguos sao confirmados pelo backend; edicoes distintas podem compartilhar
-- metadados incompletos e ser aceitas com confirm_possible_duplicate.
CREATE INDEX books_user_fingerprint_idx
    ON books (user_id, edition_fingerprint);

CREATE INDEX books_user_title_idx
    ON books (user_id, lower(btrim(title)));

CREATE TABLE reviews (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    book_id INTEGER NOT NULL UNIQUE,
    rating NUMERIC NOT NULL,
    opinion TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT reviews_rating_range CHECK (rating BETWEEN 0.5 AND 5.0),
    CONSTRAINT reviews_rating_half_steps CHECK (rating * 2 = trunc(rating * 2)),
    CONSTRAINT reviews_opinion_length CHECK (opinion IS NULL OR length(opinion) <= 5000),
    CONSTRAINT reviews_book_fk
        FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
);

CREATE TABLE quotes (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    book_id INTEGER NOT NULL,
    quote_text TEXT NOT NULL,
    page_number INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT quotes_text_not_blank CHECK (length(btrim(quote_text)) > 0),
    CONSTRAINT quotes_text_length CHECK (length(quote_text) <= 5000),
    CONSTRAINT quotes_page_positive CHECK (page_number IS NULL OR page_number > 0),
    CONSTRAINT quotes_book_fk
        FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
);

CREATE INDEX quotes_book_idx ON quotes (book_id, id DESC);

CREATE TRIGGER books_set_updated_at
    BEFORE UPDATE ON books
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER reviews_set_updated_at
    BEFORE UPDATE ON reviews
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER quotes_set_updated_at
    BEFORE UPDATE ON quotes
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
