package subscription

import subscriptionservice "opd/internal/service/subscription"

type Handler struct {
	service subscriptionservice.SubscriptionService
}

func NewHandler(service subscriptionservice.SubscriptionService) *Handler {
	return &Handler{service: service}
}
