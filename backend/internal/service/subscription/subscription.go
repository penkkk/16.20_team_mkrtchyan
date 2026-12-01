package subscription

import (
	"context"
	"fmt"
	"time"
)

const duration = 30 * 24 * time.Hour

func (s *subscriptionService) Get(ctx context.Context, userID string) (State, error) {
	record, err := s.repo.Get(ctx, userID)
	if err != nil {
		return State{}, fmt.Errorf("get subscription: %w", err)
	}
	if record == nil {
		return State{}, nil
	}
	return State{Active: record.CancelledAt == nil && record.ExpiresAt.After(time.Now()), StartsAt: &record.StartsAt, ExpiresAt: &record.ExpiresAt}, nil
}
func (s *subscriptionService) Activate(ctx context.Context, userID string) (State, error) {
	if err := s.repo.Activate(ctx, userID, duration); err != nil {
		return State{}, fmt.Errorf("activate subscription: %w", err)
	}
	return s.Get(ctx, userID)
}
func (s *subscriptionService) Cancel(ctx context.Context, userID string) (State, error) {
	if err := s.repo.Cancel(ctx, userID); err != nil {
		return State{}, fmt.Errorf("cancel subscription: %w", err)
	}
	return s.Get(ctx, userID)
}
func (s *subscriptionService) CanRead(ctx context.Context, userID, bookID string) (bool, error) {
	book, err := s.books.Get(ctx, bookID)
	if err != nil {
		return false, fmt.Errorf("get book: %w", err)
	}
	if book.AccessLevel == "free" {
		return true, nil
	}
	state, err := s.Get(ctx, userID)
	return state.Active, err
}
