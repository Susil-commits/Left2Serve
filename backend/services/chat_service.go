package services

import (
	"context"
	"database/sql"
	"fmt"
	"strconv"
	"strings"
	"time"

	"left2serve/backend/database"
	"left2serve/backend/models"
	"left2serve/backend/sockets"
	"left2serve/backend/utils"
)

type ChatService struct{}

var GlobalChatService = &ChatService{}

func (s *ChatService) GetMessages(ctx context.Context, reservationIDStr string, userID int, userRole string) ([]models.Message, error) {
	resID, err := strconv.Atoi(reservationIDStr)
	if err != nil {
		return nil, utils.BadRequest("Invalid reservation ID")
	}

	var resUserID, foodListingID int
	err = database.DB.QueryRowContext(ctx, "SELECT user_id, food_listing_id FROM reservations WHERE id = $1", resID).Scan(&resUserID, &foodListingID)
	if err != nil {
		if err == sql.ErrNoRows {
			return nil, utils.NotFound("Reservation not found")
		}
		return nil, err
	}

	var donorID int
	_ = database.DB.QueryRowContext(ctx, "SELECT user_id FROM food_listings WHERE id = $1", foodListingID).Scan(&donorID)

	isReserver := userID == resUserID
	isDonor := userID == donorID
	isAdmin := userRole == "admin"

	if !isReserver && !isDonor && !isAdmin {
		return nil, utils.Forbidden("Not authorized to view this chat")
	}

	rows, err := database.DB.QueryContext(ctx, `
		SELECT m.id, m.reservation_id, m.sender_id, m.content, m.created_at, u.name as sender_name 
		FROM messages m 
		JOIN users u ON m.sender_id = u.id 
		WHERE m.reservation_id = $1 
		ORDER BY m.created_at ASC`, resID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	messages := make([]models.Message, 0)
	for rows.Next() {
		var m models.Message
		var senderName sql.NullString
		if err := rows.Scan(&m.ID, &m.ReservationID, &m.SenderID, &m.Content, &m.CreatedAt, &senderName); err != nil {
			return nil, err
		}
		if senderName.Valid {
			m.SenderName = &senderName.String
		}
		messages = append(messages, m)
	}

	return messages, nil
}

func (s *ChatService) SendMessage(ctx context.Context, reservationIDStr string, userID int, userRole, rawContent string) (*models.Message, error) {
	if userID <= 0 {
		return nil, utils.Forbidden("Authenticated user account required to send messages")
	}

	resID, err := strconv.Atoi(reservationIDStr)
	if err != nil || resID <= 0 {
		return nil, utils.BadRequest("Invalid reservation ID")
	}

	content := strings.TrimSpace(rawContent)
	if content == "" {
		return nil, utils.BadRequest("Message content cannot be empty")
	}
	if len(content) > 2000 {
		content = content[:2000]
	}

	var resUserID, foodListingID int
	err = database.DB.QueryRowContext(ctx, "SELECT user_id, food_listing_id FROM reservations WHERE id = $1", resID).Scan(&resUserID, &foodListingID)
	if err != nil {
		if err == sql.ErrNoRows {
			return nil, utils.NotFound("Reservation not found")
		}
		return nil, err
	}

	var donorID int
	_ = database.DB.QueryRowContext(ctx, "SELECT user_id FROM food_listings WHERE id = $1", foodListingID).Scan(&donorID)

	if userID != resUserID && userID != donorID && userRole != "admin" {
		return nil, utils.Forbidden("Not authorized to message on this reservation")
	}

	var msg models.Message
	err = database.DB.QueryRowContext(ctx, `
		INSERT INTO messages (reservation_id, sender_id, content)
		VALUES ($1, $2, $3)
		RETURNING id, reservation_id, sender_id, content, created_at`,
		resID, userID, content,
	).Scan(&msg.ID, &msg.ReservationID, &msg.SenderID, &msg.Content, &msg.CreatedAt)
	if err != nil {
		return nil, err
	}

	var senderName string
	_ = database.DB.QueryRowContext(ctx, "SELECT name FROM users WHERE id = $1", userID).Scan(&senderName)
	if senderName != "" {
		msg.SenderName = &senderName
	}

	if sockets.GlobalSocketServer != nil {
		sockets.GlobalSocketServer.EmitToRoom(fmt.Sprintf("reservation_%d", resID), "new_message", map[string]any{
			"id":             msg.ID,
			"reservation_id": msg.ReservationID,
			"sender_id":      msg.SenderID,
			"sender_name":    senderName,
			"content":        msg.Content,
			"created_at":     msg.CreatedAt.UTC().Format(time.RFC3339),
		})
	}

	return &msg, nil
}
