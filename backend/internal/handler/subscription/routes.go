package subscription

import "github.com/gin-gonic/gin"

func (h *Handler) RegisterRoutes(router *gin.RouterGroup, authRequired gin.HandlerFunc) {
	router.GET("/subscription", authRequired, h.get)
	router.POST("/subscription", authRequired, h.activate)
	router.DELETE("/subscription", authRequired, h.cancel)
}
