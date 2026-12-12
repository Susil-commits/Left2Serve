package utils

import (
	"log/slog"
	"os"
	"time"

	"github.com/gin-gonic/gin"
	"left2serve/backend/config"
)

var Logger *slog.Logger

// InitLogger initializes structured logging using Go's standard slog package.
func InitLogger(cfg *config.Config) {
	var handler slog.Handler
	opts := &slog.HandlerOptions{Level: slog.LevelInfo}
	if cfg != nil && cfg.IsProduction {
		handler = slog.NewJSONHandler(os.Stdout, opts)
	} else {
		handler = slog.NewTextHandler(os.Stdout, opts)
	}
	Logger = slog.New(handler)
	slog.SetDefault(Logger)
}

// SlogRequestLogger logs HTTP requests with structured fields including X-Request-Id and latency.
func SlogRequestLogger() gin.HandlerFunc {
	return func(c *gin.Context) {
		start := time.Now()
		c.Next()

		if Logger == nil {
			return
		}

		latencyMs := float64(time.Since(start).Microseconds()) / 1000.0
		reqID, _ := c.Get("reqId")
		reqIDStr, _ := reqID.(string)
		status := c.Writer.Status()

		attrs := []slog.Attr{
			slog.String("req_id", reqIDStr),
			slog.String("method", c.Request.Method),
			slog.String("path", c.Request.URL.Path),
			slog.Int("status", status),
			slog.Float64("latency_ms", latencyMs),
			slog.String("ip", c.ClientIP()),
		}

		if status >= 500 {
			Logger.LogAttrs(c.Request.Context(), slog.LevelError, "http_request", attrs...)
		} else if status >= 400 {
			Logger.LogAttrs(c.Request.Context(), slog.LevelWarn, "http_request", attrs...)
		} else {
			Logger.LogAttrs(c.Request.Context(), slog.LevelInfo, "http_request", attrs...)
		}
	}
}
