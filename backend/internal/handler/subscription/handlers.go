package subscription

import (
	"context"
	"errors"
	"log"
	"net/http"
	"regexp"

	"opd/internal/handler/middleware"
	bookrepo "opd/internal/repository/book"
	subscriptionservice "opd/internal/service/subscription"

	"github.com/gin-gonic/gin"
)

const errorKey = "error"

func (h *Handler) respond(c *gin.Context, action func(context.Context, string) (subscriptionservice.State, error)) {
	state, err := action(c.Request.Context(), c.GetString(middleware.UserIDKey))
	if err != nil {
		log.Printf("subscription operation: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{errorKey: "subscription operation failed"})
		return
	}
	c.JSON(http.StatusOK, Response{Active: state.Active, StartsAt: state.StartsAt, ExpiresAt: state.ExpiresAt})
}
func (h *Handler) get(c *gin.Context)      { h.respond(c, h.service.Get) }
func (h *Handler) activate(c *gin.Context) { h.respond(c, h.service.Activate) }
func (h *Handler) cancel(c *gin.Context)   { h.respond(c, h.service.Cancel) }

var uuidPattern = regexp.MustCompile(`(?i)^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)

func (h *Handler) RequireBookAccess() gin.HandlerFunc {
	return func(c *gin.Context) {
		if !uuidPattern.MatchString(c.Param("id")) {
			c.AbortWithStatusJSON(http.StatusBadRequest, gin.H{errorKey: "invalid book id"})
			return
		}
		allowed, err := h.service.CanRead(c.Request.Context(), c.GetString(middleware.UserIDKey), c.Param("id"))
		if errors.Is(err, bookrepo.ErrNotFound) {
			c.AbortWithStatusJSON(http.StatusNotFound, gin.H{errorKey: "book not found"})
			return
		}
		if err != nil {
			log.Printf("book access: %v", err)
			c.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{errorKey: "book access check failed"})
			return
		}
		if !allowed {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{errorKey: "subscription required"})
			return
		}
		c.Next()
	}
}
