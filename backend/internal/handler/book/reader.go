package book

import (
	"context"
	"errors"
	"io"
	"log"
	"net/http"
	"strconv"
	"time"

	"opd/internal/handler/middleware"
	bookservice "opd/internal/service/book"

	"github.com/gin-gonic/gin"
)

func (h *Handler) read(c *gin.Context) {
	id := c.Param("id")
	if !uuidPattern.MatchString(id) {
		c.JSON(http.StatusBadRequest, gin.H{errorKey: "invalid book id"})
		return
	}
	userID := c.GetString(middleware.UserIDKey)
	ctx := c.Request.Context()
	result, err := h.service.Open(ctx, id, userID)
	if errors.Is(err, bookservice.ErrSubscriptionRequired) {
		c.JSON(http.StatusForbidden, gin.H{errorKey: err.Error()})
		return
	}
	if err != nil {
		respondBookError(c, err)
		return
	}
	defer result.Body.Close()
	if result.Size <= 0 || (result.ContentType != pdfMIME && result.ContentType != epubMIME) {
		c.JSON(http.StatusInternalServerError, gin.H{errorKey: "invalid stored book"})
		return
	}

	c.Header("Content-Type", result.ContentType)
	c.Header("Content-Length", strconv.FormatInt(result.Size, 10))
	c.Header("Content-Disposition", "inline")
	c.Header("X-Content-Type-Options", "nosniff")
	c.Header("Cache-Control", "no-store")
	if written, err := io.Copy(c.Writer, result.Body); err != nil || written != result.Size {
		log.Printf("stream book %s: wrote %d of %d bytes: %v", id, written, result.Size, err)
		if !c.Writer.Written() {
			c.Header("Content-Length", "")
			c.Header("Content-Disposition", "")
			c.Header("Content-Type", "")
			c.JSON(http.StatusInternalServerError, gin.H{errorKey: "could not read book"})
		}
		return
	}

	// shortcut: a database outage after delivery can drop the event, add durable buffering for outage recovery.
	recordCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
	defer cancel()
	if err := h.service.RecordOpen(recordCtx, id, userID); err != nil {
		log.Printf("record reader open for book %s: %v", id, err)
	}
}
