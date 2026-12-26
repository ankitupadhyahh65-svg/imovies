'use strict';

const Showtime = require('../models/Showtime');
const Movie = require('../models/Movie');
const Theater = require('../models/Theater');
const env = require('../config/env');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { buildSeatMap, serializeSeat, computeSeatAvailability } = require('../utils/helpers');
const { releaseExpiredHoldsForShowtime, holdSeats, releaseSeats } = require('../services/seatService');
const { emitCatalogUpdated } = require('../services/realtime');

const listShowtimes = asyncHandler(async (req, res) => {
  const { movieId, theaterId, date } = req.query;
  const now = new Date();
  const filter = { startTime: { $gt: now } };

  if (movieId) filter.movie = movieId;
  if (theaterId) filter.theater = theaterId;
  if (date) {
    const start = new Date(`${date}T00:00:00.000`);
    const end = new Date(`${date}T23:59:59.999`);
    if (!Number.isNaN(start.getTime())) {
      filter.startTime = { $gte: start > now ? start : now, $lte: end };
    }
  }

  const showtimes = await Showtime.find(filter)
    .populate('movie', 'title slug durationMins ageRating accentColor secondaryColor language posterUrl')
    .populate('theater', 'name city address screenName amenities')
    .sort({ startTime: 1 })
    .lean();

  const data = showtimes.map((st) => ({
    _id: st._id,
    movie: st.movie,
    theater: st.theater,
    startTime: st.startTime,
    endTime: st.endTime,
    language: st.language,
    format: st.format,
    basePrice: st.basePrice,
    availability: computeSeatAvailability(st.seats, now),
  }));

  res.json({
    success: true,
    count: data.length,
    data,
  });
});

const getShowtimeDetails = asyncHandler(async (req, res) => {
  const now = new Date();
  await releaseExpiredHoldsForShowtime(req.params.id, now);

  const showtime = await Showtime.findById(req.params.id)
    .populate('movie', 'title slug tagline durationMins ageRating genres rating accentColor secondaryColor posterUrl')
    .populate('theater', 'name city address screenName rows cols amenities')
    .lean();

  if (!showtime) {
    throw new ApiError(404, 'Showtime not found.');
  }

  const currentUserId = req.user ? req.user._id : null;
  const seats = showtime.seats.map((seat) => serializeSeat(seat, currentUserId, showtime.basePrice, now));

  res.json({
    success: true,
    data: {
      _id: showtime._id,
      movie: showtime.movie,
      theater: showtime.theater,
      startTime: showtime.startTime,
      endTime: showtime.endTime,
      language: showtime.language,
      format: showtime.format,
      basePrice: showtime.basePrice,
      holdMinutes: env.seatHoldMinutes,
      maxSeatsPerBooking: env.maxSeatsPerBooking,
      serviceFeeRate: env.serviceFeeRate,
      availability: computeSeatAvailability(showtime.seats, now),
      seats,
    },
  });
});

const createShowtime = asyncHandler(async (req, res) => {
  const { movieId, theaterId, startTime, language, format, basePrice } = req.body;
  const [movie, theater] = await Promise.all([
    Movie.findById(movieId).lean(),
    Theater.findById(theaterId).lean(),
  ]);

  if (!movie) throw new ApiError(404, 'Selected movie not found.');
  if (!theater) throw new ApiError(404, 'Selected theater screen not found.');

  const start = new Date(startTime);
  if (start <= new Date()) {
    throw new ApiError(400, 'Showtime start time must be in the future.');
  }
  const end = new Date(start.getTime() + (movie.durationMins + 20) * 60 * 1000);

  const overlap = await Showtime.exists({
    theater: theater._id,
    startTime: { $lt: end },
    endTime: { $gt: start },
  });
  if (overlap) {
    throw new ApiError(409, 'This screen already has a showtime scheduled during that time slot.');
  }

  const showtime = await Showtime.create({
    movie: movie._id,
    theater: theater._id,
    startTime: start,
    endTime: end,
    language: language || movie.language,
    format,
    basePrice,
    seats: buildSeatMap(theater),
  });

  emitCatalogUpdated({ type: 'showtime_created', showtimeId: String(showtime._id) });

  res.status(201).json({
    success: true,
    message: 'Showtime scheduled successfully.',
    data: {
      _id: showtime._id,
      movie: movie._id,
      theater: theater._id,
      startTime: showtime.startTime,
      endTime: showtime.endTime,
      format: showtime.format,
      language: showtime.language,
      basePrice: showtime.basePrice,
      totalSeats: showtime.seats.length,
    },
  });
});

const deleteShowtime = asyncHandler(async (req, res) => {
  const showtime = await Showtime.findByIdAndDelete(req.params.id);
  if (!showtime) {
    throw new ApiError(404, 'Showtime not found.');
  }
  emitCatalogUpdated({ type: 'showtime_deleted', showtimeId: String(showtime._id) });

  res.json({
    success: true,
    message: 'Showtime removed.',
  });
});

const holdShowtimeSeats = asyncHandler(async (req, res) => {
  const result = await holdSeats(req.params.id, req.body.seatIds, req.user._id);
  res.json({
    success: true,
    message: `Seats held for ${result.holdMinutes} minutes.`,
    data: result,
  });
});

const releaseShowtimeSeats = asyncHandler(async (req, res) => {
  const result = await releaseSeats(
    req.params.id,
    req.body.seatIds,
    req.user._id,
    req.user.role === 'admin'
  );
  res.json({
    success: true,
    message: 'Seats released.',
    data: result,
  });
});

module.exports = {
  listShowtimes,
  getShowtimeDetails,
  createShowtime,
  deleteShowtime,
  holdShowtimeSeats,
  releaseShowtimeSeats,
};
