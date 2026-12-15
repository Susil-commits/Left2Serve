package database

import (
	"context"
	"database/sql"
	"fmt"
	"log"
	"time"
)

func SweepExpiredListings(ctx context.Context) (int, error) {
	rows, err := DB.QueryContext(ctx, `
		UPDATE food_listings 
		SET status = 'expired' 
		WHERE status = 'available' AND expiry_date < NOW() 
		RETURNING id
	`)
	if err != nil {
		log.Printf("SweepExpiredListings error: %v\n", err)
		return 0, err
	}
	defer rows.Close()

	count := 0
	for rows.Next() {
		count++
	}
	return count, nil
}

// SweepStalePendingPayments cancels abandoned Razorpay pending reservations older than maxAge
// so uncompleted checkouts do not lock surplus inventory indefinitely.
func SweepStalePendingPayments(ctx context.Context, maxAge time.Duration) (int, error) {
	cutoff := time.Now().UTC().Add(-maxAge)
	reaped := 0

	err := WithTransaction(ctx, func(tx *sql.Tx) error {
		rows, err := tx.QueryContext(ctx, `
			UPDATE reservations
			SET status = 'cancelled', payment_status = 'failed'
			WHERE payment_method = 'razorpay'
			  AND payment_status = 'pending'
			  AND status = 'pending'
			  AND created_at < $1
			RETURNING food_listing_id`, cutoff,
		)
		if err != nil {
			return fmt.Errorf("failed sweeping stale pending payments: %w", err)
		}
		defer rows.Close()

		listingIDs := make(map[int]struct{})
		for rows.Next() {
			var lid int
			if scanErr := rows.Scan(&lid); scanErr == nil {
				listingIDs[lid] = struct{}{}
				reaped++
			}
		}

		for lid := range listingIDs {
			if recErr := RecomputeListingStatusTx(ctx, tx, lid); recErr != nil {
				return recErr
			}
		}
		return nil
	})

	if err != nil {
		log.Printf("SweepStalePendingPayments error: %v\n", err)
		return 0, err
	}
	return reaped, nil
}
