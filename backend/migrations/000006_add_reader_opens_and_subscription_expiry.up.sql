BEGIN;

ALTER TABLE auth.users ADD COLUMN subscription_expires_at DATE;

-- A deleted user or book must not delete its historical events.
CREATE TABLE reader_opens (
    id BIGSERIAL PRIMARY KEY,
    book_id UUID NOT NULL,
    user_id UUID NOT NULL,
    opened_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

COMMIT;
