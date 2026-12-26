# Setup Guide

This guide walks you through installing prerequisites, configuring environment variables, connecting MongoDB, seeding sample data, and running **IMovies** locally.

---

## 1. Prerequisites

| Tool | Minimum Version | Notes |
|---|---|---|
| **Node.js** | `>= 18.18.0` (LTS recommended) | Includes `npm` |
| **MongoDB** | `>= 6.0` | Local MongoDB Community Server **or** free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster |
| **Git** | Optional | For version control |

### Installing Node.js on Windows

Using `winget` in PowerShell:

```powershell
winget install OpenJS.NodeJS.LTS
```

Restart your terminal after installation, then verify:

```powershell
node -v
npm -v
```

### Setting up MongoDB

Choose **either** option:

- **Option A — Local MongoDB Community Server**
  1. Download and install from https://www.mongodb.com/try/download/community (or `winget install MongoDB.Server`).
  2. Start the MongoDB service (`MongoDB` in Windows Services or `mongod`).
  3. Keep `MONGODB_URI=mongodb://127.0.0.1:27017/imovies` in `.env`.

- **Option B — MongoDB Atlas (Cloud, works great on Windows ARM64)**
  1. Create a free M0 cluster on https://www.mongodb.com/atlas.
  2. Create a database user and allow your IP address in *Network Access*.
  3. Copy the connection string into `.env`:
     ```env
     MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/imovies?retryWrites=true&w=majority
     ```

---

## 2. Install Project Dependencies

From the repository root (`imovies/`):

```powershell
npm install
```

> **Note:** IMovies uses `bcryptjs` (pure JavaScript) and `zod` (zero native dependencies), so `npm install` completes cleanly on x64 and ARM64 Windows without Visual Studio Build Tools.

---

## 3. Configure Environment Variables

Copy `.env.example` to `.env`:

```powershell
# PowerShell (Windows)
Copy-Item .env.example .env

# macOS / Linux / Git Bash
cp .env.example .env
```

### Environment Variable Reference

| Variable | Default | Description |
|---|---|---|
| `NODE_ENV` | `development` | Set to `production` when deploying (enforces strong `JWT_SECRET` and `Secure` cookies) |
| `PORT` | `5000` | Port for Express HTTP & Socket.IO server |
| `CLIENT_ORIGIN` | `http://localhost:5000` | Allowed CORS origin(s), comma-separated |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/imovies` | MongoDB connection string |
| `JWT_SECRET` | dev fallback | Secret key for signing JWTs (**must be ≥ 32 chars in production**) |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime (e.g., `24h`, `7d`) |
| `SEAT_HOLD_MINUTES` | `5` | How long temporary seat holds remain locked before auto-release |
| `MAX_SEATS_PER_BOOKING` | `8` | Maximum seats allowed in a single hold or booking |
| `SERVICE_FEE_RATE` | `0.05` | Service fee percentage (`0.05` = 5%) |
| `CANCEL_CUTOFF_MINUTES` | `30` | Minimum minutes before showtime when users may cancel |

---

## 4. Seed Sample Data

Populate the database with 8 movies, 3 theater screens, upcoming showtimes for the next 5 days, and 2 demo accounts:

```powershell
npm run seed
```

This script is **idempotent** — running it again will not duplicate users, movies, or theaters. To wipe all collections and regenerate fresh showtimes:

```powershell
npm run seed:reset
```

---

## 5. Run the Application

```powershell
# Development mode (auto-restarts on file changes via nodemon)
npm run dev

# Production mode
npm start
```

Verify the server is healthy:

```powershell
curl http://localhost:5000/api/health
```

Expected response:

```json
{
  "success": true,
  "service": "IMovies API",
  "status": "ok",
  "timestamp": "..."
}
```

Then open **http://localhost:5000** in your browser.

---

## 6. Troubleshooting

| Issue | Solution |
|---|---|
| `MongoServerSelectionError` / connection refused | Verify MongoDB is running locally (`127.0.0.1:27017`) or check your Atlas URI & IP allowlist. |
| `EADDRINUSE: address already in use :::5000` | Change `PORT` in `.env` (e.g., `5050`) and update `CLIENT_ORIGIN` to match. |
| `JWT_SECRET must be set ... in production` | Generate a strong secret (`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`) and set it in `.env`. |
| Live badge shows `Offline` | Ensure you are visiting the exact URL served by Express (`http://localhost:5000`) and WebSockets are not blocked by a proxy. |
| No showtimes appear for today | Re-run `npm run seed:reset` to generate showtimes starting from the current date and time. |
