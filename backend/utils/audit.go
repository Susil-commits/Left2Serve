package utils

import (
	"context"
	"log"
	"sync"
	"sync/atomic"
	"time"

	"left2serve/backend/database"
)

type AuditOptions struct {
	ActorID    *int
	ActorRole  string
	Action     string
	TargetType string
	TargetID   *int
	Detail     string
	IP         string
}

var (
	auditQueue   chan AuditOptions
	auditWG      sync.WaitGroup
	auditMu      sync.RWMutex
	auditStarted bool
	auditDropped atomic.Int64
)

// InitAuditWorker starts a bounded worker pool for asynchronous audit_log writes.
func InitAuditWorker(workerCount, queueCap int) {
	auditMu.Lock()
	defer auditMu.Unlock()
	if auditStarted {
		return
	}
	if workerCount <= 0 {
		workerCount = 2
	}
	if queueCap <= 0 {
		queueCap = 500
	}
	auditQueue = make(chan AuditOptions, queueCap)
	auditStarted = true
	for i := 0; i < workerCount; i++ {
		auditWG.Add(1)
		go func() {
			defer auditWG.Done()
			for opt := range auditQueue {
				writeAuditRecord(opt)
			}
		}()
	}
}

// StopAuditWorker drains queued audit records and shuts down worker goroutines.
func StopAuditWorker() {
	auditMu.Lock()
	if !auditStarted {
		auditMu.Unlock()
		return
	}
	close(auditQueue)
	auditStarted = false
	auditMu.Unlock()
	auditWG.Wait()
}

// AuditDroppedCount reports audit events dropped because the bounded queue was full.
func AuditDroppedCount() int64 {
	return auditDropped.Load()
}

func writeAuditRecord(opt AuditOptions) {
	if database.DB == nil {
		return
	}
	bgCtx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	_, err := database.Exec(bgCtx, `
		INSERT INTO audit_log (actor_id, actor_role, action, target_type, target_id, detail, ip) 
		VALUES (?, ?, ?, ?, ?, ?, ?)`,
		opt.ActorID,
		opt.ActorRole,
		opt.Action,
		opt.TargetType,
		opt.TargetID,
		opt.Detail,
		opt.IP,
	)
	if err != nil {
		log.Printf("Audit log error: %v\n", err)
	}
}

func Audit(_ context.Context, opt AuditOptions) {
	auditMu.RLock()
	if !auditStarted || auditQueue == nil {
		auditMu.RUnlock()
		// Safe no-op during unit tests or before worker initialization when DB is nil
		if database.DB != nil {
			go writeAuditRecord(opt)
		}
		return
	}
	select {
	case auditQueue <- opt:
	default:
		auditDropped.Add(1)
	}
	auditMu.RUnlock()
}
