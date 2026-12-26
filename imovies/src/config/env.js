'use strict';

require('dotenv').config();

const parseNumber = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
};

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  port: parseNumber(process.env.PORT, 5000),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5000',
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/imovies',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-imovies-secret-change-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  seatHoldMinutes: parseNumber(process.env.SEAT_HOLD_MINUTES, 5),
  maxSeatsPerBooking: parseNumber(process.env.MAX_SEATS_PER_BOOKING, 8),
  serviceFeeRate: parseNumber(process.env.SERVICE_FEE_RATE, 0.05),
  cancelCutoffMinutes: parseNumber(process.env.CANCEL_CUTOFF_MINUTES, 30),
};

if (env.isProd && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) {
  throw new Error('JWT_SECRET must be set to a random string of at least 32 characters in production.');
}

module.exports = env;
