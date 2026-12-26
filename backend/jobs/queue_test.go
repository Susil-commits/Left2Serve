package jobs

import (
	"context"
	"sync"
	"testing"
)

func TestTaskQueueLifecycleAndEnqueue(t *testing.T) {
	q := InitTaskQueue(2, 50)
	if q == nil {
		t.Fatal("Expected task queue to initialize")
	}

	task := WatchlistMatchTask{
		ListingID:   10,
		UserID:      1,
		Title:       "Surplus Pizza",
		Description: "Fresh slices",
		Category:    "restaurant",
		Latitude:    12.9716,
		Longitude:   77.5946,
	}

	enqueued := q.EnqueueWatchlistMatch(task)
	if !enqueued {
		t.Errorf("Expected task to be enqueued successfully")
	}

	// Graceful shutdown
	q.Stop()

	// Enqueuing after stop should return false
	afterStop := q.EnqueueWatchlistMatch(task)
	if afterStop {
		t.Errorf("Expected enqueue after stop to return false")
	}
}

func TestRegisterNotificationDispatcher(t *testing.T) {
	var mu sync.Mutex
	dispatched := false

	RegisterNotificationDispatcher(func(ctx context.Context, userID int, notifType, title, message string, data map[string]any) error {
		mu.Lock()
		defer mu.Unlock()
		dispatched = true
		return nil
	})

	err := dispatchNotification(context.Background(), 99, "test", "Title", "Msg", nil)
	if err != nil {
		t.Fatalf("Unexpected error: %v", err)
	}

	mu.Lock()
	if !dispatched {
		t.Errorf("Expected notification dispatcher to be invoked")
	}
	mu.Unlock()
}

func TestTaskQueueCircuitBreakerAndHealthSnapshot(t *testing.T) {
	q := InitTaskQueue(1, 10)
	defer q.Stop()

	for i := 0; i < 5; i++ {
		q.recordOutcome(true)
	}
	snap := q.HealthSnapshot()
	if snap["state"] != "OPEN" {
		t.Fatalf("Expected circuit state OPEN after 5 consecutive failures, got %v", snap["state"])
	}
	if snap["consecutiveFailures"] != 5 {
		t.Fatalf("Expected 5 consecutive failures, got %v", snap["consecutiveFailures"])
	}

	q.recordOutcome(false)
	snap = q.HealthSnapshot()
	if snap["state"] != "CLOSED" {
		t.Fatalf("Expected circuit state CLOSED after success, got %v", snap["state"])
	}
	if snap["consecutiveFailures"] != 0 {
		t.Fatalf("Expected 0 consecutive failures after recovery, got %v", snap["consecutiveFailures"])
	}
}
