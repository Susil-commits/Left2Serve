package utils

import (
	"context"
	"testing"
)

func TestAuditBoundedWorkerLifecycle(t *testing.T) {
	InitAuditWorker(1, 2)
	defer StopAuditWorker()

	// Enqueue cleanly with nil database.DB (must not panic)
	Audit(context.Background(), AuditOptions{
		ActorRole: "admin",
		Action:    "test_action",
		Detail:    "bounded queue test",
	})
	Audit(context.Background(), AuditOptions{
		ActorRole: "admin",
		Action:    "test_action_2",
	})

	StopAuditWorker()

	// Enqueue after stop should safely no-op without panic
	Audit(context.Background(), AuditOptions{
		ActorRole: "admin",
		Action:    "after_stop",
	})
}
