CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE index_jobs (
    book_id UUID PRIMARY KEY REFERENCES books(id) ON DELETE CASCADE,
    state TEXT NOT NULL DEFAULT 'queued'
        CHECK (state IN ('queued', 'processing', 'indexed', 'failed', 'not_supported')),
    attempts INTEGER NOT NULL DEFAULT 0,
    lease_token UUID,
    lease_until TIMESTAMPTZ,
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    model_version TEXT,
    error TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX index_jobs_pending_idx ON index_jobs(state, next_attempt_at, updated_at);

CREATE TABLE book_pages (
    book_id UUID NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    page_number INTEGER NOT NULL CHECK (page_number > 0),
    text TEXT NOT NULL,
    PRIMARY KEY (book_id, page_number)
);

CREATE TABLE book_chunks (
    book_id UUID NOT NULL,
    page_number INTEGER NOT NULL,
    chunk_index INTEGER NOT NULL CHECK (chunk_index >= 0),
    text TEXT NOT NULL,
    text_search TSVECTOR GENERATED ALWAYS AS (to_tsvector('russian', text)) STORED,
    embedding vector(1024) NOT NULL,
    model_version TEXT NOT NULL,
    PRIMARY KEY (book_id, page_number, chunk_index),
    FOREIGN KEY (book_id, page_number) REFERENCES book_pages(book_id, page_number) ON DELETE CASCADE
);
CREATE INDEX book_chunks_fts_idx ON book_chunks USING gin(text_search);
CREATE INDEX book_chunks_embedding_idx ON book_chunks USING hnsw(embedding vector_cosine_ops);

-- The trigger keeps book creation and job enqueueing in the same transaction,
-- including books created outside the Go API. Updates invalidate old leases.
CREATE FUNCTION enqueue_book_index() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO index_jobs(book_id) VALUES (NEW.id)
    ON CONFLICT (book_id) DO UPDATE SET
        state='queued', attempts=0, lease_token=NULL, lease_until=NULL,
        next_attempt_at=now(), model_version=NULL, error=NULL, updated_at=now();
    DELETE FROM book_pages WHERE book_id=NEW.id;
    RETURN NEW;
END;
$$;

CREATE TRIGGER book_created_index AFTER INSERT ON books
FOR EACH ROW EXECUTE FUNCTION enqueue_book_index();
CREATE TRIGGER book_file_updated_index AFTER UPDATE OF book_key ON books
FOR EACH ROW WHEN (OLD.book_key IS DISTINCT FROM NEW.book_key)
EXECUTE FUNCTION enqueue_book_index();

INSERT INTO index_jobs(book_id) SELECT id FROM books;
