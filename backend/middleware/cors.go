package middleware

import (
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"left2serve/backend/config"
)

func buildAllowedOriginSet(cfg *config.Config) map[string]bool {
	allowedList := []string{
		"http://localhost",
		"http://localhost:3000",
		"http://localhost:3001",
		"http://localhost:5173",
		"http://localhost:4173",
		"http://127.0.0.1:3000",
		"http://127.0.0.1:3001",
		"http://127.0.0.1:5173",
	}

	if cfg != nil && cfg.ClientURL != "" {
		for _, u := range strings.Split(cfg.ClientURL, ",") {
			trimmed := strings.TrimSpace(u)
			if trimmed != "" {
				allowedList = append(allowedList, trimmed)
			}
		}
	}

	allowedSet := make(map[string]bool, len(allowedList))
	for _, origin := range allowedList {
		allowedSet[origin] = true
	}
	return allowedSet
}

// IsOriginAllowed checks whether an HTTP or WebSocket Origin header is permitted.
func IsOriginAllowed(origin string, cfg *config.Config) bool {
	if origin == "" {
		return true
	}
	allowedSet := buildAllowedOriginSet(cfg)
	if allowedSet[origin] {
		return true
	}
	parsed, err := url.Parse(origin)
	if err == nil && strings.HasSuffix(parsed.Hostname(), ".vercel.app") {
		return true
	}
	return false
}

func CORSMiddleware(cfg *config.Config) gin.HandlerFunc {
	allowedSet := buildAllowedOriginSet(cfg)

	corsConfig := cors.Config{
		AllowOriginFunc: func(origin string) bool {
			if origin == "" {
				return true
			}
			if allowedSet[origin] {
				return true
			}
			parsed, err := url.Parse(origin)
			if err == nil && strings.HasSuffix(parsed.Hostname(), ".vercel.app") {
				return true
			}
			return false
		},
		AllowMethods: []string{
			http.MethodGet,
			http.MethodPost,
			http.MethodPut,
			http.MethodPatch,
			http.MethodDelete,
			http.MethodOptions,
		},
		AllowHeaders: []string{
			"Origin",
			"Content-Type",
			"Accept",
			"Authorization",
			"X-Request-Id",
			"X-Requested-With",
		},
		ExposeHeaders: []string{
			"Content-Length",
			"X-Cache",
			"Content-Disposition",
		},
		AllowCredentials: true,
		MaxAge:           24 * time.Hour,
	}

	return cors.New(corsConfig)
}
