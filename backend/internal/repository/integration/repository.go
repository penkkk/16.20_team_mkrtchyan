package integration

import (
	"context"
	"time"

	"opd/internal/db"

	"github.com/jackc/pgx/v5"
)

type Book struct {
	ID     string `json:"id"`
	Title  string `json:"title"`
	Author string `json:"author"`
	Topic  string `json:"topic"`
}

type ReaderOpen struct {
	OpenedAt time.Time `json:"opened_at" db:"opened_at"`
	BookID   string    `json:"book_id" db:"book_id"`
	UserID   string    `json:"user_id" db:"user_id"`
	ID       int64     `json:"id"`
}

type Subscription struct {
	ExpiresAt *string `json:"expires_at"`
	Status    string  `json:"status"`
}

type User struct {
	RegisteredAt time.Time    `json:"registered_at"`
	ID           string       `json:"id"`
	DisplayName  string       `json:"display_name"`
	Subscription Subscription `json:"subscription"`
}

type Repository struct{ db db.DBTX }

func New(dbt db.DBTX) *Repository { return &Repository{db: dbt} }

func (r *Repository) Books(ctx context.Context) ([]Book, error) {
	rows, err := r.db.Query(ctx, `
		SELECT id::text, left(title, 150) AS title, left(author, 150) AS author, left(topic, 50) AS topic
		FROM books ORDER BY id`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowToStructByName[Book])
}

func (r *Repository) ReaderOpens(ctx context.Context, afterID int64, limit int) ([]ReaderOpen, error) {
	rows, err := r.db.Query(ctx, `
		SELECT id, book_id::text AS book_id, user_id::text AS user_id, opened_at
		FROM reader_opens
		WHERE id > $1 AND opened_at < now() - interval '5 seconds'
		ORDER BY id LIMIT $2`, afterID, limit)
	if err != nil {
		return nil, err
	}
	opens, err := pgx.CollectRows(rows, pgx.RowToStructByName[ReaderOpen])
	for i := range opens {
		opens[i].OpenedAt = opens[i].OpenedAt.UTC()
	}
	return opens, err
}

func (r *Repository) Users(ctx context.Context) ([]User, error) {
	// A subscription is active while it is not cancelled and not expired, the same
	// rule as the subscription service. expires_at is the date access actually ends:
	// the cancellation date for a subscription cancelled early.
	rows, err := r.db.Query(ctx, `
		SELECT u.id::text,
		       left(coalesce(nullif(concat_ws(' ', nullif(btrim(u.name), ''), nullif(btrim(u.surname), '')), ''), u.username), 100),
		       u.created_at,
		       CASE WHEN s.cancelled_at IS NULL AND s.expires_at > now()
		            THEN 'active' ELSE 'inactive' END,
		       to_char((least(s.expires_at, s.cancelled_at) AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD')
		FROM auth.users u
		LEFT JOIN subscriptions s ON s.user_id = u.id
		ORDER BY u.id`)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (User, error) {
		var user User
		err := row.Scan(&user.ID, &user.DisplayName, &user.RegisteredAt, &user.Subscription.Status, &user.Subscription.ExpiresAt)
		user.RegisteredAt = user.RegisteredAt.UTC()
		return user, err
	})
}
