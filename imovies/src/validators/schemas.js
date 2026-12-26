'use strict';

const { z } = require('zod');

const objectIdString = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier format');
const seatIdString = z.string().trim().toUpperCase().regex(/^[A-P]([1-9]|1[0-9]|20)$/, 'Invalid seat ID');

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Please provide a valid email address').max(120),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72)
    .regex(/[A-Za-z]/, 'Password must include at least one letter')
    .regex(/\d/, 'Password must include at least one number'),
  favoriteGenres: z.array(z.string().trim().min(1).max(30)).max(8).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  favoriteGenres: z.array(z.string().trim().min(1).max(30)).max(8).optional(),
});

const movieSchema = z.object({
  title: z.string().trim().min(1).max(140),
  tagline: z.string().trim().max(180).optional().default(''),
  synopsis: z.string().trim().min(10).max(2000),
  genres: z.array(z.string().trim().min(1).max(30)).min(1),
  language: z.string().trim().min(1).max(40).optional().default('English'),
  ageRating: z.enum(['G', 'PG', 'PG-13', 'R', 'NC-17', 'U', 'UA']).optional().default('PG-13'),
  durationMins: z.coerce.number().int().min(30).max(400),
  rating: z.coerce.number().min(0).max(10).optional().default(0),
  releaseDate: z.coerce.date(),
  director: z.string().trim().max(100).optional().default(''),
  cast: z.array(z.string().trim().min(1).max(80)).max(15).optional().default([]),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().default('#f59e0b'),
  secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().default('#1e293b'),
  posterUrl: z.string().trim().url().or(z.literal('')).optional().default(''),
  trailerUrl: z.string().trim().url().or(z.literal('')).optional().default(''),
  status: z.enum(['now_showing', 'coming_soon', 'archived']).optional().default('now_showing'),
  featured: z.boolean().optional().default(false),
});

const movieUpdateSchema = movieSchema.partial();

const theaterSchema = z.object({
  name: z.string().trim().min(2).max(120),
  city: z.string().trim().min(2).max(80),
  address: z.string().trim().min(4).max(200),
  screenName: z.string().trim().min(2).max(80),
  rows: z.coerce.number().int().min(3).max(16).default(8),
  cols: z.coerce.number().int().min(4).max(20).default(10),
  amenities: z.array(z.string().trim().min(1).max(50)).max(10).optional().default([]),
  premiumRows: z.array(z.string().trim().toUpperCase()).optional(),
  vipRows: z.array(z.string().trim().toUpperCase()).optional(),
});

const showtimeSchema = z.object({
  movieId: objectIdString,
  theaterId: objectIdString,
  startTime: z.coerce.date(),
  language: z.string().trim().min(1).max(40).optional().default('English'),
  format: z.enum(['2D', '3D', 'IMAX', 'Dolby Atmos']).optional().default('2D'),
  basePrice: z.coerce.number().min(1).max(500),
});

const seatIdsSchema = z.object({
  seatIds: z
    .array(seatIdString)
    .min(1, 'Select at least one seat')
    .max(8, 'You can select up to 8 seats at a time')
    .transform((ids) => Array.from(new Set(ids))),
});

const createBookingSchema = z.object({
  showtimeId: objectIdString,
  seatIds: z
    .array(seatIdString)
    .min(1, 'Select at least one seat')
    .max(8, 'You can book up to 8 seats per reservation')
    .transform((ids) => Array.from(new Set(ids))),
  paymentMethod: z.enum(['card', 'upi', 'wallet']).optional().default('card'),
});

module.exports = {
  registerSchema,
  loginSchema,
  updateProfileSchema,
  movieSchema,
  movieUpdateSchema,
  theaterSchema,
  showtimeSchema,
  seatIdsSchema,
  createBookingSchema,
};
