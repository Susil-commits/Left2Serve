package middleware

import (
	"context"
	"fmt"
	"net/http"
	"strconv"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"left2serve/backend/utils"
)

type rateBucket struct {
	tokens     int
	lastRefill time.Time
	mu         sync.Mutex
}

type RateLimiter struct {
	buckets map[string]*rateBucket
	mu      sync.Mutex
	max     int
	window  time.Duration
	prefix  string
}

// NewRateLimiter creates a RateLimiter with default prefix
func NewRateLimiter(max int, window time.Duration) *RateLimiter {
	return NewRateLimiterWithPrefix("global", max, window)
}

// NewRateLimiterWithPrefix creates a RateLimiter partitioned by service/route prefix for Redis
func NewRateLimiterWithPrefix(prefix string, max int, window time.Duration) *RateLimiter {
	rl := &RateLimiter{
		buckets: make(map[string]*rateBucket),
		max:     max,
		window:  window,
		prefix:  prefix,
	}

	// Periodic garbage collection for idle clients in fallback memory cache
	go func() {
		ticker := time.NewTicker(5 * time.Minute)
		for range ticker.C {
			rl.mu.Lock()
			now := time.Now()
			for ip, b := range rl.buckets {
				b.mu.Lock()
				if now.Sub(b.lastRefill) > rl.window*2 {
					delete(rl.buckets, ip)
				}
				b.mu.Unlock()
			}
			rl.mu.Unlock()
		}
	}()

	return rl
}

func rateLimitSubject(c *gin.Context) string {
	if uid := c.GetInt("userID"); uid > 0 {
		return "u:" + strconv.Itoa(uid)
	}
	return "ip:" + c.ClientIP()
}

func (rl *RateLimiter) Middleware(message string) gin.HandlerFunc {
	return func(c *gin.Context) {
		subject := rateLimitSubject(c)
		rdb := utils.GetRedisClient()

		// 1. Distributed rate limiting via Redis if available
		if rdb != nil {
			redisKey := fmt.Sprintf("ratelimit:%s:%s", rl.prefix, subject)
			ctx, cancel := context.WithTimeout(c.Request.Context(), 500*time.Millisecond)
			defer cancel()

			count, err := rdb.Incr(ctx, redisKey).Result()
			if err == nil {
				if count == 1 {
					_ = rdb.Expire(ctx, redisKey, rl.window).Err()
				}
				remaining := rl.max - int(count)
				if remaining < 0 {
					remaining = 0
				}
				c.Header("X-RateLimit-Limit", strconv.Itoa(rl.max))
				c.Header("X-RateLimit-Remaining", strconv.Itoa(remaining))
				if count > int64(rl.max) {
					c.Header("Retry-After", strconv.Itoa(int(rl.window.Seconds())))
					c.JSON(http.StatusTooManyRequests, gin.H{"error": message})
					c.Abort()
					return
				}
				c.Next()
				return
			}
			// Fallback to in-memory on Redis error/timeout
		}

		// 2. In-memory token bucket fallback (bounded map to prevent OOM under IP spoofing)
		rl.mu.Lock()
		b, exists := rl.buckets[subject]
		if !exists {
			if len(rl.buckets) >= 50000 {
				// Evict a batch of stale/arbitrary keys to cap memory
				evicted := 0
				for k := range rl.buckets {
					delete(rl.buckets, k)
					evicted++
					if evicted >= 1000 {
						break
					}
				}
			}
			b = &rateBucket{
				tokens:     rl.max,
				lastRefill: time.Now(),
			}
			rl.buckets[subject] = b
		}
		rl.mu.Unlock()

		b.mu.Lock()
		defer b.mu.Unlock()

		now := time.Now()
		elapsed := now.Sub(b.lastRefill)
		if elapsed >= rl.window {
			b.tokens = rl.max
			b.lastRefill = now
		}

		c.Header("X-RateLimit-Limit", strconv.Itoa(rl.max))
		if b.tokens <= 0 {
			c.Header("X-RateLimit-Remaining", "0")
			c.Header("Retry-After", strconv.Itoa(int(rl.window.Seconds())))
			c.JSON(http.StatusTooManyRequests, gin.H{"error": message})
			c.Abort()
			return
		}

		b.tokens--
		c.Header("X-RateLimit-Remaining", strconv.Itoa(b.tokens))
		c.Next()
	}
}

func RequestIDMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		reqID := uuid.New().String()
		c.Set("reqId", reqID)
		c.Header("X-Request-Id", reqID)
		c.Next()
	}
}

func SecurityHeadersMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Header("X-Content-Type-Options", "nosniff")
		c.Header("X-Frame-Options", "DENY")
		c.Header("Referrer-Policy", "strict-origin-when-cross-origin")
		c.Header("Permissions-Policy", "camera=(self), geolocation=(self), microphone=()")
		c.Header("Cross-Origin-Opener-Policy", "same-origin")
		if c.Request.TLS != nil || c.GetHeader("X-Forwarded-Proto") == "https" {
			c.Header("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
		}
		c.Next()
	}
}
