# IMovies

**IMovies** is a seamless online cinema ticket booking platform that lets users browse movies, select showtimes, and reserve seats with **real-time availability tracking**. Built with **Express.js**, **MongoDB**, and **Socket.IO**, it uses a clean client-server architecture with atomic seat locking, secure JWT authentication, booking management, and a responsive cinema-themed interface.

---

## Key Features

- **Movie Catalog & Discovery** — Browse *Now Showing* and *Coming Soon* titles, filter by genre, search by title/director/cast, and sort by featured, rating, release date, or title.
- **Showtime Selection** — View upcoming screenings grouped by theater and screen with date pills, format tags (`2D`, `3D`, `IMAX`, `Dolby Atmos`), and live seat availability counts.
- **Real-Time Seat Reservation** — Interactive seat map with *Standard*, *Premium*, and *VIP* pricing tiers, powered by **Socket.IO** updates and atomic MongoDB single-document seat holds (5-minute TTL).
- **Secure Authentication** — Registration, login, and profile support using `bcryptjs` password hashing and signed JWTs delivered via HTTP-only cookies (or `Bearer` tokens).
- **Booking Management** — Server-authoritative pricing, digital ticket modal with unique `IMV-...` booking codes, booking history, and self-service cancellation that automatically releases seats.
- **Admin Studio** — Role-protected dashboard for adding movies, scheduling showtimes (with overlap detection), and reviewing reservations.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Backend Runtime | Node.js (>= 18.18) |
| Web Framework | Express.js 4 |
| Database & ODM | MongoDB + Mongoose 8 |
| Real-Time Sync | Socket.IO 4 |
| Auth & Security | JWT (`jsonwebtoken`), `bcryptjs`, `helmet`, `cors`, `express-rate-limit` |
| Validation | Zod 3 |
| Frontend | Vanilla HTML5, CSS3, ES6 JavaScript (served directly by Express — zero build step) |

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env      # On Windows PowerShell: Copy-Item .env.example .env

# 3. Seed sample movies, theaters, users, and showtimes
npm run seed

# 4. Start the server
npm run dev               # Development (auto-reload with nodemon)
# or: npm start           # Production
```

Open **http://localhost:5000** in your browser.

### Default Seeded Accounts

| Role | Email | Password |
|---|---|---|
| Demo Customer | `demo@imovies.local` | `Demo123!` |
| Administrator | `admin@imovies.local` | `Admin123!` |

> To wipe and re-seed all sample collections from scratch, run `npm run seed:reset`.

---

## Project Documentation

| Guide | Contents |
|---|---|
| [docs/SETUP.md](docs/SETUP.md) | Prerequisites, installing Node.js & MongoDB (local or Atlas), `.env` reference, seeding, and troubleshooting |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Client-server architecture, database schema, atomic seat locking flow, real-time Socket.IO design, and security |
| [docs/API.md](docs/API.md) | Complete REST API endpoint reference, example payloads, error format, and Socket.IO events |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | Folder structure, coding conventions, extending features, testing checklist, and deployment notes |

---

## Project Layout

```text
imovies/
├── public/                 # Responsive SPA served directly by Express
│   ├── css/styles.css
│   ├── js/
│   │   ├── api.js          # Fetch wrapper for REST API
│   │   ├── socket.js       # Socket.IO client room manager
│   │   └── app.js          # Views, hash router, real-time UI state
│   └── index.html
├── src/
│   ├── config/             # Environment config & Mongoose connection
│   ├── controllers/        # Route handlers (auth, movies, theaters, showtimes, bookings)
│   ├── middleware/         # JWT auth, Zod validation, error handling
│   ├── models/             # User, Movie, Theater, Showtime, Booking schemas
│   ├── routes/             # Express routers
│   ├── services/           # Atomic seat locking & Socket.IO emitters
│   ├── utils/              # Helpers & idempotent seed script
│   ├── validators/         # Zod request schemas
│   ├── app.js              # Express app factory
│   └── server.js           # HTTP server, Socket.IO bootstrap, hold expiry timer
├── docs/                   # Detailed project documentation
├── .env.example
└── package.json
```

---

## License

MIT
