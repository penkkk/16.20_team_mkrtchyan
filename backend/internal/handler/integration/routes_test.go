package integration

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"opd/internal/repository/integration"

	"github.com/gin-gonic/gin"
)

type testCatalog struct {
	catalog
	err   error
	opens []integration.ReaderOpen
	after int64
	limit int
}

func (r *testCatalog) ReaderOpens(_ context.Context, after int64, limit int) ([]integration.ReaderOpen, error) {
	r.after, r.limit = after, limit
	return r.opens, r.err
}

func TestReaderOpensRoute(t *testing.T) {
	gin.SetMode(gin.TestMode)
	const testToken = "test-token"
	const testHeader = "Bearer " + testToken
	for _, tt := range []struct {
		name, query, token, header string
		err                        error
		opens                      []integration.ReaderOpen
		after, next                int64
		status, limit, count       int
		more                       bool
	}{
		{name: "missing token", token: testToken, status: 401},
		{name: "incorrect token", token: testToken, header: "Bearer other", status: 401},
		{name: "disabled", header: testHeader, status: 401},
		{name: "invalid cursor", query: "?after_id=9223372036854775808", token: testToken, header: testHeader, status: 400},
		{name: "invalid limit", query: "?limit=1001", token: testToken, header: testHeader, status: 400},
		{name: "invalid encoding", query: "?limit=%z", token: testToken, header: testHeader, status: 400},
		{name: "empty page", query: "?after_id=15", token: testToken, header: testHeader, status: 200, after: 15, limit: 501,
			opens: []integration.ReaderOpen{}, next: 15},
		{name: "next page", query: "?after_id=15&limit=1", token: testToken, header: testHeader, status: 200, after: 15, limit: 2,
			opens: []integration.ReaderOpen{{ID: 16}, {ID: 20}}, next: 16, count: 1, more: true},
		{name: "database error", token: testToken, header: testHeader, err: errors.New("db error"), status: 500, limit: 501},
	} {
		t.Run(tt.name, func(t *testing.T) {
			repo := &testCatalog{opens: tt.opens, err: tt.err}
			router := gin.New()
			RegisterRoutes(router.Group("/api/v1"), repo, tt.token)
			request := httptest.NewRequest(http.MethodGet, "/api/v1/integration/1c/reader-opens"+tt.query, nil)
			request.Header.Set("Authorization", tt.header)
			response := httptest.NewRecorder()
			router.ServeHTTP(response, request)
			if response.Code != tt.status || repo.after != tt.after || repo.limit != tt.limit {
				t.Fatalf("status %d, body %s, query after=%d limit=%d", response.Code, response.Body, repo.after, repo.limit)
			}
			if tt.status == http.StatusOK {
				var page struct {
					Opens []integration.ReaderOpen `json:"reader_opens"`
					Next  int64                    `json:"next_after_id"`
					More  bool                     `json:"has_more"`
				}
				if err := json.Unmarshal(response.Body.Bytes(), &page); err != nil {
					t.Fatal(err)
				}
				if page.Opens == nil || len(page.Opens) != tt.count || page.Next != tt.next || page.More != tt.more {
					t.Fatalf("unexpected page: %s", response.Body)
				}
			}
		})
	}
}
