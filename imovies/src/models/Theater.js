'use strict';

const mongoose = require('mongoose');

const theaterSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    city: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    address: {
      type: String,
      required: true,
      trim: true,
    },
    screenName: {
      type: String,
      required: true,
      trim: true,
    },
    rows: {
      type: Number,
      required: true,
      min: 3,
      max: 16,
      default: 8,
    },
    cols: {
      type: Number,
      required: true,
      min: 4,
      max: 20,
      default: 10,
    },
    amenities: {
      type: [String],
      default: [],
    },
    vipRows: {
      type: [String],
      default: ['H'],
    },
    premiumRows: {
      type: [String],
      default: ['E', 'F', 'G'],
    },
  },
  { timestamps: true }
);

theaterSchema.index({ name: 1, screenName: 1 }, { unique: true });

module.exports = mongoose.model('Theater', theaterSchema);
