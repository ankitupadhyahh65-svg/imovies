# API & Real-Time Reference

All REST endpoints are mounted under `/api` and return JSON.

## Standard Response Envelope

**Success:**
```json
{
  "success": true,
  "message": "Optional human-readable message",
  "data": {}
}
```

**Error:**
```json
{
  "success": false,
  "message": "Validation or business rule error message",
  "details": [{ "field": "email", "message": "Please provide a valid email address" }]
}
```

## Authentication

Protected endpoints accept either:
- The HTTP-only `imovies_token` cookie (set automatically by `/api/auth/login` and `/api/auth/register`), **or**
- An `Authorization: Bearer <token>` header.

---

## 1. Health

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Server liveness check |

---

## 2. Auth (`/api/auth`)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | Register a new customer account |
| `POST` | `/api/auth/login` | Public | Sign in and receive JWT cookie + token |
| `POST` | `/api/auth/logout` | Public | Clear authentication cookie |
| `GET` | `/api/auth/me` | User | Fetch current authenticated user profile |
| `PATCH` | `/api/auth/me` | User | Update `name` or `favoriteGenres` |

### `POST /api/auth/register`
```json
{
  "name": "Alex Morgan",
  "email": "alex@example.com",
  "password": "Password123",
  "favoriteGenres": ["Sci-Fi", "Thriller"]
}
```

---

## 3. Movies (`/api/movies`)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/movies` | Public | List movies with filtering (`search`, `genre`, `status`, `language`, `sort`) |
| `GET` | `/api/movies/:id` | Public | Fetch movie by MongoDB ObjectId or `slug`, plus upcoming showtimes (optional `?date=YYYY-MM-DD`) |
| `POST` | `/api/movies` | Admin | Create a new movie |
| `PUT` | `/api/movies/:id` | Admin | Update movie fields |
| `DELETE` | `/api/movies/:id` | Admin | Delete movie and its scheduled showtimes |

**Query parameters for `GET /api/movies`:**
- `status`: `now_showing` | `coming_soon` | `archived`
- `genre`: e.g., `Sci-Fi`, `Drama`, `Action`
- `search`: case-insensitive match on title, director, cast, or genres
- `sort`: `featured` (default) | `rating` | `newest` | `title`

---

## 4. Theaters (`/api/theaters`)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/theaters` | Public | List all theater screens |
| `POST` | `/api/theaters` | Admin | Create a theater screen configuration |
| `DELETE` | `/api/theaters/:id` | Admin | Remove a theater screen |

---

## 5. Showtimes & Live Seats (`/api/showtimes`)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/showtimes` | Public | List upcoming showtimes (`movieId`, `theaterId`, `date`) |
| `GET` | `/api/showtimes/:id` | Optional | Get full showtime metadata and serialized seat map |
| `POST` | `/api/showtimes` | Admin | Schedule a new showtime (prevents overlapping screenings on the same screen) |
| `DELETE` | `/api/showtimes/:id` | Admin | Remove a showtime |
| `POST` | `/api/showtimes/:id/hold` | User | Atomically hold up to 8 seats for `SEAT_HOLD_MINUTES` |
| `POST` | `/api/showtimes/:id/release` | User | Release seats currently held by the caller (admins may release any hold) |

### `POST /api/showtimes/:id/hold`
```json
{
  "seatIds": ["F5", "F6"]
}
```

Response (`200 OK`):
```json
{
  "success": true,
  "message": "Seats held for 5 minutes.",
  "data": {
    "showtimeId": "676d...",
    "seatIds": ["F5", "F6"],
    "holdExpiresAt": "2026-12-26T11:10:00.000Z",
    "holdMinutes": 5,
    "availability": { "total": 96, "available": 85, "held": 2, "booked": 9 }
  }
}
```

If another viewer already booked or holds any requested seat, the endpoint returns `409 Conflict`.

---

## 6. Bookings (`/api/bookings`)

All booking routes require authentication.

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/bookings` | User | Atomically book selected seats and generate a booking code |
| `GET` | `/api/bookings/me` | User | Retrieve the signed-in user's bookings (newest first) |
| `GET` | `/api/bookings/all` | Admin | Retrieve up to 100 recent bookings across all users |
| `GET` | `/api/bookings/:id` | Owner/Admin | Fetch a single booking |
| `POST` | `/api/bookings/:id/cancel` | Owner/Admin | Cancel a booking before cutoff, initiate refund status, and release seats |

### `POST /api/bookings`
```json
{
  "showtimeId": "676d...",
  "seatIds": ["F5", "F6"],
  "paymentMethod": "card"
}
```

Valid `paymentMethod` values: `card`, `upi`, `wallet`.

---

## 7. Socket.IO Real-Time Events

Connect to the same origin as the Express server (`ws://localhost:5000` in dev).

### Client → Server

| Event | Payload | Description |
|---|---|---|
| `showtime:join` | `showtimeId: string` | Subscribe to real-time seat updates for a screening |
| `showtime:leave` | `showtimeId: string` | Unsubscribe from a screening room |

### Server → Client

| Event | Scope | Payload |
|---|---|---|
| `seats:updated` | Room `showtime:<id>` | `{ showtimeId, updatedAt, seats: [{ seatId, status, heldBy, holdExpiresAt }], availability }` |
| `catalog:updated` | Broadcast | `{ updatedAt, type, movieId? / showtimeId? }` |
