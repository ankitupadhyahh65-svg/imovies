'use strict';

const mongoose = require('mongoose');

const seatSchema = new mongoose.Schema(
  {
    seatId: { type: String, required: true },
    row: { type: String, required: true },
    number: { type: Number, required: true },
    tier: {
      type: String,
      enum: ['standard', 'premium', 'vip'],
      default: 'standard',
    },
    priceMultiplier: {
      type: Number,
      default: 1,
    },
    status: {
      type: String,
      enum: ['available', 'held', 'booked'],
      default: 'available',
    },
    heldBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    holdExpiresAt: {
      type: Date,
      default: null,
    },
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      default: null,
    },
  },
  { _id: false }
);

const showtimeSchema = new mongoose.Schema(
  {
    movie: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Movie',
      required: true,
      index: true,
    },
    theater: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Theater',
      required: true,
      index: true,
    },
    startTime: {
      type: Date,
      required: true,
      index: true,
    },
    endTime: {
      type: Date,
      required: true,
    },
    language: {
      type: String,
      default: 'English',
    },
    format: {
      type: String,
      enum: ['2D', '3D', 'IMAX', 'Dolby Atmos'],
      default: '2D',
    },
    basePrice: {
      type: Number,
      required: true,
      min: 1,
    },
    seats: {
      type: [seatSchema],
      default: [],
    },
  },
  { timestamps: true }
);

showtimeSchema.index({ movie: 1, startTime: 1 });
showtimeSchema.index({ theater: 1, startTime: 1 });
showtimeSchema.index({ 'seats.status': 1, 'seats.holdExpiresAt': 1 });

module.exports = mongoose.model('Showtime', showtimeSchema);
