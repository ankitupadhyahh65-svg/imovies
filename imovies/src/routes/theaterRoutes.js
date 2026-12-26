'use strict';

const express = require('express');
const theaterController = require('../controllers/theaterController');
const { protect, requireAdmin } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { theaterSchema } = require('../validators/schemas');

const router = express.Router();

router.get('/', theaterController.listTheaters);
router.post('/', protect, requireAdmin, validate(theaterSchema), theaterController.createTheater);
router.delete('/:id', protect, requireAdmin, theaterController.deleteTheater);

module.exports = router;
