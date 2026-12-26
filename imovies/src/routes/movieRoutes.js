'use strict';

const express = require('express');
const movieController = require('../controllers/movieController');
const { protect, requireAdmin } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { movieSchema, movieUpdateSchema } = require('../validators/schemas');

const router = express.Router();

router.get('/', movieController.listMovies);
router.get('/:id', movieController.getMovieById);
router.post('/', protect, requireAdmin, validate(movieSchema), movieController.createMovie);
router.put('/:id', protect, requireAdmin, validate(movieUpdateSchema), movieController.updateMovie);
router.delete('/:id', protect, requireAdmin, movieController.deleteMovie);

module.exports = router;
