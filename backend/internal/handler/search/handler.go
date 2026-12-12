package search

import (
	"context"
	"errors"
	"log"
	"net/http"
	"strconv"
	"strings"

	"opd/internal/handler/apierror"
	"opd/internal/handler/middleware"
	searchservice "opd/internal/service/search"

	"github.com/gin-gonic/gin"
)

type Service interface {
	Search(context.Context, searchservice.Input) (searchservice.Result, error)
}
type Handler struct{ service Service }

func New(service Service) *Handler { return &Handler{service: service} }

func (h *Handler) RegisterRoutes(router *gin.RouterGroup, optionalAuth gin.HandlerFunc) {
	router.GET("/search", optionalAuth, h.search)
}

// search godoc
// @Summary Hybrid full-text and semantic search of book contents
// @Description Anonymous requests search free books. A valid Bearer JWT enables subscription/admin access. Invalid JWTs return 401. Model failure falls back to full-text search.
// @Tags Search
// @Produce json
// @Param q query string true "Query (1–512 characters)"
// @Param book_id query string false "Restrict to a book UUID"
// @Param topic query string false "Exact topic, case-insensitive"
// @Param limit query int false "Books per page (1–50)" default(20)
// @Param offset query int false "Offset in the bounded candidate pool (0–100)" default(0)
// @Success 200 {object} searchservice.Result
// @Failure 400 {object} apierror.Response
// @Failure 401 {object} apierror.Response
// @Failure 503 {object} apierror.Response
// @Router /search [get]
func (h *Handler) search(c *gin.Context) {
	limit, err := integer(c.Query("limit"), searchservice.DefaultLimit)
	if err != nil {
		invalid(c)
		return
	}
	offset, err := integer(c.Query("offset"), 0)
	if err != nil {
		invalid(c)
		return
	}
	input := searchservice.Input{Query: strings.TrimSpace(c.Query("q")), UserID: c.GetString(middleware.UserIDKey), BookID: c.Query("book_id"), Topic: strings.TrimSpace(c.Query("topic")), Limit: limit, Offset: offset}
	if input.Validate() != nil {
		invalid(c)
		return
	}
	result, err := h.service.Search(c.Request.Context(), input)
	if errors.Is(err, searchservice.ErrInvalidInput) {
		invalid(c)
		return
	}
	if err != nil {
		if c.Request.Context().Err() != nil {
			return
		}
		log.Printf("content search failed: %T", err)
		apierror.Respond(c, http.StatusServiceUnavailable, "search_unavailable", "Search is temporarily unavailable")
		return
	}
	c.JSON(http.StatusOK, result)
}

func integer(value string, fallback int) (int, error) {
	if value == "" {
		return fallback, nil
	}
	return strconv.Atoi(value)
}

func invalid(c *gin.Context) {
	apierror.Respond(c, http.StatusBadRequest, "invalid_search", "q must contain 1–512 characters; limit 1–50, offset 0–100; book_id must be a UUID and topic at most 128 characters")
}
