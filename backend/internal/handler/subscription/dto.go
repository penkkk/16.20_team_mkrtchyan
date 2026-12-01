package subscription

import "time"

type Response struct {
	Active    bool       `json:"active"`
	StartsAt  *time.Time `json:"starts_at"`
	ExpiresAt *time.Time `json:"expires_at"`
}
