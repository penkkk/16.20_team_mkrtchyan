package subscription

import (
	"context"
	"time"

	bookrepo "opd/internal/repository/book"
	subscriptionrepo "opd/internal/repository/subscription"
)

type SubscriptionService interface {
	Get(ctx context.Context, userID string) (State, error)
	Activate(ctx context.Context, userID string) (State, error)
	Cancel(ctx context.Context, userID string) (State, error)
	CanRead(ctx context.Context, userID, bookID string) (bool, error)
}

type subscriptionRepository interface {
	Get(context.Context, string) (*subscriptionrepo.Record, error)
	Activate(context.Context, string, time.Duration) error
	Cancel(context.Context, string) error
}

type bookRepository interface {
	Get(context.Context, string) (bookrepo.StoredBook, error)
}

type subscriptionService struct {
	repo  subscriptionRepository
	books bookRepository
}

func NewSubscriptionService(repo subscriptionRepository, books bookRepository) SubscriptionService {
	return &subscriptionService{repo: repo, books: books}
}
