package service

import (
	"opd/internal/repository"
	authservice "opd/internal/service/auth"
	bookservice "opd/internal/service/book"
	subscriptionservice "opd/internal/service/subscription"
	token "opd/internal/service/token"

	"github.com/redis/go-redis/v9"
)

type Services struct {
	Auth         authservice.AuthService
	Book         bookservice.BookService
	Subscription subscriptionservice.SubscriptionService
}

type BookConfig struct {
	Storage      bookservice.Storage
	BooksBucket  string
	CoversBucket string
}

func NewServices(
	repositories *repository.Repositories,
	tokens token.Manager,
	redisClient *redis.Client,
	oauthConfig authservice.OAuthConfig,
	bookConfig BookConfig,
) *Services {
	return &Services{
		Book:         bookservice.NewBookService(repositories.Book, bookConfig.Storage, bookConfig.BooksBucket, bookConfig.CoversBucket),
		Subscription: subscriptionservice.NewSubscriptionService(repositories.Subscription, repositories.Book),
		Auth: authservice.NewAuthService(
			repositories.Auth,
			repositories.TxManager,
			tokens,
			redisClient,
			oauthConfig,
		),
	}
}
