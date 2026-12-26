/* global window */
(function initApi() {
  async function request(path, options = {}) {
    const config = {
      method: options.method || 'GET',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    };

    if (options.body !== undefined) {
      config.body = JSON.stringify(options.body);
    }

    const res = await fetch(path, config);
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      const error = new Error(data.message || `Request failed (${res.status})`);
      error.status = res.status;
      error.details = data.details;
      throw error;
    }

    return data;
  }

  window.IMoviesAPI = {
    getHealth: () => request('/api/health'),

    // Auth
    register: (payload) => request('/api/auth/register', { method: 'POST', body: payload }),
    login: (payload) => request('/api/auth/login', { method: 'POST', body: payload }),
    logout: () => request('/api/auth/logout', { method: 'POST' }),
    me: () => request('/api/auth/me'),

    // Movies
    listMovies: (params = {}) => {
      const qs = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') qs.set(k, v);
      });
      const query = qs.toString();
      return request(`/api/movies${query ? `?${query}` : ''}`);
    },
    getMovie: (id, date) => request(`/api/movies/${encodeURIComponent(id)}${date ? `?date=${encodeURIComponent(date)}` : ''}`),
    createMovie: (payload) => request('/api/movies', { method: 'POST', body: payload }),
    deleteMovie: (id) => request(`/api/movies/${encodeURIComponent(id)}`, { method: 'DELETE' }),

    // Theaters
    listTheaters: () => request('/api/theaters'),

    // Showtimes
    listShowtimes: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/api/showtimes${qs ? `?${qs}` : ''}`);
    },
    getShowtime: (id) => request(`/api/showtimes/${encodeURIComponent(id)}`),
    createShowtime: (payload) => request('/api/showtimes', { method: 'POST', body: payload }),
    holdSeats: (id, seatIds) => request(`/api/showtimes/${encodeURIComponent(id)}/hold`, { method: 'POST', body: { seatIds } }),
    releaseSeats: (id, seatIds) => request(`/api/showtimes/${encodeURIComponent(id)}/release`, { method: 'POST', body: { seatIds } }),

    // Bookings
    createBooking: (payload) => request('/api/bookings', { method: 'POST', body: payload }),
    getMyBookings: () => request('/api/bookings/me'),
    getAllBookings: () => request('/api/bookings/all'),
    cancelBooking: (id) => request(`/api/bookings/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
  };
})();
