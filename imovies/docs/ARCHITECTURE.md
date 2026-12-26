# Technical Architecture

IMovies follows a layered **client-server architecture** where a single Node.js process serves the REST API, real-time Socket.IO WebSocket server, and static frontend application.

---

## 1. System Overview

```mermaid
flowchart LR
    Client["Browser SPA (HTML / CSS / JS)"]
    Express["Express.js REST API"]
    Socket["Socket.IO Server (Rooms per Showtime)"]
    Services["Seat & Realtime Services"]
    DB[("MongoDB (Mongoose Models)")]

    Client -->|"HTTPS / JSON + HTTP-only JWT Cookie"| Express
    Client <-->|"WebSocket: showtime:join / seats:updated"| Socket
    Express --> Services
    Services --> Socket
    Express --> DB
    Services --> DB
```

### Layer Responsibilities

| Layer | Directory | Responsibility |
|---|---|---|
| Presentation | `public/` | Responsive dark-themed UI, hash router, live seat map, API/Socket wrappers |
| Transport / Routing | `src/routes/` | Endpoint registration, auth guards, rate limiters, Zod schema binding |
| Controllers | `src/controllers/` | Request orchestration, response serialization, business rules |
| Domain Services | `src/services/` | Atomic seat holding/releasing, expired hold reaper, Socket.IO broadcasts |
| Validation & Security | `src/middleware/`, `src/validators/` | Helmet CSP, CORS, JWT verification, centralized error handling |
| Persistence | `src/models/`, `src/config/db.js` | Mongoose schemas, indexes, password hashing methods |

---

## 2. Database Schema

```mermaid
erDiagram
    USER ||--o{ BOOKING : creates
    MOVIE ||--o{ SHOWTIME : scheduled_in
    THEATER ||--o{ SHOWTIME : hosts
    SHOWTIME ||--o{ BOOKING : fulfills
    SHOWTIME ||--|{ SEAT : embeds

    USER {
        ObjectId _id
        string name
        string email UK
        string passwordHash
        string role
        string[] favoriteGenres
    }

    MOVIE {
        ObjectId _id
        string slug UK
        string title
        string[] genres
        number durationMins
        number rating
        date releaseDate
        string status
        boolean featured
    }

    THEATER {
        ObjectId _id
        string name
        string city
        string screenName
        number rows
        number cols
        string[] premiumRows
        string[] vipRows
    }

    SHOWTIME {
        ObjectId _id
        ObjectId movie FK
        ObjectId theater FK
        date startTime
        date endTime
        string format
        number basePrice
        Seat[] seats
    }

    SEAT {
        string seatId
        string row
        number number
        string tier
        number priceMultiplier
        string status
        ObjectId heldBy
        date holdExpiresAt
        ObjectId booking
    }

    BOOKING {
        ObjectId _id
        string bookingCode UK
        ObjectId user FK
        ObjectId showtime FK
        ObjectId movie FK
        ObjectId theater FK
        BookedSeat[] seats
        number subtotal
        number serviceFee
        number totalAmount
        string status
        string paymentStatus
        string paymentMethod
    }
```

### Key Indexes

- `User`: unique index on `email`.
- `Movie`: unique index on `slug`, text index on `title`, `synopsis`, `director`, and indexes on `genres` and `status`.
- `Theater`: compound unique index on `{ name: 1, screenName: 1 }`.
- `Showtime`: compound indexes on `{ movie: 1, startTime: 1 }`, `{ theater: 1, startTime: 1 }`, and `{ 'seats.status': 1, 'seats.holdExpiresAt': 1 }` for fast hold cleanup.
- `Booking`: unique index on `bookingCode`, compound index on `{ user: 1, createdAt: -1 }`.

---

## 3. Real-Time Seat Locking & Booking Flow

Preventing **double bookings** without requiring a MongoDB replica-set transaction is achieved via **single-document atomic `findOneAndUpdate`** with `$not: { $elemMatch: ... }` guards and `arrayFilters`.

```mermaid
sequenceDiagram
    participant U1 as User A (Browser)
    participant U2 as User B (Browser)
    participant API as Express API
    participant DB as MongoDB
    participant IO as Socket.IO

    U1->>IO: emit("showtime:join", showtimeId)
    U2->>IO: emit("showtime:join", showtimeId)
    U1->>API: POST /api/showtimes/:id/hold { seatIds: ["F5", "F6"] }
    API->>DB: Release expired holds on showtime
    API->>DB: Atomic findOneAndUpdate ($not elemMatch conflict)
    DB-->>API: Updated Showtime (F5, F6 status="held", holdExpiresAt=+5m)
    API->>IO: emit("seats:updated") to room showtime:id
    IO-->>U1: Live patch (F5, F6 held by me)
    IO-->>U2: Live patch (F5, F6 disabled / held)
    U1->>API: POST /api/bookings { showtimeId, seatIds, paymentMethod }
    API->>DB: Atomic findOneAndUpdate (status="booked")
    API->>DB: Booking.create() (rollback seats if insert fails)
    API->>IO: emit("seats:updated") to room showtime:id
    IO-->>U1: Confirmed + Digital Ticket Modal
    IO-->>U2: Live patch (F5, F6 booked)
```

### Automatic Hold Expiration

Two mechanisms guarantee abandoned holds never permanently lock seats:

1. **Lazy cleanup**: Before any showtime read, hold, or booking, `releaseExpiredHoldsForShowtime()` resets seats whose `holdExpiresAt <= now`.
2. **Background sweep**: A timer in `src/server.js` runs every 30 seconds (`releaseAllExpiredHolds()`), frees expired holds, and broadcasts `seats:updated` to connected viewers.

### Server-Authoritative Pricing

Clients never submit ticket prices or totals. On booking confirmation, the server computes:

- `seat.price = roundMoney(showtime.basePrice * seat.priceMultiplier)` (`standard: 1.0`, `premium: 1.25`, `vip: 1.6`)
- `subtotal = sum(seat.price)`
- `serviceFee = roundMoney(subtotal * SERVICE_FEE_RATE)`
- `totalAmount = roundMoney(subtotal + serviceFee)`

---

## 4. Security Architecture

| Concern | Mitigation |
|---|---|
| Password Storage | `bcryptjs` salted hashing (cost factor 10); `passwordHash` has `select: false` |
| Session Tokens | Signed JWT stored in `HttpOnly`, `SameSite=Lax` cookie (`Secure` in production) |
| Brute-Force / Abuse | `express-rate-limit` on `/api` (400 req / 15 min) and stricter limit on auth routes (30 req / 15 min) |
| Input Validation | Zod schemas reject malformed IDs, invalid seat codes, weak passwords, and extra fields |
| Injection / XSS | Mongoose parameterized queries, escaped regex search input, strict `escapeHtml()` in SPA, Helmet CSP with no inline scripts |
| Authorization | Role-based `requireAdmin` middleware for catalog mutations; ownership checks on booking retrieval and cancellation |
