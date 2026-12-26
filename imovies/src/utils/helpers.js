'use strict';

const crypto = require('crypto');

const TIER_MULTIPLIERS = {
  standard: 1.0,
  premium: 1.25,
  vip: 1.6,
};

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

function escapeRegex(input) {
  return String(input || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function generateBookingCode() {
  const token = crypto.randomBytes(3).toString('hex').toUpperCase();
  const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  return `IMV-${datePart}-${token}`;
}

function buildSeatMap(theater) {
  const rows = Number(theater.rows) || 8;
  const cols = Number(theater.cols) || 10;
  const vipSet = new Set(theater.vipRows || []);
  const premiumSet = new Set(theater.premiumRows || []);
  const seats = [];

  for (let r = 0; r < rows; r += 1) {
    const rowLetter = String.fromCharCode(65 + r);
    let tier = 'standard';
    if (vipSet.has(rowLetter)) {
      tier = 'vip';
    } else if (premiumSet.has(rowLetter)) {
      tier = 'premium';
    } else if (!theater.vipRows && r === rows - 1) {
      tier = 'vip';
    }

    for (let c = 1; c <= cols; c += 1) {
      seats.push({
        seatId: `${rowLetter}${c}`,
        row: rowLetter,
        number: c,
        tier,
        priceMultiplier: TIER_MULTIPLIERS[tier],
        status: 'available',
        heldBy: null,
        holdExpiresAt: null,
        booking: null,
      });
    }
  }

  return seats;
}

function serializeSeat(seat, currentUserId, basePrice, now = new Date()) {
  const isExpiredHold =
    seat.status === 'held' && seat.holdExpiresAt && new Date(seat.holdExpiresAt) <= now;
  const effectiveStatus = isExpiredHold ? 'available' : seat.status;
  const isMine =
    effectiveStatus === 'held' &&
    currentUserId &&
    seat.heldBy &&
    String(seat.heldBy) === String(currentUserId);

  return {
    seatId: seat.seatId,
    row: seat.row,
    number: seat.number,
    tier: seat.tier,
    price: roundMoney(basePrice * seat.priceMultiplier),
    status: effectiveStatus,
    heldByMe: Boolean(isMine),
    holdExpiresAt: effectiveStatus === 'held' ? seat.holdExpiresAt : null,
  };
}

function computeSeatAvailability(seats, now = new Date()) {
  let available = 0;
  let held = 0;
  let booked = 0;

  for (const seat of seats || []) {
    const isExpired =
      seat.status === 'held' && seat.holdExpiresAt && new Date(seat.holdExpiresAt) <= now;
    if (seat.status === 'booked') {
      booked += 1;
    } else if (seat.status === 'held' && !isExpired) {
      held += 1;
    } else {
      available += 1;
    }
  }

  return {
    total: (seats || []).length,
    available,
    held,
    booked,
  };
}

module.exports = {
  TIER_MULTIPLIERS,
  slugify,
  escapeRegex,
  roundMoney,
  generateBookingCode,
  buildSeatMap,
  serializeSeat,
  computeSeatAvailability,
};
