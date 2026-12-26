'use strict';

const http = require('http');
const { Server } = require('socket.io');
const env = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const app = require('./app');
const { initRealtime } = require('./services/realtime');
const { releaseAllExpiredHolds } = require('./services/seatService');

let server;
let cleanupTimer;

async function start() {
  await connectDB();

  server = http.createServer(app);
  const io = new Server(server, {
    cors: {
      origin: env.clientOrigin.split(',').map((o) => o.trim()),
      credentials: true,
    },
  });

  initRealtime(io);

  // Release expired seat holds every 30 seconds and notify live viewers
  cleanupTimer = setInterval(() => {
    releaseAllExpiredHolds().catch((err) => {
      console.error('[seats] Cleanup error:', err.message);
    });
  }, 30 * 1000);
  cleanupTimer.unref();

  server.listen(env.port, () => {
    console.log(`[server] IMovies running at http://localhost:${env.port} (${env.nodeEnv})`);
  });
}

async function shutdown(signal) {
  console.log(`\n[server] Received ${signal}. Shutting down gracefully...`);
  if (cleanupTimer) clearInterval(cleanupTimer);
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await disconnectDB();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

start().catch((err) => {
  console.error('[server] Fatal startup error:', err);
  process.exit(1);
});
