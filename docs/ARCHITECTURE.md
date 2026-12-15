# 🏛️ Left2Serve System Architecture & Technical Design

This document details the software architecture, distributed scaling subsystems, data models, communication flows, and deployment topologies of the **Left2Serve** platform.

---

## 📑 Table of Contents
1. [High-Level System & Component Architecture](#1-high-level-system--component-architecture)
2. [Dual-Frontend & Migration Architecture (Strangler Fig Pattern)](#2-dual-frontend--migration-architecture-strangler-fig-pattern)
3. [End-to-End Donation & Claiming Workflow](#3-end-to-end-donation--claiming-workflow)
4. [Real-Time Messaging, Distributed Locks & Worker Subsystem](#4-real-time-messaging-distributed-locks--worker-subsystem)
5. [Database Entity-Relationship Diagram (ERD)](#5-database-entity-relationship-diagram-erd)

---

## 1. High-Level System & Component Architecture

Left2Serve is structured as a cloud-native, horizontally scalable platform featuring an NGINX Strangler Fig edge gateway, dual client frontends (Next.js App Router + legacy Vite SPA), a Go (Gin) API backend with structured `slog` observability and Prometheus `/metrics`, PostgreSQL (with PostGIS spatial indexing, advisory locks, and optional read-replica routing), and Redis (distributed caching, sliding-window rate limiting, WebSocket Pub/Sub, and Redis Streams worker queues).

```mermaid
flowchart TB
    %% Users / Actors
    subgraph Clients["👥 Client Layer"]
        Donor["Donor\n(Restaurants / Individuals)"]
        NGO["NGO / Shelter Staff"]
        Volunteer["Volunteer Driver"]
        Admin["System Administrator"]
    end

    %% Edge & Presentation
    subgraph Presentation["🌐 Ingress & Presentation Layer"]
        Nginx["NGINX Reverse Proxy (:80)\n(Strangler Fig Unified Origin)"]
        NextApp["Modern Next.js App Router\n(SSR / SEO / Auth / Donor Portal :3001)"]
        ViteApp["Legacy React + Vite SPA\n(Maps / QR Scanner / Admin / Chat :3000)"]
    end

    Donor --> Nginx
    NGO --> Nginx
    Volunteer --> Nginx
    Admin --> Nginx
    Nginx -->|"Public / SSR / Auth / Donor"| NextApp
    Nginx -->|"Dashboards / Map / Admin / Chat"| ViteApp

    %% Security & Gateway
    subgraph Gateway["🛡️ Security & Observability Layer"]
        Slog["Structured slog Logger + Request ID"]
        Cors["Origin & CORS Guard (HTTP + WebSocket)"]
        RateLimit["Redis Distributed Rate Limiters (API, Auth, AI)"]
        Metrics["Prometheus Metrics Collector (/metrics)"]
        AuthMiddleware["JWT + RBAC + 2FA Auth"]
    end

    Nginx -->|"/api, /socket.io, /metrics"| Slog
    Slog --> Cors --> RateLimit --> Metrics --> AuthMiddleware

    %% Backend Services
    subgraph Backend["⚙️ Backend Core (Go & Gin :5000)"]
        RestAPI["REST API Handlers\n(/api/auth, /api/listings, /api/reservations, /api/notifications, /api/ai)"]
        Health["Probes (/api/health/live, /api/health/ready)"]
        SocketServer["Socket.IO v4 Server (Go)\n(Origin-Validated WebSockets)"]
        CronManager["Cluster-Safe Cron Scheduler\n(PostgreSQL Advisory Locks)"]
    end

    AuthMiddleware --> RestAPI
    Nginx <-->|WebSocket| SocketServer

    %% Storage & Cache
    subgraph Persistence["💾 Distributed Data & Event Layer"]
        Postgres[(PostgreSQL + PostGIS Primary\nRow-Locked Transactions & GiST Indexes)]
        ReadReplica[(Optional Read Replica\nREAD_DATABASE_URL)]
        RedisStore[(Redis Store\nCache + Rate Limits + Pub/Sub + Streams)]
    end

    RestAPI -->|"Writes & Tx"| Postgres
    RestAPI -->|"GET /listings & /impact"| ReadReplica
    RestAPI --> RedisStore
    SocketServer <-->|"Pub/Sub: left2serve:socket:broadcast"| RedisStore
    CronManager -->|"pg_try_advisory_xact_lock"| Postgres

    %% Workers
    subgraph Workers["⚡ Durable Worker Pool"]
        Worker["TaskQueue Workers\n(Redis Streams XREADGROUP + Memory Fallback)"]
    end

    RestAPI -->|"XADD WatchlistMatchTask"| RedisStore
    RedisStore --> Worker
    Worker --> Postgres

    %% External Services
    subgraph External["☁️ External Services & Integrations"]
        Gemini["Google Gemini AI\n(Descriptions & Vision Analysis)"]
        Razorpay["Razorpay Gateway\n(Transactional Payment Orders)"]
        WebPush["Browser Web Push (sw.js)\n(/api/notifications/subscribe)"]
        SMTP["SMTP / SendGrid Email"]
    end

    RestAPI --> Gemini
    RestAPI --> Razorpay
    RestAPI --> WebPush
    RestAPI --> SMTP
```

---

## 2. Dual-Frontend & Migration Architecture (Strangler Fig Pattern)

Left2Serve uses the **Strangler Fig Pattern** behind a unified [`nginx.conf`](file:///c:/Users/nayak/OneDrive/Desktop/Projects/web/Left2Serve/nginx.conf) reverse proxy on port `80` so sessions (`localStorage` & `left2serve_token` cookie) seamlessly carry over between modern Next.js SSR routes and legacy Vite SPA dashboards without CORS friction.

```mermaid
flowchart LR
    User([🌐 Incoming Traffic :80]) --> Nginx{{"NGINX Ingress Gateway"}}

    subgraph NextSSR["⚡ Modern Frontend (Next.js App Router - :3001)"]
        Landing["/ (Editorial Hero & Live Telemetry)"]
        FoodFeed["/listings (Search, Sort, Geo, Dietary & Keyset Cursor Feed)"]
        MapBrowse["/browse (Spatial Map Radar & PostGIS Proximity Explorer)"]
        FoodDetail["/listings/[id] (Dynamic OG SEO, Donor Trust Reviews & Direct Reserve)"]
        ReservationsPage["/reservations (QR Passes, Live WS Chat, Peer Reviews & Donor Dispatch)"]
        WatchlistsPage["/watchlists (NGO/Volunteer Proximity Keyword Watchlists)"]
        SettingsPage["/settings (Profile, Password Rotation & TOTP 2FA)"]
        ForumPage["/forum (Role-Aware Community Channels & Threads)"]
        AdminPage["/admin (Operations Console, Trends, Search Moderation & Audit Log)"]
        DonorPortal["/donor/create (Cloudinary Upload + AI Vision + Safety Attestation)"]
        ImpactPage["/impact (Live Carbon & Water Footprint)"]
        AuthPages["/login & /register (JWT + 2FA + Role Onboarding)"]
    end

    subgraph ViteLegacy["📦 Legacy Frontend (Vite + React SPA - :3000)"]
        LegacySpa["Legacy Fallback Routes (Retirable)"]
    end

    Nginx -->|"^/(_next|listings|browse|impact|donor|reservations|watchlists|settings|forum|admin|login|register) and ="| NextSSR
    Nginx -->|"^/(api|socket.io|metrics|uploads|trpc)"| BackendAPI["🚀 Left2Serve Go API (:5000)"]
    Nginx -->|"All remaining interactive routes"| ViteLegacy
```

---

## 3. End-to-End Donation & Claiming Workflow

This sequence diagram illustrates the lifecycle of a food listing—from AI-enhanced listing creation by a donor, durable Redis Streams watchlist matching, row-locked reservation claiming (free or Razorpay), real-time Redis Pub/Sub messaging, to atomic QR handover and badge awards.

```mermaid
sequenceDiagram
    autonumber
    actor Donor as 🍲 Food Donor
    actor Recipient as 🏢 Recipient / NGO
    participant Client as 🖥️ Next.js / SPA Client
    participant API as ⚙️ Go Backend (Gin)
    participant AI as 🤖 Gemini AI
    participant DB as 🐘 PostgreSQL (Tx)
    participant Redis as ⚡ Redis (Streams + Pub/Sub)
    participant Socket as 🔌 Socket.IO v4 (Go)

    %% Phase 1: Listing Creation
    Note over Donor, API: Phase 1: Listing Creation & AI Enhancement
    Donor->>Client: Upload food photo & enter title
    Client->>API: POST /api/listings/upload & /api/listings/analyze-image
    API->>AI: Vision analysis & appetizing description
    AI-->>API: Returns title, category & formatted summary
    Donor->>Client: Confirm Safety Checklist & Publish
    Client->>API: POST /api/listings
    API->>DB: INSERT into food_listings
    API->>Redis: XADD left2serve:stream:watchlist_match

    %% Phase 2: Notification & Discovery
    Note over API, Recipient: Phase 2: Durable Proximity Alert
    Redis->>API: Consumer Group XREADGROUP + bounding-box query
    API->>DB: INSERT into notifications
    API->>Redis: PUBLISH left2serve:socket:broadcast
    Redis->>Socket: Deliver to matched user_{id} room across pods
    Socket-->>Recipient: Real-time alert banner + Service Worker Push

    %% Phase 3: Reservation
    Note over Recipient, DB: Phase 3: Atomic Row-Locked Reservation
    Recipient->>Client: View /listings/[id] & Reserve quantity
    Client->>API: POST /api/reservations (or /api/payments/create-order)
    API->>DB: BEGIN Tx -> SELECT food_listings FOR UPDATE
    API->>DB: GetAvailabilityTx -> INSERT reservation -> RecomputeListingStatusTx -> COMMIT

    %% Phase 4: Coordination & QR Handoff
    Note over Donor, Socket: Phase 4: Coordination & Atomic QR Handoff
    Recipient->>Socket: Send chat message via reservation_{id} room
    Socket->>Redis: Cross-pod Pub/Sub fan-out to Donor
    Recipient->>Donor: Present dynamic QR token at pickup
    Donor->>Client: Scan QR -> POST /api/reservations/verify-qr
    Client->>API: Verify JWT QR token & lock reservation FOR UPDATE
    API->>DB: Enforce state transition -> UPDATE status='collected'
    API->>DB: AddMealsAndCheckBadgesTx (lock user row & award badges)
```

---

## 4. Real-Time Messaging, Distributed Locks & Worker Subsystem

Left2Serve eliminates single-instance bottlenecks across multi-pod deployments using Redis Pub/Sub for WebSocket room synchronization, Redis Streams for persistent background tasks, and PostgreSQL advisory locks for cluster-wide cron execution.

```mermaid
flowchart TD
    subgraph WebSocketTier["🔌 Socket.IO v4 Cluster Backplane"]
        direction TB
        ConnHandler["Origin-Validated WebSocket Upgrader\n(Shared CORS Policy + JWT Handshake)"]
        PubSub["Redis Pub/Sub Channel\n'left2serve:socket:broadcast'"]

        subgraph Rooms["Active Socket Rooms"]
            UserRoom["Room: 'user_{userId}'"]
            ChatRoom["Room: 'reservation_{resId}'"]
        end

        ConnHandler --> UserRoom
        ConnHandler --> ChatRoom
        UserRoom <-->|"Cross-Pod Fan-Out"| PubSub
        ChatRoom <-->|"Cross-Pod Fan-Out"| PubSub
    end

    subgraph GoWorkerTier["⚡ Cluster-Safe Cron & Durable Queue"]
        direction TB
        Scheduler["robfig/cron Scheduler\n(Guarded by pg_try_advisory_xact_lock)"]
        TaskQueue["TaskQueue Worker Pool\n(Redis Streams XREADGROUP + XACK)"]

        Cron5Min["sweep-expired (5m)\nLockKey: 72001"] --> Scheduler
        CronMidnight["daily-maintenance (00:00)\nLockKey: 72002"] --> Scheduler
        Scheduler --> DBTarget[(PostgreSQL Primary)]
        TaskQueue --> DBTarget
    end
```

---

## 5. Database Entity-Relationship Diagram (ERD)

This entity-relationship diagram shows the relational schema modeled in PostgreSQL with automatic table and column migrations on startup, highlighting primary keys, foreign keys, and relational cardinality.

```mermaid
erDiagram
    User ||--o{ FoodListing : "creates / owns"
    User ||--o{ Reservation : "places"
    User ||--o{ Notification : "receives"
    User ||--o{ Review : "writes (Reviewer)"
    User ||--o{ Review : "receives (Reviewee)"
    User ||--o{ Message : "sends"
    User ||--o{ Watchlist : "configures"
    User ||--o{ ForumPost : "authors"
    User ||--o{ ForumReply : "posts"

    FoodListing ||--o{ Reservation : "has"
    FoodListing ||--o{ Review : "associated with"

    Reservation ||--o{ Review : "yields"
    Reservation ||--o{ Message : "contains chat"

    ForumCategory ||--o{ ForumPost : "categorizes"
    ForumPost ||--o{ ForumReply : "contains replies"

    User {
        int id PK
        string name
        string email UK
        string password_hash
        string role
        string phone
        string address
        string organization
        boolean is_active
        int token_version
        int failed_attempts
        datetime locked_until
        datetime created_at
        string reset_token
        datetime reset_expires
        string two_factor_secret
        boolean two_factor_enabled
        string avatar_url
        json badges
        int meals_saved
        json push_subscriptions
    }

    FoodListing {
        int id PK
        int user_id FK
        string title
        string description
        string category
        int quantity
        string unit
        decimal price
        datetime expiry_date
        string pickup_address
        string pickup_instructions
        json image_urls
        json dietary_preferences
        string status
        datetime created_at
        decimal latitude
        decimal longitude
        boolean has_safety_checklist
        boolean is_template
    }

    Reservation {
        int id PK
        int food_listing_id FK
        int user_id FK
        int quantity
        string status
        string payment_method
        string payment_status
        decimal amount
        string razorpay_order_id
        string razorpay_payment_id
        string razorpay_signature
        datetime pickup_time
        string notes
        datetime created_at
        boolean agreed_to_waiver
    }

    Review {
        int id PK
        int reservation_id FK
        int listing_id FK
        int reviewer_id FK
        int reviewee_id FK
        smallint rating
        string comment
        datetime created_at
    }

    Message {
        int id PK
        int reservation_id FK
        int sender_id FK
        string content
        datetime created_at
    }

    Notification {
        int id PK
        int user_id FK
        string type
        string title
        string message
        json data
        boolean is_read
        datetime created_at
    }

    Watchlist {
        int id PK
        int user_id FK
        string keyword
        decimal latitude
        decimal longitude
        decimal radius_km
        datetime created_at
    }

    ForumCategory {
        int id PK
        string name
        string description
        json read_roles
        json write_roles
        datetime created_at
    }

    ForumPost {
        int id PK
        int category_id FK
        int user_id FK
        string title
        string content
        datetime created_at
    }

    ForumReply {
        int id PK
        int post_id FK
        int user_id FK
        string content
        datetime created_at
    }

    AuditLog {
        int id PK
        int actor_id
        string actor_role
        string action
        string target_type
        int target_id
        string detail
        string ip
        datetime created_at
    }
```

---

## 5. Defense-in-Depth Security Controls

- **SSRF & Payload Hardening (`backend/services/ai_service.go`)**: `ValidateSafeImageURL` enforces `http`/`https` schemes and uses `safePublicHTTPClient` with custom DNS-resolution validation (`isPrivateOrReservedIP`) rejecting loopback, RFC 1918 private networks, link-local metadata endpoints (`169.254.169.254`), and CGNAT ranges on both initial requests and HTTP redirects, paired with an 8 MB `io.LimitReader` cap and `http.DetectContentType` `image/*` verification.
- **Upload Magic-Byte Validation (`backend/controllers/listing_controller.go`)**: `Upload` enforces a 25 MB request cap (`http.MaxBytesReader`) and verifies file headers via `isValidUploadedImage` (8 MB max, `image/jpeg`, `image/png`, `image/webp`).
- **2FA Brute-Force Lockout (`backend/services/auth_service.go`)**: Failed TOTP codes in `Login` increment `failed_attempts`, emit `login_2fa_failed` audit events, and trigger a 15-minute account lockout after 5 failures.
- **Endpoint Rate Limiting (`backend/routes/routes.go`)**: Dedicated limiters cover `POST /api/auth/forgot-password` and `POST /api/auth/reset-password` (`authLimiter`), `POST /api/listings/analyze-image` (`aiLimiter`), and `POST /api/listings/upload` (`uploadLimiter`).
- **Generic Internal Error Masking (`backend/utils/errors.go`)**: `RespondWithError` logs non-`AppError` failures server-side with `req_id` and returns `"Internal server error"` to clients.
- **Email HTML Escaping (`backend/services/email_service.go`)**: Transactional templates escape interpolated fields with `html.EscapeString`.
- **Browser & WebSocket Protections (`backend/middleware/ratelimit.go`, `backend/sockets/socket.go`)**: Sets `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin`, and conditional `Strict-Transport-Security`; Socket.IO enforces a 64 KB frame limit and a per-client sliding-window throttle (20 messages / 10s).
- **Proxy Spoofing Protection (`backend/config/config.go`, `backend/routes/routes.go`)**: Restricts Gin `SetTrustedProxies` via `TRUSTED_PROXIES` (defaulting to loopback and RFC 1918 proxy subnets) so forged `X-Forwarded-For` headers cannot bypass rate limiters.
- **CSV Formula Injection Neutralization (`backend/services/admin_service.go`)**: `sanitizeCSVCell` escapes leading `=`, `+`, `-`, `@`, `\t`, and `\r` characters across all exported CSV columns.
- **Admin Audit & Session Integrity (`backend/controllers/admin_controller.go`, `backend/controllers/auth_controller.go`)**: Logs both `admin_login_failed` and `admin_login_success` events, and hydrates `GET /api/auth/me` cleanly for admin tokens (`role=admin, id=0`).
