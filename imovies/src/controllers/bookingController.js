'use strict';

const Booking = require('../models/Booking');
const Showtime = require('../models/Showtime');
const env = require('../config/env');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { generateBookingCode, roundMoney } = require('../utils/helpers');
const { buildSeatPatchPayload, releaseExpiredHoldsForShowtime } = require('../services/seatService');
const { emitSeatsUpdated } = require('../services/realtime');

const createBooking = asyncHandler(async (req, res) => {
  const { showtimeId, seatIds, paymentMethod } = req.body;
  const userId = req.user._id;
  const now = new Date();

  if (seatIds.length > env.maxSeatsPerBooking) {
    throw new ApiError(400, `You can book up to ${env.maxSeatsPerBooking} seats per reservation.`);
  }

  const existing = await Showtime.findById(showtimeId).lean();
  if (!existing) {
    throw new ApiError(404, 'Showtime not found.');
  }
  if (new Date(existing.startTime) <= now) {
    throw new ApiError(400, 'Booking is closed because this showtime has already started.');
  }

  await releaseExpiredHoldsForShowtime(showtimeId, now);

  const seatMap = new Map(existing.seats.map((s) => [s.seatId, s]));
  const missingSeats = seatIds.filter((id) => !seatMap.has(id));
  if (missingSeats.length > 0) {
    throw new ApiError(400, `Invalid seat(s): ${missingSeats.join(', ')}`);
  }

  // Atomically mark requested seats as booked if available or held by this user
  const locked = await Showtime.findOneAndUpdate(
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
        'seats.$[sel].status': 'booked',
        'seats.$[sel].heldBy': null,
        'seats.$[sel].holdExpiresAt': null,
      },
    },
    {
      arrayFilters: [{ 'sel.seatId': { $in: seatIds } }],
      new: true,
    }
  ).lean();

  if (!locked) {
    throw new ApiError(409, 'One or more selected seats were just taken. Please pick different seats.');
  }

  // Compute authoritative pricing strictly on the server
  const bookedSeats = seatIds.map((id) => {
    const s = seatMap.get(id);
    return {
      seatId: s.seatId,
      tier: s.tier,
      price: roundMoney(existing.basePrice * s.priceMultiplier),
    };
  });

  const subtotal = roundMoney(bookedSeats.reduce((sum, s) => sum + s.price, 0));
  const serviceFee = roundMoney(subtotal * env.serviceFeeRate);
  const totalAmount = roundMoney(subtotal + serviceFee);

  let booking;
  try {
    booking = await Booking.create({
      bookingCode: generateBookingCode(),
      user: userId,
      showtime: existing._id,
      movie: existing.movie,
      theater: existing.theater,
      seats: bookedSeats,
      subtotal,
      serviceFee,
      totalAmount,
      status: 'confirmed',
      paymentStatus: 'paid',
      paymentMethod,
    });
  } catch (err) {
    // Compensating rollback so seats are never stranded in 'booked' without a Booking record
    await Showtime.updateOne(
      { _id: showtimeId },
      { $set: { 'seats.$[sel].status': 'available', 'seats.$[sel].booking': null } },
      { arrayFilters: [{ 'sel.seatId': { $in: seatIds } }] }
    );
    throw err;
  }

  await Showtime.updateOne(
    { _id: showtimeId },
    { $set: { 'seats.$[sel].booking': booking._id } },
    { arrayFilters: [{ 'sel.seatId': { $in: seatIds } }] }
  );

  emitSeatsUpdated(showtimeId, buildSeatPatchPayload(locked, seatIds, now));

  const populated = await Booking.findById(booking._id)
    .populate('movie', 'title slug durationMins ageRating accentColor secondaryColor')
    .populate('theater', 'name city address screenName')
    .populate('showtime', 'startTime endTime format language basePrice')
    .lean();

  res.status(201).json({
    success: true,
    message: 'Booking confirmed! Enjoy the show.',
    data: populated,
  });
});

const getMyBookings = asyncHandler(async (req, res) => {
  const bookings = await Booking.find({ user: req.user._id })
    .populate('movie', 'title slug durationMins ageRating accentColor secondaryColor')
    .populate('theater', 'name city address screenName')
    .populate('showtime', 'startTime endTime format language basePrice')
    .sort({ createdAt: -1 })
    .lean();

  res.json({
    success: true,
    count: bookings.length,
    data: bookings,
  });
});

const getAllBookings = asyncHandler(async (req, res) => {
  const bookings = await Booking.find()
    .populate('user', 'name email')
    .populate('movie', 'title')
    .populate('theater', 'name screenName')
    .populate('showtime', 'startTime format')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

  res.json({
    success: true,
    count: bookings.length,
    data: bookings,
  });
});

const getBookingById = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id)
    .populate('movie', 'title slug durationMins ageRating accentColor secondaryColor')
    .populate('theater', 'name city address screenName')
    .populate('showtime', 'startTime endTime format language basePrice')
    .lean();

  if (!booking) {
    throw new ApiError(404, 'Booking not found.');
  }

  const isOwner = String(booking.user) === String(req.user._id);
  if (!isOwner && req.user.role !== 'admin') {
    throw new ApiError(403, 'You do not have permission to view this booking.');
  }

  res.json({
    success: true,
    data: booking,
  });
});

const cancelBooking = asyncHandler(async (req, res) => {
  const existing = await Booking.findById(req.params.id).populate('showtime', 'startTime').lean();
  if (!existing) {
    throw new ApiError(404, 'Booking not found.');
  }

  const isOwner = String(existing.user) === String(req.user._id);
  if (!isOwner && req.user.role !== 'admin') {
    throw new ApiError(403, 'You do not have permission to cancel this booking.');
  }
  if (existing.status === 'cancelled') {
    throw new ApiError(400, 'This booking is already cancelled.');
  }

  const cutoffMs = env.cancelCutoffMinutes * 60 * 1000;
  if (existing.showtime && new Date(existing.showtime.startTime).getTime() - Date.now() < cutoffMs) {
    if (req.user.role !== 'admin') {
      throw new ApiError(
        400,
        `Bookings can only be cancelled at least ${env.cancelCutoffMinutes} minutes before showtime.`
      );
    }
  }

  const updatedBooking = await Booking.findOneAndUpdate(
    { _id: existing._id, status: 'confirmed' },
    { $set: { status: 'cancelled', paymentStatus: 'refunded', cancelledAt: new Date() } },
    { new: true }
  ).lean();

  if (!updatedBooking) {
    throw new ApiError(409, 'Booking could not be cancelled (already processed).');
  }

  const seatIds = existing.seats.map((s) => s.seatId);
  const updatedShowtime = await Showtime.findOneAndUpdate(
    { _id: existing.showtime._id || existing.showtime },
    {
      $set: {
        'seats.$[sel].status': 'available',
        'seats.$[sel].heldBy': null,
        'seats.$[sel].holdExpiresAt': null,
        'seats.$[sel].booking': null,
      },
    },
    {
      arrayFilters: [{ 'sel.seatId': { $in: seatIds } }],
      new: true,
    }
  ).lean();

  if (updatedShowtime) {
    emitSeatsUpdated(
      updatedShowtime._id,
      buildSeatPatchPayload(updatedShowtime, seatIds, new Date())
    );
  }

  res.json({
    success: true,
    message: 'Booking cancelled and seats released. Refund initiated.',
    data: updatedBooking,
  });
});

module.exports = {
  createBooking,
  getMyBookings,
  getAllBookings,
  getBookingById,
  cancelBooking,
};
