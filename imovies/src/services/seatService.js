'use strict';

const Showtime = require('../models/Showtime');
const env = require('../config/env');
const { ApiError } = require('../middleware/errorHandler');
const { computeSeatAvailability } = require('../utils/helpers');
const { emitSeatsUpdated } = require('./realtime');

function buildSeatPatchPayload(showtime, seatIds, now = new Date()) {
  const idSet = new Set(seatIds);
  const changed = showtime.seats
    .filter((s) => idSet.has(s.seatId))
    .map((s) => ({
      seatId: s.seatId,
      status: s.status,
      heldBy: s.heldBy ? String(s.heldBy) : null,
      holdExpiresAt: s.holdExpiresAt || null,
    }));

  return {
    seats: changed,
    availability: computeSeatAvailability(showtime.seats, now),
  };
}

async function releaseExpiredHoldsForShowtime(showtimeId, now = new Date()) {
  const result = await Showtime.updateOne(
    {
      _id: showtimeId,
      seats: { $elemMatch: { status: 'held', holdExpiresAt: { $lte: now } } },
    },
    {
      $set: {
        'seats.$[expired].status': 'available',
        'seats.$[expired].heldBy': null,
        'seats.$[expired].holdExpiresAt': null,
      },
    },
    {
      arrayFilters: [
        { 'expired.status': 'held', 'expired.holdExpiresAt': { $lte: now } },
      ],
    }
  );
  return result.modifiedCount > 0;
}

async function releaseAllExpiredHolds() {
  const now = new Date();
  const expiredShowtimes = await Showtime.find(
    {
      seats: { $elemMatch: { status: 'held', holdExpiresAt: { $lte: now } } },
    },
    { _id: 1, seats: 1 }
  ).lean();

  for (const showtime of expiredShowtimes) {
    const expiredIds = showtime.seats
      .filter((s) => s.status === 'held' && s.holdExpiresAt && new Date(s.holdExpiresAt) <= now)
      .map((s) => s.seatId);

    if (expiredIds.length === 0) continue;

    await releaseExpiredHoldsForShowtime(showtime._id, now);
    const updated = await Showtime.findById(showtime._id, { seats: 1 }).lean();
    if (updated) {
      emitSeatsUpdated(showtime._id, buildSeatPatchPayload(updated, expiredIds, now));
    }
  }
}

async function holdSeats(showtimeId, seatIds, userId) {
  if (seatIds.length > env.maxSeatsPerBooking) {
    throw new ApiError(400, `You can hold up to ${env.maxSeatsPerBooking} seats at a time.`);
  }

  const now = new Date();
  const exists = await Showtime.findById(showtimeId, { startTime: 1, seats: 1 }).lean();
  if (!exists) {
    throw new ApiError(404, 'Showtime not found.');
  }
  if (new Date(exists.startTime) <= now) {
    throw new ApiError(400, 'This showtime has already started.');
  }

  await releaseExpiredHoldsForShowtime(showtimeId, now);

  const validSet = new Set(exists.seats.map((s) => s.seatId));
  const invalid = seatIds.filter((id) => !validSet.has(id));
  if (invalid.length > 0) {
    throw new ApiError(400, `Invalid seat selection: ${invalid.join(', ')}`);
  }

  const holdExpiresAt = new Date(now.getTime() + env.seatHoldMinutes * 60 * 1000);

  // Atomically lock requested seats only if none are booked or held by another user
  const updated = await Showtime.findOneAndUpdate(
    {
      _id: showtimeId,
      'seats.seatId': { $all: seatIds },
      seats: {
        $not: {
          $elemMatch: {
            seatId: { $in: seatIds },
            $or: [
              { status: 'booked' },
              { status: 'held', heldBy: { $ne: userId }, holdExpiresAt: { $gt: now } },
            ],
          },
        },
      },
    },
    {
      $set: {
        'seats.$[sel].status': 'held',
        'seats.$[sel].heldBy': userId,
        'seats.$[sel].holdExpiresAt': holdExpiresAt,
      },
    },
    {
      arrayFilters: [{ 'sel.seatId': { $in: seatIds } }],
      new: true,
    }
  ).lean();

  if (!updated) {
    throw new ApiError(409, 'One or more selected seats are already booked or held by another viewer.');
  }

  emitSeatsUpdated(showtimeId, buildSeatPatchPayload(updated, seatIds, now));

  return {
    showtimeId: String(showtimeId),
    seatIds,
    holdExpiresAt,
    holdMinutes: env.seatHoldMinutes,
    availability: computeSeatAvailability(updated.seats, now),
  };
}

async function releaseSeats(showtimeId, seatIds, userId, isAdmin = false) {
  const now = new Date();
  const filter = isAdmin
    ? { 'sel.seatId': { $in: seatIds }, 'sel.status': 'held' }
    : { 'sel.seatId': { $in: seatIds }, 'sel.status': 'held', 'sel.heldBy': userId };

  const updated = await Showtime.findOneAndUpdate(
    { _id: showtimeId },
    {
      $set: {
        'seats.$[sel].status': 'available',
        'seats.$[sel].heldBy': null,
        'seats.$[sel].holdExpiresAt': null,
      },
    },
    {
      arrayFilters: [filter],
      new: true,
    }
  ).lean();

  if (!updated) {
    throw new ApiError(404, 'Showtime not found.');
  }

  emitSeatsUpdated(showtimeId, buildSeatPatchPayload(updated, seatIds, now));

  return {
    showtimeId: String(showtimeId),
    released: seatIds,
    availability: computeSeatAvailability(updated.seats, now),
  };
}

module.exports = {
  buildSeatPatchPayload,
  releaseExpiredHoldsForShowtime,
  releaseAllExpiredHolds,
  holdSeats,
  releaseSeats,
};
