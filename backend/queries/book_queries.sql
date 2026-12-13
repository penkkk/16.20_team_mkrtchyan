-- name: CreateBook :one
INSERT INTO books (title, author, description, access_level, level, topic, book_key, cover_key, book_filename)
VALUES (sqlc.arg(title), sqlc.arg(author), sqlc.arg(description), sqlc.arg(access_level), sqlc.arg(level), sqlc.arg(topic), sqlc.arg(book_key), sqlc.arg(cover_key), sqlc.arg(book_filename))
RETURNING id::text;

-- name: ListBooks :many
SELECT id::text, title, author, description, access_level, level, topic
FROM books
WHERE (sqlc.arg(search)::text = ''
    OR strpos(lower(title), lower(sqlc.arg(search)::text)) > 0
    OR strpos(lower(author), lower(sqlc.arg(search)::text)) > 0
    OR (NOT sqlc.arg(title_author_only)::boolean AND strpos(lower(topic), lower(sqlc.arg(search)::text)) > 0))
  AND (sqlc.arg(topic)::text = '' OR lower(topic) = lower(sqlc.arg(topic)::text))
ORDER BY created_at DESC, id DESC
LIMIT sqlc.arg(page_limit)::bigint OFFSET sqlc.arg(page_offset)::bigint;

-- name: GetBook :one
SELECT title, book_key, cover_key, book_filename, access_level
FROM books WHERE id = sqlc.arg(book_id)::text::uuid;

-- name: DeleteBook :execrows
DELETE FROM books WHERE id = sqlc.arg(book_id)::text::uuid;

-- name: GetBookForReader :one
-- A subscription grants access while it is not cancelled and not expired,
-- the same rule as the subscription service.
SELECT b.title, b.book_key, b.cover_key, b.book_filename,
       (b.access_level = 'free'
        OR COALESCE(s.cancelled_at IS NULL AND s.expires_at > now(), false))::boolean AS allowed
FROM books b
LEFT JOIN subscriptions s ON s.user_id = sqlc.arg(user_id)::text::uuid
WHERE b.id = sqlc.arg(book_id)::text::uuid;

-- name: RecordReaderOpen :exec
-- Serialize writers before assigning IDs so a later ID cannot commit first.
WITH writer AS MATERIALIZED (SELECT pg_advisory_xact_lock('reader_opens'::regclass::oid::bigint))
INSERT INTO reader_opens (book_id, user_id)
SELECT sqlc.arg(book_id)::text::uuid, sqlc.arg(user_id)::text::uuid
FROM writer;
