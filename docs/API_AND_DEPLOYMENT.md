# 🛠️ Left2Serve Operations, API & Deployment Guide

This guide covers environment configuration, cluster deployment via Docker Compose + NGINX, observability probes, and high-concurrency stress testing.

---

## 1. Environment Variables

### Go Backend (`backend/.env`)

| Variable | Required | Description |
| :--- | :---: | :--- |
| `PORT` | No | HTTP listen port (default `5000`) |
| `JWT_SECRET` | **Yes** | Signing key (minimum 16 characters) |
| `DATABASE_URL` | **Yes*** | PostgreSQL primary DSN (*or `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`) |
| `READ_DATABASE_URL` | No | Optional PostgreSQL read-replica DSN for `GET /api/listings`, `/stats`, `/impact` |
| `DB_SSL` | No | Set `1` or `true` for TLS (`sslmode=require`) |
| `REDIS_URL` | Recommended | Redis DSN enabling distributed caching, rate limiting, WebSocket Pub/Sub, and Redis Streams worker queue |
| `CLIENT_URL` | No | Comma-separated allowed CORS & WebSocket origins |
| `TRUSTED_PROXIES` | No | Comma-separated trusted proxy CIDRs for `X-Forwarded-For` parsing (defaults to loopback & RFC 1918 subnets) |
| `METRICS_TOKEN` | Recommended | Bearer token protecting `GET /metrics` in production |
| `GEMINI_API_KEY` | Optional | Enables AI listing descriptions (`/api/ai/describe`) and photo vision scan (`/api/listings/analyze-image`) |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | Optional | Enables Razorpay order creation & HMAC payment verification |
| `RAZORPAY_WEBHOOK_SECRET` | Optional | HMAC secret validating `POST /api/payments/webhook` events (falls back to `RAZORPAY_KEY_SECRET`) |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | Optional | Web Push VAPID keys for browser push alerts |

### Next.js Frontend (`frontend-next/.env.local`)

| Variable | Default | Description |
| :--- | :--- | :--- |
| `INTERNAL_API_URL` | Unset | Server-side SSR origin (e.g., `http://backend:5000` inside Docker) |
| `NEXT_PUBLIC_API_URL` | `http://localhost:5000` | Browser-side API origin (`""` for relative same-origin `/api` behind NGINX) |
| `NEXT_PUBLIC_SPA_URL` | `http://localhost:3000` | Base URL for legacy Vite SPA routes |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | `""` | Browser Push API application server key |

---

## 2. Observability & Health Endpoints

| Endpoint | Purpose | Behavior |
| :--- | :--- | :--- |
| `GET /api/health` | Basic health check | Returns `200 {"status":"ok"}` |
| `GET /api/health/live` | Kubernetes / PaaS Liveness probe | Returns `200 {"status":"alive","timestamp":"..."}` |
| `GET /api/health/ready` | Readiness probe | Pings PostgreSQL primary & Redis; returns `503` if PostgreSQL is unavailable |
| `GET /metrics` | Prometheus exposition | Exports `http_requests_total`, `active_websocket_clients`, `task_queue_depth`, and DB pool stats (`open`, `in_use`, `idle`, `wait_total`). Enforces `Authorization: Bearer $METRICS_TOKEN` when configured. |

---

## 3. Strangler Fig Ingress Routing (`nginx.conf`)

When running the full stack via `docker compose up --build`, NGINX exposes a unified gateway on port `80`:

| Path Pattern | Upstream | Service |
| :--- | :--- | :--- |
| `^/(api\|socket\.io\|metrics\|uploads\|trpc)` | `backend:5000` | Go API & Socket.IO v4 (WebSocket upgrade enabled) |
| `^/(_next\|listings\|browse\|impact\|donor\|reservations\|watchlists\|settings\|forum\|admin\|login\|register)` & `=` `/` | `frontend-next:3000` | Next.js App Router SSR/ISR |
| `/` (fallback) | `frontend:80` | Legacy Vite React SPA fallback |

---

## 4. 1M+ User Scale Architecture Safeguards

- **Zero-DB-Hit Auth Validation**: `VerifyToken` caches `(token_version, is_active)` for 60s and invalidates immediately on password change, reset, or admin suspension.
- **Denormalized Inventory + Covering Indexes**: `food_listings.remaining_quantity` is maintained atomically inside row-locked reservation transactions (`FOR UPDATE`), eliminating correlated subqueries on `GET /api/listings`.
- **Keyset Cursor Pagination**: `GET /api/listings?cursor=<token>` supports `O(log N)` keyset cursors across `latest`, `expiring`, and `quantity` sort modes.
- **Durable Watchlist Worker Pool & Recovery**: Redis Streams consumer groups reclaim stalled pending entries via `XAutoClaim`, match watchlists using PostGIS `ST_DWithin`, and report real circuit-breaker telemetry through `GET /api/health/notifications` and `go_goroutines` on `/metrics`.
- **Bounded Worker Pools**: Watchlist matching (Redis Streams), SMTP/SendGrid emails (3-worker pool), and RFC 8291/8292 Web Push notifications (3-worker pool with `404`/`410` auto-pruning) prevent goroutine explosions under traffic spikes.
- **Session Revocation & GDPR Controls**: `POST /api/auth/logout` revokes active JWTs immediately via `token_version`, `POST /api/auth/refresh` rotates tokens, `GET /api/auth/export` exports personal JSON archives, and `DELETE /api/auth/me` anonymizes PII while preserving aggregate meal totals.
- **CDN Image Offloading**: Signed Cloudinary uploads (`CLOUDINARY_*`) keep media off ephemeral container filesystems across multi-pod deployments.

---

## 5. Load & Stress Testing

### Artillery (`backend/load-test.yml`)
Ramps from 20 VUs to 1,000 VUs across public feed, geospatial distance search, and `/metrics` scraping:
```bash
npx artillery run backend/load-test.yml
```

### k6 (`backend/load-test-k6.js`)
Enforces strict SLA thresholds (`p(95) < 300ms`, `p(99) < 800ms`, `<1%` error rate):
```bash
k6 run -e TARGET_URL=http://localhost:5000 backend/load-test-k6.js
```
