package search

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"opd/internal/db"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Params struct {
	Vector                                     *string
	Query, UserID, BookID, Topic, ModelVersion string
	Limit, Offset                              int
}

type Match struct {
	Snippet    string  `json:"snippet"`
	PageNumber int     `json:"page_number"`
	ChunkIndex int     `json:"chunk_index"`
	Score      float64 `json:"score"`
}

type Hit struct {
	BookID, Title, Author, Topic, AccessLevel string
	Matches                                   []Match
	Score                                     float64
	IsAdmin                                   bool
}

type PostgresRepository struct{ pool *pgxpool.Pool }

func NewPostgresRepository(pool *pgxpool.Pool) *PostgresRepository {
	return &PostgresRepository{pool: pool}
}

func (r *PostgresRepository) Search(ctx context.Context, input Params) ([]Hit, error) {
	if input.Limit < 1 || input.Limit > 51 || input.Offset < 0 || input.Offset > 100 {
		return nil, errors.New("invalid search pagination")
	}
	ctx, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()
	tx, err := r.pool.BeginTx(ctx, pgx.TxOptions{AccessMode: pgx.ReadOnly})
	if err != nil {
		return nil, err
	}
	defer func() {
		cleanup, done := context.WithTimeout(context.WithoutCancel(ctx), time.Second)
		defer done()
		_ = tx.Rollback(cleanup)
	}()
	// Iterative HNSW scanning retains recall with restrictive ACL/version filters.
	if _, err = tx.Exec(ctx, "SET LOCAL hnsw.iterative_scan = strict_order; SET LOCAL statement_timeout = '3000ms'"); err != nil {
		return nil, err
	}
	vector := pgtype.Text{}
	if input.Vector != nil {
		vector = pgtype.Text{String: *input.Vector, Valid: true}
	}
	rows, err := db.New(tx).SearchContent(ctx, db.SearchContentParams{
		UserID: input.UserID, BookID: input.BookID, Topic: input.Topic, Query: input.Query,
		QueryVector: vector, ModelVersion: input.ModelVersion,
		ResultLimit: int32(input.Limit), ResultOffset: int32(input.Offset),
	})
	if err != nil {
		return nil, err
	}
	hits := make([]Hit, 0, len(rows))
	for _, row := range rows {
		hit := Hit{BookID: row.BookID, Title: row.Title, Author: row.Author, Topic: row.Topic, AccessLevel: row.AccessLevel, Score: row.Score, IsAdmin: row.IsAdmin}
		if err := json.Unmarshal(row.Matches, &hit.Matches); err != nil {
			return nil, fmt.Errorf("decode search matches: %w", err)
		}
		hits = append(hits, hit)
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return hits, nil
}
