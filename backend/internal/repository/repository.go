package repository

import (
	"opd/internal/db"
	authrepo "opd/internal/repository/auth"
	bookrepo "opd/internal/repository/book"
	subscriptionrepo "opd/internal/repository/subscription"

	"github.com/jackc/pgx/v5/pgxpool"
)

type Repositories struct {
	Auth         *authrepo.AuthPostgresRepository
	Book         *bookrepo.PostgresRepository
	Subscription *subscriptionrepo.PostgresRepository
	TxManager    *TxManager
}

func NewRepositories(dbt db.DBTX) *Repositories {
	return &Repositories{
		Auth:         authrepo.NewAuthPostgresRepository(dbt),
		Book:         bookrepo.NewPostgresRepository(dbt),
		Subscription: subscriptionrepo.NewPostgresRepository(dbt),
	}
}

func NewRepositoriesWithTxManager(pool *pgxpool.Pool) *Repositories {
	return &Repositories{
		Auth:         authrepo.NewAuthPostgresRepository(pool),
		Book:         bookrepo.NewPostgresRepository(pool),
		Subscription: subscriptionrepo.NewPostgresRepository(pool),
		TxManager:    NewTxManager(pool),
	}
}
