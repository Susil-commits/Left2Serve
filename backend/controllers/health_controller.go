package controllers

import (
	"context"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"left2serve/backend/database"
	"left2serve/backend/jobs"
	"left2serve/backend/middleware"
	"left2serve/backend/sockets"
	"left2serve/backend/utils"
)

type HealthController struct{}

var GlobalHealthController = &HealthController{}

func (ctl *HealthController) Root(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{
		"name":      "Left2Serve API",
		"status":    "ok",
		"timestamp": time.Now().UTC().Format(time.RFC3339),
	})
}

func (ctl *HealthController) Health(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{"status": "ok"})
}

func (ctl *HealthController) Live(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{
		"status":    "alive",
		"timestamp": time.Now().UTC().Format(time.RFC3339),
	})
}

func (ctl *HealthController) Ready(c *gin.Context) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), 2*time.Second)
	defer cancel()

	dbStatus := "ok"
	if database.DB == nil {
		dbStatus = "uninitialized"
	} else if err := database.DB.PingContext(ctx); err != nil {
		dbStatus = "down"
	}

	redisStatus := "disabled"
	if rdb := utils.GetRedisClient(); rdb != nil {
		if err := rdb.Ping(ctx).Err(); err != nil {
			redisStatus = "down"
		} else {
			redisStatus = "ok"
		}
	}

	if dbStatus != "ok" {
		c.JSON(http.StatusServiceUnavailable, gin.H{
			"status":   "not_ready",
			"postgres": dbStatus,
			"redis":    redisStatus,
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"status":   "ready",
		"postgres": dbStatus,
		"redis":    redisStatus,
	})
}

func (ctl *HealthController) NotificationsHealth(c *gin.Context) {
	snap := jobs.GlobalTaskQueue.HealthSnapshot()
	snap["pushConfigured"] = utils.GlobalPushDispatcher != nil && utils.GlobalPushDispatcher.IsConfigured()
	snap["auditDropped"] = utils.AuditDroppedCount()
	c.JSON(http.StatusOK, snap)
}

func (ctl *HealthController) Metrics(c *gin.Context) {
	var wsCount, queueDepth int
	if sockets.GlobalSocketServer != nil {
		wsCount = sockets.GlobalSocketServer.ClientCount()
	}
	if jobs.GlobalTaskQueue != nil {
		queueDepth = jobs.GlobalTaskQueue.QueueDepth()
	}

	dbStatsFn := func() (int, int, int, int64) {
		if database.DB != nil {
			st := database.DB.Stats()
			return st.OpenConnections, st.InUse, st.Idle, st.WaitCount
		}
		return 0, 0, 0, 0
	}

	out := middleware.GlobalMetricsCollector.ExportPrometheus(dbStatsFn, wsCount, queueDepth)
	c.Data(http.StatusOK, "text/plain; version=0.0.4; charset=utf-8", []byte(out))
}

func (ctl *HealthController) TRPCCompat(c *gin.Context) {
	// Simple JSON response for tRPC health check
	c.JSON(http.StatusOK, []map[string]any{
		{
			"result": map[string]any{
				"data": map[string]any{
					"status":    "ok",
					"timestamp": time.Now().UTC().Format(time.RFC3339),
				},
			},
		},
	})
}
