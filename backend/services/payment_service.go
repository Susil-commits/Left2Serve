package services

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"time"

	"left2serve/backend/config"
	"left2serve/backend/database"
	"left2serve/backend/models"
	"left2serve/backend/utils"
)

type PaymentService struct {
	cfg *config.Config
}

var GlobalPaymentService *PaymentService

func InitPaymentService(cfg *config.Config) {
	GlobalPaymentService = &PaymentService{cfg: cfg}
}

func (s *PaymentService) IsConfigured() bool {
	return s.cfg.RazorpayKeyID != "" && s.cfg.RazorpayKeySecret != ""
}

func (s *PaymentService) VerifySignature(orderID, paymentID, signature string) bool {
	h := hmac.New(sha256.New, []byte(s.cfg.RazorpayKeySecret))
	h.Write([]byte(orderID + "|" + paymentID))
	expected := hex.EncodeToString(h.Sum(nil))
	return hmac.Equal([]byte(expected), []byte(signature))
}

func (s *PaymentService) VerifyWebhookSignature(rawBody []byte, signature string) bool {
	secret := s.cfg.RazorpayWebhookSecret
	if secret == "" {
		secret = s.cfg.RazorpayKeySecret
	}
	if secret == "" || signature == "" {
		return false
	}
	h := hmac.New(sha256.New, []byte(secret))
	h.Write(rawBody)
	expected := hex.EncodeToString(h.Sum(nil))
	return hmac.Equal([]byte(expected), []byte(signature))
}

func (s *PaymentService) CreateOrder(ctx context.Context, userID int, req *models.CreateOrderRequest) (*models.OrderResponse, error) {
	if !s.IsConfigured() {
		return nil, utils.ServiceUnavailable("Razorpay is not configured on the server")
	}

	if req.PickupTime != nil && req.PickupTime.Before(time.Now()) {
		return nil, utils.BadRequest("Pickup time must be in the future")
	}

	var listing models.FoodListing
	err := database.DB.QueryRowContext(ctx, "SELECT id, user_id, title, unit, price, expiry_date, status FROM food_listings WHERE id = $1", req.FoodListingID).Scan(
		&listing.ID, &listing.UserID, &listing.Title, &listing.Unit, &listing.Price, &listing.ExpiryDate, &listing.Status,
	)
	if err != nil {
		if err == sql.ErrNoRows {
			return nil, utils.NotFound("Listing not found")
		}
		return nil, err
	}

	if listing.Status != "available" {
		return nil, utils.BadRequest("Listing is no longer available")
	}
	if listing.ExpiryDate.Before(time.Now()) {
		return nil, utils.BadRequest("This listing has expired")
	}

	avail, err := database.GetAvailability(ctx, req.FoodListingID)
	if err != nil {
		return nil, err
	}
	if req.Quantity > avail.Remaining {
		return nil, utils.BadRequest(fmt.Sprintf("Only %d %s available", avail.Remaining, listing.Unit))
	}

	if listing.Price <= 0 {
		return nil, utils.BadRequest("This listing is free and does not need online payment")
	}

	var existingID int
	err = database.DB.QueryRowContext(ctx, "SELECT id FROM reservations WHERE food_listing_id = $1 AND user_id = $2 AND status IN ('pending','approved')", req.FoodListingID, userID).Scan(&existingID)
	if err == nil {
		return nil, utils.Conflict("You already have an active reservation for this listing")
	}

	amountPaise := int(math.Round(listing.Price * float64(req.Quantity) * 100))
	amountRupees := float64(amountPaise) / 100.0

	// Call Razorpay API
	razorpayReq := map[string]any{
		"amount":          amountPaise,
		"currency":        "INR",
		"receipt":         fmt.Sprintf("l2s_%d_%d", userID, time.Now().Unix()),
		"payment_capture": 1,
	}
	reqData, _ := json.Marshal(razorpayReq)

	client := &http.Client{Timeout: 10 * time.Second}
	httpReq, err := http.NewRequestWithContext(ctx, "POST", "https://api.razorpay.com/v1/orders", bytes.NewBuffer(reqData))
	if err != nil {
		return nil, utils.InternalError("Failed to prepare payment request")
	}

	authStr := base64.StdEncoding.EncodeToString([]byte(fmt.Sprintf("%s:%s", s.cfg.RazorpayKeyID, s.cfg.RazorpayKeySecret)))
	httpReq.Header.Set("Authorization", "Basic "+authStr)
	httpReq.Header.Set("Content-Type", "application/json")

	resp, err := client.Do(httpReq)
	if err != nil {
		return nil, utils.NewAppError(http.StatusBadGateway, "Failed to connect to Razorpay")
	}
	defer resp.Body.Close()

	var orderData struct {
		ID    string `json:"id"`
		Error *struct {
			Description string `json:"description"`
		} `json:"error"`
	}
	_ = json.NewDecoder(resp.Body).Decode(&orderData)

	if resp.StatusCode >= 400 || orderData.ID == "" {
		msg := "Failed to create Razorpay order"
		if orderData.Error != nil && orderData.Error.Description != "" {
			msg = orderData.Error.Description
		}
		return nil, utils.NewAppError(http.StatusBadGateway, msg)
	}

	var resID int
	var res models.Reservation

	err = database.WithTransaction(ctx, func(tx *sql.Tx) error {
		var lockedStatus string
		var lockedExpiry time.Time
		var lockedUnit string
		err := tx.QueryRowContext(ctx, "SELECT status, expiry_date, unit FROM food_listings WHERE id = $1 FOR UPDATE", req.FoodListingID).Scan(
			&lockedStatus, &lockedExpiry, &lockedUnit,
		)
		if err != nil {
			if err == sql.ErrNoRows {
				return utils.NotFound("Listing not found")
			}
			return err
		}
		if lockedStatus != "available" {
			return utils.BadRequest("Listing is no longer available")
		}
		if lockedExpiry.Before(time.Now()) {
			return utils.BadRequest("This listing has expired")
		}

		avail, err := database.GetAvailabilityTx(ctx, tx, req.FoodListingID)
		if err != nil {
			return err
		}
		if req.Quantity > avail.Remaining {
			return utils.BadRequest(fmt.Sprintf("Only %d %s available", avail.Remaining, lockedUnit))
		}

		var dupID int
		if err := tx.QueryRowContext(ctx, "SELECT id FROM reservations WHERE food_listing_id = $1 AND user_id = $2 AND status IN ('pending','approved')", req.FoodListingID, userID).Scan(&dupID); err == nil {
			return utils.Conflict("You already have an active reservation for this listing")
		}

		err = tx.QueryRowContext(ctx, `
			INSERT INTO reservations (food_listing_id, user_id, quantity, pickup_time, notes, payment_method, payment_status, amount, razorpay_order_id) 
			VALUES ($1, $2, $3, $4, $5, 'razorpay', 'pending', $6, $7) 
			RETURNING id`,
			req.FoodListingID, userID, req.Quantity, req.PickupTime, req.Notes, amountRupees, orderData.ID,
		).Scan(&resID)
		if err != nil {
			return err
		}

		if err := database.RecomputeListingStatusTx(ctx, tx, req.FoodListingID); err != nil {
			return err
		}

		return tx.QueryRowContext(ctx, "SELECT id, food_listing_id, user_id, quantity, status, payment_method, payment_status, amount, razorpay_order_id, created_at FROM reservations WHERE id = $1", resID).Scan(
			&res.ID, &res.FoodListingID, &res.UserID, &res.Quantity, &res.Status, &res.PaymentMethod, &res.PaymentStatus, &res.Amount, &res.RazorpayOrderID, &res.CreatedAt,
		)
	})
	if err != nil {
		return nil, err
	}

	utils.InvalidateCachePrefix("__gin__/api/listings")
	utils.CacheDel("admin:stats:v1")

	var reserverName, reserverEmail, reserverPhone string
	_ = database.DB.QueryRowContext(ctx, "SELECT name, email, COALESCE(phone, '') FROM users WHERE id = $1", userID).Scan(&reserverName, &reserverEmail, &reserverPhone)

	_ = GlobalNotificationService.CreateNotification(
		ctx,
		listing.UserID,
		"reservation_new",
		"New reservation request",
		fmt.Sprintf("%s requested %d %s of \"%s\"", reserverName, req.Quantity, listing.Unit, listing.Title),
		map[string]any{"reservationId": resID, "listingId": req.FoodListingID, "reserverName": reserverName},
	)

	response := &models.OrderResponse{
		ReservationID:   resID,
		RazorpayOrderID: orderData.ID,
		Amount:          amountPaise,
		Currency:        "INR",
		KeyID:           s.cfg.RazorpayKeyID,
		Name:            "Left2Serve",
		Description:     fmt.Sprintf("Payment for %s", listing.Title),
		Reservation:     &res,
	}
	response.Prefill.Name = reserverName
	response.Prefill.Email = reserverEmail
	response.Prefill.Contact = reserverPhone

	return response, nil
}

func (s *PaymentService) VerifyPayment(ctx context.Context, userID int, req *models.VerifyPaymentRequest) (map[string]any, error) {
	if !s.IsConfigured() {
		return nil, utils.ServiceUnavailable("Razorpay is not configured on the server")
	}

	if !s.VerifySignature(req.RazorpayOrderID, req.RazorpayPaymentID, req.RazorpaySignature) {
		_, _ = database.DB.ExecContext(ctx, "UPDATE reservations SET payment_status = 'failed' WHERE id = $1 AND user_id = $2 AND payment_status = 'pending'", req.ReservationID, userID)
		return nil, utils.BadRequest("Payment signature verification failed")
	}

	var res models.Reservation
	var donorID int
	var listingTitle string
	alreadyPaid := false

	err := database.WithTransaction(ctx, func(tx *sql.Tx) error {
		err := tx.QueryRowContext(ctx, `
			SELECT id, food_listing_id, user_id, quantity, status, payment_method, payment_status, razorpay_order_id 
			FROM reservations WHERE id = $1 FOR UPDATE`, req.ReservationID,
		).Scan(&res.ID, &res.FoodListingID, &res.UserID, &res.Quantity, &res.Status, &res.PaymentMethod, &res.PaymentStatus, &res.RazorpayOrderID)
		if err != nil {
			if err == sql.ErrNoRows {
				return utils.NotFound("Reservation not found")
			}
			return err
		}

		if res.UserID != userID {
			return utils.Forbidden("Not authorized")
		}
		if res.PaymentMethod != "razorpay" {
			return utils.BadRequest("This reservation is not a Razorpay payment")
		}
		if res.RazorpayOrderID == nil || *res.RazorpayOrderID != req.RazorpayOrderID {
			return utils.BadRequest("Order ID mismatch")
		}
		if res.PaymentStatus == "paid" {
			alreadyPaid = true
			return nil
		}

		if _, err := tx.ExecContext(ctx, `
			UPDATE reservations 
			SET payment_status = 'paid', status = CASE WHEN status = 'cancelled' THEN 'pending' ELSE status END,
			    razorpay_payment_id = $1, razorpay_signature = $2 
			WHERE id = $3`,
			req.RazorpayPaymentID, req.RazorpaySignature, req.ReservationID,
		); err != nil {
			return err
		}

		_ = tx.QueryRowContext(ctx, "SELECT user_id, title FROM food_listings WHERE id = $1", res.FoodListingID).Scan(&donorID, &listingTitle)
		return database.RecomputeListingStatusTx(ctx, tx, res.FoodListingID)
	})
	if err != nil {
		return nil, err
	}

	if alreadyPaid {
		return map[string]any{"success": true, "message": "Payment already verified", "reservation": res}, nil
	}

	utils.InvalidateCachePrefix("__gin__/api/listings")
	utils.CacheDel("admin:stats:v1")

	if donorID > 0 {
		_ = GlobalNotificationService.CreateNotification(
			ctx,
			donorID,
			"payment_received",
			"Payment confirmed",
			fmt.Sprintf("Payment received for reservation #%d (%s).", res.ID, listingTitle),
			map[string]any{"reservationId": res.ID, "listingId": res.FoodListingID},
		)
	}

	res.PaymentStatus = "paid"
	res.RazorpayPaymentID = &req.RazorpayPaymentID
	res.RazorpaySignature = &req.RazorpaySignature

	return map[string]any{
		"success":     true,
		"reservation": res,
	}, nil
}

func (s *PaymentService) HandleWebhook(ctx context.Context, rawBody []byte, signature string) (map[string]any, error) {
	if !s.VerifyWebhookSignature(rawBody, signature) {
		return nil, utils.Unauthorized("Invalid Razorpay webhook signature")
	}

	var evt struct {
		Event   string `json:"event"`
		Payload struct {
			Payment *struct {
				Entity struct {
					ID      string `json:"id"`
					OrderID string `json:"order_id"`
				} `json:"entity"`
			} `json:"payment"`
			Order *struct {
				Entity struct {
					ID string `json:"id"`
				} `json:"entity"`
			} `json:"order"`
		} `json:"payload"`
	}

	if err := json.Unmarshal(rawBody, &evt); err != nil {
		return nil, utils.BadRequest("Invalid webhook JSON payload")
	}

	orderID := ""
	paymentID := ""
	if evt.Payload.Payment != nil {
		orderID = evt.Payload.Payment.Entity.OrderID
		paymentID = evt.Payload.Payment.Entity.ID
	}
	if orderID == "" && evt.Payload.Order != nil {
		orderID = evt.Payload.Order.Entity.ID
	}

	if evt.Event != "payment.captured" && evt.Event != "order.paid" {
		return map[string]any{"received": true, "ignored": true}, nil
	}
	if orderID == "" {
		return map[string]any{"received": true, "ignored": true}, nil
	}

	var updatedResID, listingID int
	err := database.WithTransaction(ctx, func(tx *sql.Tx) error {
		var pStatus string
		err := tx.QueryRowContext(ctx, `
			SELECT id, food_listing_id, payment_status
			FROM reservations WHERE razorpay_order_id = $1 FOR UPDATE`, orderID,
		).Scan(&updatedResID, &listingID, &pStatus)
		if err != nil {
			if err == sql.ErrNoRows {
				return nil
			}
			return err
		}
		if pStatus == "paid" {
			return nil
		}

		_, err = tx.ExecContext(ctx, `
			UPDATE reservations
			SET payment_status = 'paid',
			    status = CASE WHEN status = 'cancelled' THEN 'pending' ELSE status END,
			    razorpay_payment_id = COALESCE(NULLIF($1, ''), razorpay_payment_id)
			WHERE id = $2`, paymentID, updatedResID,
		)
		if err != nil {
			return err
		}
		return database.RecomputeListingStatusTx(ctx, tx, listingID)
	})
	if err != nil {
		return nil, err
	}

	if updatedResID > 0 {
		utils.InvalidateCachePrefix("__gin__/api/listings")
		utils.CacheDel("admin:stats:v1")
	}

	return map[string]any{"received": true, "reservationId": updatedResID}, nil
}
