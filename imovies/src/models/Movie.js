'use strict';

const mongoose = require('mongoose');

const movieSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    tagline: {
      type: String,
      default: '',
      maxlength: 180,
    },
    synopsis: {
      type: String,
      required: true,
      maxlength: 2000,
    },
    genres: {
      type: [String],
      required: true,
      index: true,
    },
    language: {
      type: String,
      default: 'English',
      trim: true,
    },
    ageRating: {
      type: String,
      enum: ['G', 'PG', 'PG-13', 'R', 'NC-17', 'U', 'UA'],
      default: 'PG-13',
    },
    durationMins: {
      type: Number,
      required: true,
      min: 30,
      max: 400,
    },
    rating: {
      type: Number,
      default: 0,
      min: 0,
      max: 10,
    },
    releaseDate: {
      type: Date,
      required: true,
    },
    director: {
      type: String,
      default: '',
      trim: true,
    },
    cast: {
      type: [String],
      default: [],
    },
    accentColor: {
      type: String,
      default: '#f59e0b',
    },
    secondaryColor: {
      type: String,
      default: '#1e293b',
    },
    posterUrl: {
      type: String,
      default: '',
    },
    trailerUrl: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['now_showing', 'coming_soon', 'archived'],
      default: 'now_showing',
      index: true,
    },
    featured: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

movieSchema.index({ title: 'text', synopsis: 'text', director: 'text' });

module.exports = mongoose.model('Movie', movieSchema);
