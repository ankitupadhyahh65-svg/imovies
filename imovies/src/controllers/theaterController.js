'use strict';

const Theater = require('../models/Theater');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');

const listTheaters = asyncHandler(async (req, res) => {
  const theaters = await Theater.find().sort({ name: 1, screenName: 1 }).lean();
  res.json({
    success: true,
    count: theaters.length,
    data: theaters,
  });
});

const createTheater = asyncHandler(async (req, res) => {
  const data = { ...req.body };
  if (!data.vipRows) {
    const lastRow = String.fromCharCode(65 + data.rows - 1);
    data.vipRows = [lastRow];
  }
  if (!data.premiumRows) {
    const premium = [];
    for (let i = Math.max(1, data.rows - 3); i < data.rows - 1; i += 1) {
      premium.push(String.fromCharCode(65 + i));
    }
    data.premiumRows = premium;
  }

  const theater = await Theater.create(data);
  res.status(201).json({
    success: true,
    message: 'Theater screen created.',
    data: theater,
  });
});

const deleteTheater = asyncHandler(async (req, res) => {
  const theater = await Theater.findByIdAndDelete(req.params.id);
  if (!theater) {
    throw new ApiError(404, 'Theater not found.');
  }
  res.json({
    success: true,
    message: 'Theater screen deleted.',
  });
});

module.exports = {
  listTheaters,
  createTheater,
  deleteTheater,
};
