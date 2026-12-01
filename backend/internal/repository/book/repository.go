package book

import "opd/internal/db"

type PostgresRepository struct {
	queries *db.Queries
}

func NewPostgresRepository(dbt db.DBTX) *PostgresRepository {
	return &PostgresRepository{queries: db.New(dbt)}
}
