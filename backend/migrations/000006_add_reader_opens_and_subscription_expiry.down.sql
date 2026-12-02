BEGIN;

DROP TABLE reader_opens;
ALTER TABLE auth.users DROP COLUMN subscription_expires_at;

COMMIT;
