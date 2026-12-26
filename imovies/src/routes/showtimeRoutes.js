'use strict';

const express = require('express');
const showtimeController = require('../controllers/showtimeController');
const { protect, optionalAuth, requireAdmin } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { showtimeSchema, seatIdsSchema } = require('../validators/schemas');

const router = express.Router();

router.get('/', showtimeController.listShowtimes);
router.get('/:id', optionalAuth, showtimeController.getShowtimeDetails);
router.post('/', protect, requireAdmin, validate(showtimeSchema), showtimeController.createShowtime);
router.delete('/:id', protect, requireAdmin, showtimeController.deleteShowtime);
router.post('/:id/hold', protect, validate(seatIdsSchema), showtimeController.holdShowtimeSeats);
router.post('/:id/release', protect, validate(seatIdsSchema), showtimeController.releaseShowtimeSeats);

module.exports = router;
