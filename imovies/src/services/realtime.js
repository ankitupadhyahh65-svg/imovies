'use strict';

let ioInstance = null;

function initRealtime(io) {
  ioInstance = io;

  io.on('connection', (socket) => {
    socket.on('showtime:join', (showtimeId) => {
      if (typeof showtimeId === 'string' && /^[0-9a-fA-F]{24}$/.test(showtimeId)) {
        socket.join(`showtime:${showtimeId}`);
      }
    });

    socket.on('showtime:leave', (showtimeId) => {
      if (typeof showtimeId === 'string' && /^[0-9a-fA-F]{24}$/.test(showtimeId)) {
        socket.leave(`showtime:${showtimeId}`);
      }
    });
  });

  return ioInstance;
}

function emitSeatsUpdated(showtimeId, payload) {
  if (!ioInstance) return;
  ioInstance.to(`showtime:${showtimeId}`).emit('seats:updated', {
    showtimeId: String(showtimeId),
    updatedAt: new Date().toISOString(),
    ...payload,
  });
}

function emitCatalogUpdated(payload = {}) {
  if (!ioInstance) return;
  ioInstance.emit('catalog:updated', {
    updatedAt: new Date().toISOString(),
    ...payload,
  });
}

module.exports = {
  initRealtime,
  emitSeatsUpdated,
  emitCatalogUpdated,
};
