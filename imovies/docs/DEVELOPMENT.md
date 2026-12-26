# Development Guide

This guide covers repository conventions, adding new features, verification workflows, and preparing **IMovies** for production.

---

## 1. Conventions

- **Module system**: CommonJS (`'use strict'`, `require` / `module.exports`) across `src/`.
- **Async error handling**: Wrap every Express controller in `asyncHandler()` from `src/middleware/errorHandler.js` and throw `new ApiError(statusCode, message)` for operational errors.
- **Validation**: Define Zod schemas in `src/validators/schemas.js` and attach them with `validate(schema)` on the route.
- **Security**:
  - Never accept prices, totals, or user roles from the client body.
  - Always escape user-supplied strings in `public/js/app.js` via `escapeHtml()` before rendering into HTML.
  - Attach DOM event listeners in JS rather than inline `onclick` attributes to satisfy the Helmet Content Security Policy.
- **Pure JS dependencies**: Avoid packages requiring `node-gyp` native compilation so contributors on Windows ARM64, macOS, and Linux can install cleanly.

---

## 2. How to Add a New Feature

### Example: Adding a Movie Reviews Endpoint
1. Create `src/models/Review.js` with `movie`, `user`, `rating`, and `comment` fields.
2. Add `reviewSchema` to `src/validators/schemas.js`.
3. Create `src/controllers/reviewController.js` using `asyncHandler` and `ApiError`.
4. Register routes in `src/routes/movieRoutes.js` (e.g., `GET /:id/reviews`, `POST /:id/reviews` protected by `protect`).
5. Add wrapper methods to `public/js/api.js` and render them inside `renderMovieDetail()` in `public/js/app.js`.

---

## 3. Manual End-to-End Verification Checklist

1. **Startup & Seed**: Run `npm run seed:reset && npm run dev`; verify `/api/health` returns `status: "ok"`.
2. **Catalog Filtering**: Search titles, toggle genre pills, switch sort orders, and browse *Coming Soon*.
3. **Authentication**:
   - Register a new account, reload the page, and verify session persists via HTTP-only cookie.
   - Sign in as `admin@imovies.local` / `Admin123!` and confirm the **Admin** nav link appears.
4. **Real-Time Seat Sync**:
   - Open the same showtime in **two separate browser windows** (one normal, one incognito).
   - Sign in as `demo@imovies.local` in window A and hold seats `F5`, `F6`.
   - Confirm window B immediately marks `F5` and `F6` as held without refreshing.
   - Confirm booking in window A; verify window B transitions them to booked.
5. **Cancellation**: Open *My Bookings*, cancel a future booking, and verify seats return to `available` live.
6. **Concurrency Check**: Attempt to hold the same already-held seat from a second account and verify a `409 Conflict` response.

---

## 4. Production Deployment Checklist

- [ ] Set `NODE_ENV=production`.
- [ ] Set a cryptographically random `JWT_SECRET` (at least 32 characters).
- [ ] Point `MONGODB_URI` to a managed MongoDB cluster (e.g., MongoDB Atlas) with TLS and IP restrictions.
- [ ] Set `CLIENT_ORIGIN` to the exact HTTPS frontend origin(s).
- [ ] Serve behind an HTTPS reverse proxy (Nginx, Caddy, Render, Railway, or Fly.io) — `trust proxy` is already enabled in `src/app.js`.
- [ ] Replace the simulated checkout confirmation in `src/controllers/bookingController.js` with a real payment provider webhook (e.g., Stripe or Razorpay) before accepting live payments.
- [ ] Remove or rotate the default seeded admin password immediately after first login.
