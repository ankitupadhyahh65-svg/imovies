'use strict';

const mongoose = require('mongoose');
const env = require('./env');

mongoose.set('strictQuery', true);

async function connectDB() {
  const conn = await mongoose.connect(env.mongodbUri, {
    serverSelectionTimeoutMS: 8000,
  });
  console.log(`[db] Connected to MongoDB: ${conn.connection.host}/${conn.connection.name}`);
  return conn;
}

async function disconnectDB() {
  await mongoose.connection.close();
  console.log('[db] Disconnected from MongoDB');
}

module.exports = { connectDB, disconnectDB };
