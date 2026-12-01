package subscription

import (
	"context"
	"errors"
	"time"

	"opd/internal/db"

	"github.com/jackc/pgx/v5"
)

type PostgresRepository struct{ queries *db.Queries }

func NewPostgresRepository(dbt db.DBTX) *PostgresRepository {
	return &PostgresRepository{queries: db.New(dbt)}
}

type Record struct {
	StartsAt    time.Time
	ExpiresAt   time.Time
	CancelledAt *time.Time
}

func (r *PostgresRepository) Get(ctx context.Context, userID string) (*Record, error) {
	row, err := r.queries.GetSubscription(ctx, userID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	record := Record{StartsAt: row.StartsAt.Time, ExpiresAt: row.ExpiresAt.Time}
	if row.CancelledAt.Valid {
		record.CancelledAt = &row.CancelledAt.Time
	}
	return &record, nil
}

func (r *PostgresRepository) Activate(ctx context.Context, userID string, duration time.Duration) error {
	// The conditional upsert keeps repeated and concurrent activation idempotent.
	return r.queries.ActivateSubscription(ctx, db.ActivateSubscriptionParams{UserID: userID, DurationSeconds: duration.Seconds()})
}

func (r *PostgresRepository) Cancel(ctx context.Context, userID string) error {
	return r.queries.CancelSubscription(ctx, userID)
}
