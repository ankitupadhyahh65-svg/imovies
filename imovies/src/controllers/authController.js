'use strict';

const User = require('../models/User');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { signToken, setAuthCookie, clearAuthCookie } = require('../middleware/auth');

const register = asyncHandler(async (req, res) => {
  const { name, email, password, favoriteGenres } = req.body;
  const normalizedEmail = email.toLowerCase();

  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists.');
  }

  const passwordHash = await User.hashPassword(password);
  const user = await User.create({
    name,
    email: normalizedEmail,
    passwordHash,
    favoriteGenres: favoriteGenres || [],
  });

  const token = signToken(user);
  setAuthCookie(res, token);

  res.status(201).json({
    success: true,
    message: 'Account created successfully.',
    data: {
      user: user.toSafeJSON(),
      token,
    },
  });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');

  if (!user || !(await user.comparePassword(password))) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  const token = signToken(user);
  setAuthCookie(res, token);

  res.json({
    success: true,
    message: 'Signed in successfully.',
    data: {
      user: user.toSafeJSON(),
      token,
    },
  });
});

const logout = asyncHandler(async (req, res) => {
  clearAuthCookie(res);
  res.json({
    success: true,
    message: 'Signed out successfully.',
  });
});

const me = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    data: { user: req.user.toSafeJSON() },
  });
});

const updateProfile = asyncHandler(async (req, res) => {
  const { name, favoriteGenres } = req.body;
  if (name !== undefined) req.user.name = name;
  if (favoriteGenres !== undefined) req.user.favoriteGenres = favoriteGenres;
  await req.user.save();

  res.json({
    success: true,
    message: 'Profile updated.',
    data: { user: req.user.toSafeJSON() },
  });
});

module.exports = {
  register,
  login,
  logout,
  me,
  updateProfile,
};
