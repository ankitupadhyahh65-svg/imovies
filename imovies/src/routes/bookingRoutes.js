'use strict';

const express = require('express');
const bookingController = require('../controllers/bookingController');
const { protect, requireAdmin } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { createBookingSchema } = require('../validators/schemas');

const router = express.Router();

router.use(protect);

router.post('/', validate(createBookingSchema), bookingController.createBooking);
router.get('/me', bookingController.getMyBookings);
router.get('/all', requireAdmin, bookingController.getAllBookings);
router.get('/:id', bookingController.getBookingById);
router.post('/:id/cancel', bookingController.cancelBooking);

module.exports = router;
