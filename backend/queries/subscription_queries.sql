-- name: GetSubscription :one
SELECT starts_at, expires_at, cancelled_at
FROM subscriptions WHERE user_id = sqlc.arg(user_id)::text::uuid;

-- name: ActivateSubscription :exec
INSERT INTO subscriptions (user_id, starts_at, expires_at)
VALUES (sqlc.arg(user_id)::text::uuid, now(), now() + sqlc.arg(duration_seconds)::double precision * interval '1 second')
ON CONFLICT (user_id) DO UPDATE
SET starts_at = now(), expires_at = now() + sqlc.arg(duration_seconds)::double precision * interval '1 second', cancelled_at = NULL
WHERE subscriptions.cancelled_at IS NOT NULL OR subscriptions.expires_at <= now();

-- name: CancelSubscription :exec
UPDATE subscriptions SET cancelled_at = now()
WHERE user_id = sqlc.arg(user_id)::text::uuid AND cancelled_at IS NULL;
