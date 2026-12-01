package subscription

import "time"

type State struct {
	Active    bool
	StartsAt  *time.Time
	ExpiresAt *time.Time
}
