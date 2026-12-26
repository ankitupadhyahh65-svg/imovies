'use strict';

const Movie = require('../models/Movie');
const Showtime = require('../models/Showtime');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { slugify, escapeRegex, computeSeatAvailability } = require('../utils/helpers');
const { emitCatalogUpdated } = require('../services/realtime');

const listMovies = asyncHandler(async (req, res) => {
  const { search, genre, status, language, sort = 'featured' } = req.query;
  const filter = {};

  if (status && ['now_showing', 'coming_soon', 'archived'].includes(status)) {
    filter.status = status;
  } else {
    filter.status = { $ne: 'archived' };
  }

  if (genre) {
    filter.genres = { $regex: new RegExp(`^${escapeRegex(genre)}$`, 'i') };
  }

  if (language) {
    filter.language = { $regex: new RegExp(escapeRegex(language), 'i') };
  }

  if (search) {
    const safe = escapeRegex(search.trim());
    filter.$or = [
      { title: { $regex: safe, $options: 'i' } },
      { director: { $regex: safe, $options: 'i' } },
      { cast: { $regex: safe, $options: 'i' } },
      { genres: { $regex: safe, $options: 'i' } },
    ];
  }

  const sortMap = {
    featured: { featured: -1, rating: -1, releaseDate: -1 },
    rating: { rating: -1, releaseDate: -1 },
    newest: { releaseDate: -1 },
    title: { title: 1 },
  };

  const movies = await Movie.find(filter)
    .sort(sortMap[sort] || sortMap.featured)
    .lean();

  // Compute upcoming showtime counts for each movie
  const now = new Date();
  const counts = await Showtime.aggregate([
    { $match: { startTime: { $gt: now } } },
    { $group: { _id: '$movie', showtimeCount: { $sum: 1 }, nextShowtime: { $min: '$startTime' }, minPrice: { $min: '$basePrice' } } },
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id), c]));

  const data = movies.map((m) => {
    const meta = countMap.get(String(m._id));
    return {
      ...m,
      showtimeCount: meta ? meta.showtimeCount : 0,
      nextShowtime: meta ? meta.nextShowtime : null,
      startingPrice: meta ? meta.minPrice : null,
    };
  });

  // Return distinct genres for filter UI
  const allGenres = await Movie.distinct('genres', { status: { $ne: 'archived' } });

  res.json({
    success: true,
    count: data.length,
    genres: allGenres.sort(),
    data,
  });
});

const getMovieById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const isObjectId = /^[0-9a-fA-F]{24}$/.test(id);
  const movie = isObjectId
    ? await Movie.findById(id).lean()
    : await Movie.findOne({ slug: id.toLowerCase() }).lean();

  if (!movie) {
    throw new ApiError(404, 'Movie not found.');
  }

  const now = new Date();
  const query = { movie: movie._id, startTime: { $gt: now } };
  if (req.query.date) {
    const start = new Date(`${req.query.date}T00:00:00.000`);
    const end = new Date(`${req.query.date}T23:59:59.999`);
    if (!Number.isNaN(start.getTime())) {
      query.startTime = { $gte: start > now ? start : now, $lte: end };
    }
  }

  const showtimes = await Showtime.find(query)
    .populate('theater', 'name city address screenName amenities')
    .sort({ startTime: 1 })
    .lean();

  const formattedShowtimes = showtimes.map((st) => ({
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
    data: {
      movie,
      showtimes: formattedShowtimes,
    },
  });
});

const createMovie = asyncHandler(async (req, res) => {
  const baseSlug = slugify(req.body.title);
  let slug = baseSlug;
  let suffix = 1;
  while (await Movie.exists({ slug })) {
    suffix += 1;
    slug = `${baseSlug}-${suffix}`;
  }

  const movie = await Movie.create({ ...req.body, slug });
  emitCatalogUpdated({ type: 'movie_created', movieId: String(movie._id) });

  res.status(201).json({
    success: true,
    message: 'Movie added successfully.',
    data: movie,
  });
});

const updateMovie = asyncHandler(async (req, res) => {
  const movie = await Movie.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  });
  if (!movie) {
    throw new ApiError(404, 'Movie not found.');
  }
  emitCatalogUpdated({ type: 'movie_updated', movieId: String(movie._id) });

  res.json({
    success: true,
    message: 'Movie updated successfully.',
    data: movie,
  });
});

const deleteMovie = asyncHandler(async (req, res) => {
  const movie = await Movie.findByIdAndDelete(req.params.id);
  if (!movie) {
    throw new ApiError(404, 'Movie not found.');
  }
  await Showtime.deleteMany({ movie: movie._id });
  emitCatalogUpdated({ type: 'movie_deleted', movieId: String(movie._id) });

  res.json({
    success: true,
    message: 'Movie and its scheduled showtimes were removed.',
  });
});

module.exports = {
  listMovies,
  getMovieById,
  createMovie,
  updateMovie,
  deleteMovie,
};
