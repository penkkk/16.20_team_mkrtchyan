package integration

import (
	"context"
	"crypto/subtle"
	"log"
	"net/http"
	"net/url"
	"strconv"
	"strings"

	"opd/internal/handler/apierror"
	"opd/internal/repository/integration"

	"github.com/gin-gonic/gin"
)

type catalog interface {
	Books(context.Context) ([]integration.Book, error)
	ReaderOpens(context.Context, int64, int) ([]integration.ReaderOpen, error)
	Users(context.Context) ([]integration.User, error)
}

func RegisterRoutes(router *gin.RouterGroup, repo catalog, token string) {
	routes := router.Group("/integration/1c", requireServiceToken(token))
	routes.GET("/books", func(c *gin.Context) {
		books, err := repo.Books(c.Request.Context())
		respond(c, gin.H{"books": books}, err)
	})
	routes.GET("/users", func(c *gin.Context) {
		users, err := repo.Users(c.Request.Context())
		respond(c, gin.H{"users": users}, err)
	})
	routes.GET("/reader-opens", func(c *gin.Context) {
		query, queryErr := url.ParseQuery(c.Request.URL.RawQuery)
		afterID, afterErr := strconv.ParseInt(queryValue(query, "after_id", "0"), 10, 64)
		limit, limitErr := strconv.Atoi(queryValue(query, "limit", "500"))
		if queryErr != nil || afterErr != nil || afterID < 0 || limitErr != nil || limit < 1 || limit > 1000 {
			apierror.Respond(c, http.StatusBadRequest, "invalid_request", "after_id must be a non-negative integer and limit must be between 1 and 1000")
			return
		}

		opens, err := repo.ReaderOpens(c.Request.Context(), afterID, limit+1)
		if err != nil {
			respond(c, nil, err)
			return
		}
		hasMore := len(opens) > limit
		if hasMore {
			opens = opens[:limit]
		}
		if len(opens) > 0 {
			afterID = opens[len(opens)-1].ID
		}
		respond(c, gin.H{"reader_opens": opens, "next_after_id": afterID, "has_more": hasMore}, nil)
	})
}

func queryValue(query url.Values, key, fallback string) string {
	if query.Has(key) {
		return query.Get(key)
	}
	return fallback
}

func requireServiceToken(token string) gin.HandlerFunc {
	expected := []byte(token)
	return func(c *gin.Context) {
		provided, ok := strings.CutPrefix(c.GetHeader("Authorization"), "Bearer ")
		if len(expected) == 0 || !ok || subtle.ConstantTimeCompare([]byte(provided), expected) != 1 {
			apierror.Abort(c, http.StatusUnauthorized, "unauthorized", "unauthorized")
			return
		}
		c.Next()
	}
}

func respond(c *gin.Context, body gin.H, err error) {
	if err != nil {
		log.Printf("export data to 1C: %v", err)
		apierror.Respond(c, http.StatusInternalServerError, "internal_server_error", "internal server error")
		return
	}
	c.JSON(http.StatusOK, body)
}
