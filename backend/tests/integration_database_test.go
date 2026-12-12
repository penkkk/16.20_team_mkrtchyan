//go:build integration

package tests

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
)

var migrationOnce sync.Once
var migrationError error

// Every integration test uses the same isolated database and can run alone.
func ensureIntegrationSchema(t *testing.T, ctx context.Context, pool *pgxpool.Pool) {
	t.Helper()
	migrationOnce.Do(func() {
		files, err := filepath.Glob("../migrations/*.up.sql")
		if err != nil {
			migrationError = err
			return
		}
		if len(files) == 0 {
			migrationError = fmt.Errorf("no migrations found")
			return
		}
		for _, path := range files {
			data, err := os.ReadFile(path)
			if err == nil {
				_, err = pool.Exec(ctx, string(data))
			}
			if err != nil {
				migrationError = fmt.Errorf("apply %s: %w", path, err)
				return
			}
		}
	})
	if migrationError != nil {
		t.Fatal(migrationError)
	}
}
