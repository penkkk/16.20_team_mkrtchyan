package subscription

import "time"

type State struct {
	StartsAt  *time.Time
	ExpiresAt *time.Time
	Active    bool
}
