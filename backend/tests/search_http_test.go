package tests

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"opd/internal/handler/middleware"
	searchhandler "opd/internal/handler/search"
	searchservice "opd/internal/service/search"
	"opd/internal/service/token"

	"github.com/gin-gonic/gin"
)

type searchHTTPStub struct {
	input searchservice.Input
	err   error
	calls int
}

func (s *searchHTTPStub) Search(_ context.Context, input searchservice.Input) (searchservice.Result, error) {
	s.input, s.calls = input, s.calls+1
	return searchservice.Result{Results: []searchservice.Hit{}, Mode: "fulltext", Degraded: true, FallbackReason: "embedding_disabled"}, s.err
}

func TestSearchHTTPValidationAndErrors(t *testing.T) {
	gin.SetMode(gin.TestMode)
	for _, tc := range []struct {
		query  string
		err    error
		status int
		calls  int
	}{
		{"q=" + url.QueryEscape(" текст "), nil, 200, 1},
		{"", nil, 400, 0}, {"q=%20", nil, 400, 0}, {"q=x&limit=0", nil, 400, 0},
		{"q=x&limit=bad", nil, 400, 0}, {"q=x&offset=-1", nil, 400, 0}, {"q=x&offset=101", nil, 400, 0},
		{"q=x&book_id=no", nil, 400, 0}, {"q=" + url.QueryEscape(strings.Repeat("я", 513)), nil, 400, 0},
		{"q=x", errors.New("database password=secret"), 503, 1},
	} {
		svc := &searchHTTPStub{err: tc.err}
		router := gin.New()
		searchhandler.New(svc).RegisterRoutes(router.Group("/api/v1"), func(c *gin.Context) { c.Next() })
		w := httptest.NewRecorder()
		router.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/v1/search?"+tc.query, nil))
		if w.Code != tc.status || svc.calls != tc.calls || strings.Contains(w.Body.String(), "password") {
			t.Fatalf("query=%s status=%d body=%s", tc.query, w.Code, w.Body.String())
		}
		if tc.status == 200 && (svc.input.Query != "текст" || svc.input.Limit != 20 || svc.input.Offset != 0) {
			t.Fatalf("input=%+v", svc.input)
		}
	}
}

func TestSearchOptionalAuthenticationRejectsInvalidCredentials(t *testing.T) {
	gin.SetMode(gin.TestMode)
	for _, header := range []string{"", "Basic invalid", "Bearer invalid", "Bearer "} {
		svc := &searchHTTPStub{}
		router := gin.New()
		tokens := token.NewJWTManager("secret", "issuer", "audience", time.Minute)
		searchhandler.New(svc).RegisterRoutes(router.Group("/api/v1"), middleware.OptionalAuth(tokens, nil))
		request := httptest.NewRequest(http.MethodGet, "/api/v1/search?q=test", nil)
		if header != "" {
			request.Header.Set("Authorization", header)
		}
		w := httptest.NewRecorder()
		router.ServeHTTP(w, request)
		want := http.StatusUnauthorized
		if header == "" {
			want = http.StatusOK
		}
		if w.Code != want {
			t.Fatalf("header=%q status=%d", header, w.Code)
		}
	}
}
