/* global window, io */
(function initSocket() {
  let socket = null;
  let currentRoom = null;
  const listeners = {
    status: [],
    seatsUpdated: [],
    catalogUpdated: [],
  };

  function emitLocal(type, payload) {
    (listeners[type] || []).forEach((fn) => fn(payload));
  }

  function connect() {
    if (socket || typeof io !== 'function') return;

    socket = io({
      withCredentials: true,
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => {
      emitLocal('status', 'connected');
      if (currentRoom) {
        socket.emit('showtime:join', currentRoom);
      }
    });

    socket.on('disconnect', () => {
      emitLocal('status', 'disconnected');
    });

    socket.on('connect_error', () => {
      emitLocal('status', 'disconnected');
    });

    socket.on('seats:updated', (payload) => {
      emitLocal('seatsUpdated', payload);
    });

    socket.on('catalog:updated', (payload) => {
      emitLocal('catalogUpdated', payload);
    });
  }

  function joinShowtime(showtimeId) {
    if (currentRoom && currentRoom !== showtimeId && socket) {
      socket.emit('showtime:leave', currentRoom);
    }
    currentRoom = showtimeId || null;
    if (socket && socket.connected && currentRoom) {
      socket.emit('showtime:join', currentRoom);
    }
  }

  function leaveShowtime() {
    if (currentRoom && socket) {
      socket.emit('showtime:leave', currentRoom);
    }
    currentRoom = null;
  }

  function on(type, fn) {
    if (listeners[type]) listeners[type].push(fn);
  }

  window.IMoviesSocket = {
    connect,
    joinShowtime,
    leaveShowtime,
    on,
  };
})();
