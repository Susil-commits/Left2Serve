package jobs

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"math"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/redis/go-redis/v9"
	"left2serve/backend/database"
	"left2serve/backend/utils"
)

const (
	watchlistStreamKey   = "left2serve:stream:watchlist_match"
	watchlistStreamGroup = "watchlist_workers"
)

type NotificationDispatcher func(ctx context.Context, userID int, notifType, title, message string, data map[string]any) error

var globalNotificationDispatcher NotificationDispatcher
var dispatcherMu sync.RWMutex

// RegisterNotificationDispatcher wires the notification sender without circular dependencies
func RegisterNotificationDispatcher(fn NotificationDispatcher) {
	dispatcherMu.Lock()
	defer dispatcherMu.Unlock()
	globalNotificationDispatcher = fn
}

func dispatchNotification(ctx context.Context, userID int, notifType, title, message string, data map[string]any) error {
	dispatcherMu.RLock()
	fn := globalNotificationDispatcher
	dispatcherMu.RUnlock()

	if fn != nil {
		return fn(ctx, userID, notifType, title, message, data)
	}
	return nil
}

type WatchlistMatchTask struct {
	ListingID   int     `json:"listing_id"`
	UserID      int     `json:"user_id"`
	Title       string  `json:"title"`
	Description string  `json:"description"`
	Category    string  `json:"category"`
	Latitude    float64 `json:"latitude"`
	Longitude   float64 `json:"longitude"`
}

type TaskQueue struct {
	tasks      chan WatchlistMatchTask
	workerCnt  int
	consumerID string
	rdb        *redis.Client
	ctx        context.Context
	cancel     context.CancelFunc
	wg         sync.WaitGroup
	isShutdown bool
	mu         sync.Mutex
}

var GlobalTaskQueue *TaskQueue

func InitTaskQueue(workerCount int, queueCap int) *TaskQueue {
	if workerCount <= 0 {
		workerCount = 4
	}
	if queueCap <= 0 {
		queueCap = 1000
	}

	ctx, cancel := context.WithCancel(context.Background())
	rdb := utils.GetRedisClient()
	q := &TaskQueue{
		tasks:      make(chan WatchlistMatchTask, queueCap),
		workerCnt:  workerCount,
		consumerID: "worker-" + uuid.NewString()[:8],
		rdb:        rdb,
		ctx:        ctx,
		cancel:     cancel,
	}

	if rdb != nil {
		// Ensure Redis Stream consumer group exists (ignore BUSYGROUP if already created)
		err := rdb.XGroupCreateMkStream(ctx, watchlistStreamKey, watchlistStreamGroup, "0").Err()
		if err != nil && !strings.Contains(err.Error(), "BUSYGROUP") {
			log.Printf("Warning: Redis Stream init failed (%v), falling back to in-memory task queue\n", err)
			q.rdb = nil
		} else {
			log.Printf("Background task queue initialized using durable Redis Streams (%s)\n", q.consumerID)
			for i := 0; i < workerCount; i++ {
				q.wg.Add(1)
				go q.redisWorkerLoop(i + 1)
			}
		}
	}

	for i := 0; i < workerCount; i++ {
		q.wg.Add(1)
		go q.workerLoop(i + 1)
	}

	GlobalTaskQueue = q
	log.Printf("Background task queue initialized with %d worker(s)\n", workerCount)
	return q
}

func (q *TaskQueue) EnqueueWatchlistMatch(task WatchlistMatchTask) bool {
	if q == nil {
		return false
	}

	q.mu.Lock()
	if q.isShutdown {
		q.mu.Unlock()
		return false
	}
	rdb := q.rdb
	q.mu.Unlock()

	if rdb != nil {
		payload, err := json.Marshal(task)
		if err == nil {
			pubCtx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
			err = rdb.XAdd(pubCtx, &redis.XAddArgs{
				Stream: watchlistStreamKey,
				MaxLen: 10000,
				Approx: true,
				Values: map[string]any{"payload": string(payload)},
			}).Err()
			cancel()
			if err == nil {
				return true
			}
			log.Printf("Warning: Redis XAdd failed (%v), falling back to memory channel\n", err)
		}
	}

	select {
	case q.tasks <- task:
		return true
	default:
		// Queue full: run asynchronously in fallback to prevent blocking HTTP handler
		log.Printf("Warning: TaskQueue channel full, running task in fallback goroutine\n")
		go q.processWatchlistMatch(task)
		return true
	}
}

func (q *TaskQueue) redisWorkerLoop(workerID int) {
	defer q.wg.Done()
	consumerName := fmt.Sprintf("%s-%d", q.consumerID, workerID)

	for {
		select {
		case <-q.ctx.Done():
			return
		default:
		}

		streams, err := q.rdb.XReadGroup(q.ctx, &redis.XReadGroupArgs{
			Group:    watchlistStreamGroup,
			Consumer: consumerName,
			Streams:  []string{watchlistStreamKey, ">"},
			Count:    5,
			Block:    2 * time.Second,
		}).Result()

		if err != nil {
			if q.ctx.Err() != nil {
				return
			}
			if err != redis.Nil {
				time.Sleep(500 * time.Millisecond)
			}
			continue
		}

		for _, stream := range streams {
			for _, msg := range stream.Messages {
				rawPayload, ok := msg.Values["payload"].(string)
				if ok {
					var task WatchlistMatchTask
					if err := json.Unmarshal([]byte(rawPayload), &task); err == nil {
						q.processWatchlistMatch(task)
					}
				}
				ackCtx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
				_ = q.rdb.XAck(ackCtx, watchlistStreamKey, watchlistStreamGroup, msg.ID).Err()
				cancel()
			}
		}
	}
}

func (q *TaskQueue) workerLoop(workerID int) {
	defer q.wg.Done()

	for {
		select {
		case <-q.ctx.Done():
			return
		case task, ok := <-q.tasks:
			if !ok {
				return
			}
			q.processWatchlistMatch(task)
		}
	}
}

func (q *TaskQueue) processWatchlistMatch(task WatchlistMatchTask) {
	defer func() {
		if r := recover(); r != nil {
			log.Printf("TaskQueue: Recovered from panic in processWatchlistMatch: %v\n", r)
		}
	}()

	if database.DB == nil {
		return
	}

	bgCtx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()

	searchStr := fmt.Sprintf("%s %s %s", task.Title, task.Description, task.Category)

	// Bounding box filter for index acceleration:
	// A maximum typical watchlist radius is capped at 100 km (~0.9 degrees of latitude)
	// This enables Postgres to use idx_watchlists_lat_lng to instantly discard out-of-range rows
	maxRadiusKM := 100.0
	latDelta := maxRadiusKM / 111.045
	cosLat := math.Cos(task.Latitude * (math.Pi / 180.0))
	if math.Abs(cosLat) < 0.01 {
		cosLat = 0.01
	}
	lngDelta := math.Abs(maxRadiusKM / (111.045 * cosLat))

	minLat, maxLat := task.Latitude-latDelta, task.Latitude+latDelta
	minLng, maxLng := task.Longitude-lngDelta, task.Longitude+lngDelta

	query := `
		SELECT user_id, keyword, radius_km FROM watchlists 
		WHERE user_id != $1 
		  AND latitude BETWEEN $2 AND $3
		  AND longitude BETWEEN $4 AND $5
		  AND (keyword IS NULL OR keyword = '' OR $6 ILIKE '%' || keyword || '%')
		  AND ( 6371 * acos(LEAST(1.0, GREATEST(-1.0, cos(radians($7)) * cos(radians(latitude)) * cos(radians(longitude) - radians($8)) + sin(radians($9)) * sin(radians(latitude))))) ) <= radius_km`

	rows, err := database.DB.QueryContext(bgCtx, query,
		task.UserID,
		minLat, maxLat, minLng, maxLng,
		searchStr,
		task.Latitude, task.Longitude, task.Latitude,
	)
	if err != nil {
		log.Printf("TaskQueue: Watchlist match query failed: %v\n", err)
		return
	}
	defer rows.Close()

	matchedUsers := make(map[int]string)
	for rows.Next() {
		var watcherID int
		var kw sql.NullString
		var radius float64
		if err := rows.Scan(&watcherID, &kw, &radius); err == nil {
			matchedUsers[watcherID] = kw.String
		}
	}

	for watcherID, keyword := range matchedUsers {
		_ = dispatchNotification(
			bgCtx,
			watcherID,
			"watchlist_alert",
			"New Food Alert!",
			fmt.Sprintf("A new listing \"%s\" matches your watchlist criteria!", task.Title),
			map[string]any{"listingId": task.ListingID, "keyword": keyword},
		)
	}
}

func (q *TaskQueue) QueueDepth() int {
	if q == nil || q.tasks == nil {
		return 0
	}
	depth := len(q.tasks)
	if q.rdb != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 500*time.Millisecond)
		if info, err := q.rdb.XPending(ctx, watchlistStreamKey, watchlistStreamGroup).Result(); err == nil {
			depth += int(info.Count)
		}
		cancel()
	}
	return depth
}

func (q *TaskQueue) Stop() {
	q.mu.Lock()
	if q.isShutdown {
		q.mu.Unlock()
		return
	}
	q.isShutdown = true
	q.mu.Unlock()

	q.cancel()
	close(q.tasks)
	q.wg.Wait()
	log.Println("TaskQueue stopped cleanly")
}
