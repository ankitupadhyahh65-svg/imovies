'use strict';

const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const { ApiError } = require('./errorHandler');

function extractToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.cookies && req.cookies.imovies_token) {
    return req.cookies.imovies_token;
  }
  return null;
}

function setAuthCookie(res, token) {
  res.cookie('imovies_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProd,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

function clearAuthCookie(res) {
  res.clearCookie('imovies_token', {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProd,
    path: '/',
  });
}

function signToken(user) {
  return jwt.sign({ sub: String(user._id), role: user.role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

async function resolveUser(req) {
  const token = extractToken(req);
  if (!token) return null;
  const payload = jwt.verify(token, env.jwtSecret);
  const user = await User.findById(payload.sub);
  return user || null;
}

async function protect(req, res, next) {
  try {
    const user = await resolveUser(req);
    if (!user) {
      return next(new ApiError(401, 'Authentication required. Please sign in to continue.'));
    }
    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}

async function optionalAuth(req, res, next) {
  try {
    req.user = await resolveUser(req);
  } catch (_) {
    req.user = null;
  }
  return next();
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return next(new ApiError(403, 'Administrator access is required for this action.'));
  }
  return next();
}

module.exports = {
  signToken,
  setAuthCookie,
  clearAuthCookie,
  protect,
  optionalAuth,
  requireAdmin,
};
