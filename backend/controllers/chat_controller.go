package controllers

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"left2serve/backend/services"
	"left2serve/backend/utils"
)

type ChatController struct{}

var GlobalChatController = &ChatController{}

func (ctl *ChatController) GetMessages(c *gin.Context) {
	reservationID := c.Param("reservationId")
	userID := c.GetInt("userID")
	userRole := c.GetString("userRole")

	messages, err := services.GlobalChatService.GetMessages(c.Request.Context(), reservationID, userID, userRole)
	if err != nil {
		utils.RespondWithError(c, err)
		return
	}

	c.JSON(http.StatusOK, messages)
}

func (ctl *ChatController) SendMessage(c *gin.Context) {
	reservationID := c.Param("reservationId")
	userID := c.GetInt("userID")
	userRole := c.GetString("userRole")

	var req struct {
		Content string `json:"content" binding:"required"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Message content is required"})
		return
	}

	msg, err := services.GlobalChatService.SendMessage(c.Request.Context(), reservationID, userID, userRole, req.Content)
	if err != nil {
		utils.RespondWithError(c, err)
		return
	}

	c.JSON(http.StatusCreated, msg)
}
