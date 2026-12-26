/* global window, document, IMoviesAPI, IMoviesSocket */
(function initApp() {
  const appEl = document.getElementById('app');
  const authControlsEl = document.getElementById('authControls');
  const adminNavLink = document.getElementById('adminNavLink');
  const liveIndicator = document.getElementById('liveIndicator');
  const authModal = document.getElementById('authModal');
  const authForm = document.getElementById('authForm');
  const authError = document.getElementById('authError');
  const ticketModal = document.getElementById('ticketModal');
  const ticketModalBody = document.getElementById('ticketModalBody');
  const toastContainer = document.getElementById('toastContainer');

  const state = {
    user: null,
    authMode: 'login',
    movies: [],
    genres: [],
    search: '',
    genre: '',
    sort: 'featured',
    selectedDate: toDateKey(new Date()),
    currentShowtime: null,
    selectedSeats: new Set(),
    holdExpiresAt: null,
    holdTimerId: null,
    paymentMethod: 'card',
  };

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function toDateKey(date) {
    const d = new Date(date);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function formatMoney(amount) {
    return `$${Number(amount || 0).toFixed(2)}`;
  }

  function formatTime(dateStr) {
    return new Date(dateStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  function formatDate(dateStr) {
    return new Date(dateStr).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  }

  function formatDuration(mins) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${m}m`;
  }

  function showToast(message, type = 'info') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    toastContainer.appendChild(el);
    window.setTimeout(() => {
      el.remove();
    }, 3600);
  }

  function posterHtml(movie, options = {}) {
    const accent = escapeHtml(movie.accentColor || '#f59e0b');
    const secondary = escapeHtml(movie.secondaryColor || '#111827');
    const hasImg = Boolean(movie.posterUrl);
    const showRating = options.showRating !== false && movie.rating > 0;
    const badge = options.badge || movie.ageRating || 'PG-13';

    return `
      <div class="poster-art" style="background: linear-gradient(145deg, ${secondary}, #070a12);">
        ${hasImg ? `<img src="${escapeHtml(movie.posterUrl)}" alt="${escapeHtml(movie.title)}" loading="lazy" />` : ''}
        <span class="poster-art-orb" style="background: ${accent};"></span>
        <span class="poster-art-lines"></span>
        <span class="poster-art-badge">${escapeHtml(badge)}</span>
        ${showRating ? `<span class="poster-rating">&#9733; ${Number(movie.rating).toFixed(1)}</span>` : ''}
        ${!hasImg ? `
          <div class="poster-art-title">${escapeHtml(movie.title)}</div>
          <div class="poster-art-sub">${escapeHtml((movie.genres || []).slice(0, 2).join(' • '))}</div>
        ` : ''}
      </div>
    `;
  }

  function updateAuthUI() {
    if (state.user) {
      const initial = (state.user.name || 'U').trim().charAt(0).toUpperCase();
      authControlsEl.innerHTML = `
        <div class="user-menu">
          <span class="user-chip">
            <span class="user-avatar">${escapeHtml(initial)}</span>
            <span>${escapeHtml(state.user.name.split(' ')[0])}</span>
          </span>
          <button type="button" class="btn btn-secondary btn-sm" id="logoutBtn">Sign Out</button>
        </div>
      `;
      adminNavLink.classList.toggle('hidden', state.user.role !== 'admin');
      document.getElementById('logoutBtn').addEventListener('click', handleLogout);
    } else {
      authControlsEl.innerHTML = `
        <button type="button" class="btn btn-primary btn-sm" id="openLoginBtn">Sign In</button>
      `;
      adminNavLink.classList.add('hidden');
      document.getElementById('openLoginBtn').addEventListener('click', () => openAuthModal('login'));
    }
  }

  function updateActiveNav(routeKey) {
    document.querySelectorAll('.nav-link').forEach((link) => {
      link.classList.toggle('active', link.dataset.nav === routeKey);
    });
  }

  function openAuthModal(mode = 'login') {
    state.authMode = mode;
    authError.classList.add('hidden');
    authForm.reset();

    const isRegister = mode === 'register';
    document.querySelectorAll('[data-auth-tab]').forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.authTab === mode);
    });
    document.getElementById('authNameGroup').classList.toggle('hidden', !isRegister);
    document.getElementById('authName').required = isRegister;
    document.getElementById('authModalTitle').textContent = isRegister ? 'Create your account' : 'Welcome back';
    document.getElementById('authModalSubtitle').textContent = isRegister
      ? 'Join IMovies for instant reservations and real-time seat holds.'
      : 'Sign in to hold seats and manage your reservations.';
    document.getElementById('authSubmitBtn').textContent = isRegister ? 'Create Account' : 'Sign In';
    document.getElementById('demoHint').classList.toggle('hidden', isRegister);
    authModal.classList.remove('hidden');
  }

  function closeAuthModal() {
    authModal.classList.add('hidden');
  }

  async function handleLogout() {
    try {
      await IMoviesAPI.logout();
      state.user = null;
      state.selectedSeats.clear();
      clearHoldTimer();
      updateAuthUI();
      showToast('Signed out successfully.', 'info');
      renderRoute();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function clearHoldTimer() {
    if (state.holdTimerId) {
      window.clearInterval(state.holdTimerId);
      state.holdTimerId = null;
    }
    state.holdExpiresAt = null;
  }

  function startHoldTimer(expiresAt) {
    clearHoldTimer();
    if (!expiresAt) return;
    state.holdExpiresAt = new Date(expiresAt).getTime();

    const tick = () => {
      const el = document.getElementById('holdCountdown');
      if (!el) return;
      const remainingMs = state.holdExpiresAt - Date.now();
      if (remainingMs <= 0) {
        clearHoldTimer();
        showToast('Your seat hold expired. Refreshing availability.', 'info');
        if (state.currentShowtime) {
          loadShowtimeSeatView(state.currentShowtime._id);
        }
        return;
      }
      const totalSecs = Math.floor(remainingMs / 1000);
      const mins = Math.floor(totalSecs / 60);
      const secs = String(totalSecs % 60).padStart(2, '0');
      el.textContent = `${mins}:${secs}`;
    };

    tick();
    state.holdTimerId = window.setInterval(tick, 1000);
  }

  function showTicketModal(booking) {
    const seatsLabel = (booking.seats || []).map((s) => s.seatId).join(', ');
    ticketModalBody.innerHTML = `
      <div class="ticket-pass">
        <div class="ticket-top">
          <div class="booking-code">${escapeHtml(booking.bookingCode)}</div>
          <h2 id="ticketModalTitle" class="modal-title" style="margin-top:0.25rem;">${escapeHtml(booking.movie?.title || 'Movie Ticket')}</h2>
          <div class="movie-card-meta" style="margin:0;">
            ${escapeHtml(booking.theater?.name || '')} &bull; ${escapeHtml(booking.theater?.screenName || '')}
          </div>
        </div>
        <div class="ticket-body">
          <div class="ticket-grid">
            <div>
              <span class="fact-label">Date</span>
              <span class="fact-value">${booking.showtime ? escapeHtml(formatDate(booking.showtime.startTime)) : '—'}</span>
            </div>
            <div>
              <span class="fact-label">Time</span>
              <span class="fact-value">${booking.showtime ? escapeHtml(formatTime(booking.showtime.startTime)) : '—'}</span>
            </div>
            <div>
              <span class="fact-label">Format</span>
              <span class="fact-value">${escapeHtml(booking.showtime?.format || '2D')}</span>
            </div>
            <div>
              <span class="fact-label">Seats</span>
              <span class="fact-value">${escapeHtml(seatsLabel)}</span>
            </div>
            <div>
              <span class="fact-label">Payment</span>
              <span class="fact-value" style="text-transform:uppercase;">${escapeHtml(booking.paymentMethod)} &bull; ${escapeHtml(booking.paymentStatus)}</span>
            </div>
            <div>
              <span class="fact-label">Total Paid</span>
              <span class="fact-value" style="color:var(--accent-hover);">${formatMoney(booking.totalAmount)}</span>
            </div>
          </div>
          <div class="ticket-barcode" aria-hidden="true"></div>
          <button type="button" class="btn btn-primary btn-block" id="viewAllBookingsBtn">Go to My Bookings</button>
        </div>
      </div>
    `;
    ticketModal.classList.remove('hidden');
    document.getElementById('viewAllBookingsBtn').addEventListener('click', () => {
      ticketModal.classList.add('hidden');
      window.location.hash = '#/bookings';
    });
  }

  // ---- Views ----

  async function renderCatalog(status = 'now_showing') {
    updateActiveNav(status === 'coming_soon' ? 'coming-soon' : 'home');
    IMoviesSocket.leaveShowtime();
    clearHoldTimer();

    appEl.innerHTML = `<div class="container"><div class="spinner"></div></div>`;

    try {
      const res = await IMoviesAPI.listMovies({
        status,
        search: state.search,
        genre: state.genre,
        sort: state.sort,
      });
      state.movies = res.data || [];
      state.genres = res.genres || [];

      const featured = status === 'now_showing' ? state.movies.find((m) => m.featured) || state.movies[0] : null;
      const showHero = featured && !state.search && !state.genre;

      const heroSection = showHero
        ? `
          <section class="hero">
            <div class="hero-glow" style="background:${escapeHtml(featured.accentColor || '#f59e0b')};"></div>
            <div class="hero-inner">
              <div>
                <div class="hero-badge">Featured Release</div>
                <h1 class="hero-title">${escapeHtml(featured.title)}</h1>
                ${featured.tagline ? `<p class="hero-tagline">${escapeHtml(featured.tagline)}</p>` : ''}
                <p class="hero-synopsis">${escapeHtml(featured.synopsis)}</p>
                <div class="hero-meta">
                  <span>&#9733; <strong>${Number(featured.rating).toFixed(1)}</strong>/10</span>
                  <span><strong>${escapeHtml(formatDuration(featured.durationMins))}</strong></span>
                  <span><strong>${escapeHtml(featured.ageRating)}</strong></span>
                  <span>${escapeHtml((featured.genres || []).join(', '))}</span>
                </div>
                <div class="hero-actions">
                  <a href="#/movie/${escapeHtml(featured.slug || featured._id)}" class="btn btn-primary btn-lg">Book Tickets</a>
                  <a href="#/movie/${escapeHtml(featured.slug || featured._id)}" class="btn btn-secondary btn-lg">View Showtimes</a>
                </div>
              </div>
              <div class="hero-poster-wrap">
                ${posterHtml(featured, { badge: 'NOW SHOWING' })}
              </div>
            </div>
          </section>
        `
        : '';

      const genreChips = `
        <div class="chip-row">
          <button type="button" class="chip ${!state.genre ? 'active' : ''}" data-genre="">All Genres</button>
          ${state.genres.map((g) => `<button type="button" class="chip ${state.genre === g ? 'active' : ''}" data-genre="${escapeHtml(g)}">${escapeHtml(g)}</button>`).join('')}
        </div>
      `;

      const cardsHtml = state.movies.length
        ? `<div class="movie-grid">
            ${state.movies
              .map(
                (movie) => `
                  <article class="movie-card" data-movie-link="${escapeHtml(movie.slug || movie._id)}">
                    ${posterHtml(movie, { badge: status === 'coming_soon' ? 'SOON' : movie.ageRating })}
                    <div class="movie-card-body">
                      <h3 class="movie-card-title">${escapeHtml(movie.title)}</h3>
                      <div class="movie-card-meta">${escapeHtml(formatDuration(movie.durationMins))} &bull; ${escapeHtml(movie.language)}</div>
                      <div class="movie-card-genres">
                        ${(movie.genres || []).slice(0, 2).map((g) => `<span class="tag">${escapeHtml(g)}</span>`).join('')}
                      </div>
                      <div class="movie-card-footer">
                        ${
                          status === 'coming_soon'
                            ? `<span class="tag tag-accent">Opens ${escapeHtml(formatDate(movie.releaseDate))}</span>`
                            : `<span class="price-tag">${movie.startingPrice ? `From ${formatMoney(movie.startingPrice)}` : 'Check times'}</span>
                               <span>${movie.showtimeCount || 0} shows</span>`
                        }
                      </div>
                    </div>
                  </article>
                `
              )
              .join('')}
          </div>`
        : `<div class="empty-state">
            <h3>No movies matched your filters</h3>
            <p>Try clearing your search term or selecting a different genre.</p>
          </div>`;

      appEl.innerHTML = `
        <div class="container">
          ${heroSection}
          <div class="section-header">
            <div>
              <h2 class="section-title">${status === 'coming_soon' ? 'Coming Soon to IMovies' : 'Now Showing'}</h2>
              <p class="section-subtitle">${state.movies.length} title${state.movies.length === 1 ? '' : 's'} available</p>
            </div>
          </div>

          <div class="toolbar">
            <div class="search-box">
              <span class="search-icon" aria-hidden="true">&#128269;</span>
              <input type="search" id="movieSearchInput" value="${escapeHtml(state.search)}" placeholder="Search titles, directors, cast..." />
            </div>
            <select id="movieSortSelect" class="select-control" aria-label="Sort movies">
              <option value="featured" ${state.sort === 'featured' ? 'selected' : ''}>Sort: Featured</option>
              <option value="rating" ${state.sort === 'rating' ? 'selected' : ''}>Sort: Top Rated</option>
              <option value="newest" ${state.sort === 'newest' ? 'selected' : ''}>Sort: Release Date</option>
              <option value="title" ${state.sort === 'title' ? 'selected' : ''}>Sort: A–Z</option>
            </select>
          </div>

          ${genreChips}
          ${cardsHtml}
        </div>
      `;

      const searchInput = document.getElementById('movieSearchInput');
      let searchDebounce;
      searchInput.addEventListener('input', (e) => {
        window.clearTimeout(searchDebounce);
        searchDebounce = window.setTimeout(() => {
          state.search = e.target.value;
          renderCatalog(status);
        }, 280);
      });

      document.getElementById('movieSortSelect').addEventListener('change', (e) => {
        state.sort = e.target.value;
        renderCatalog(status);
      });

      appEl.querySelectorAll('[data-genre]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.genre = btn.dataset.genre;
          renderCatalog(status);
        });
      });

      appEl.querySelectorAll('[data-movie-link]').forEach((card) => {
        card.addEventListener('click', () => {
          window.location.hash = `#/movie/${card.dataset.movieLink}`;
        });
      });
    } catch (err) {
      appEl.innerHTML = `
        <div class="container">
          <div class="empty-state" style="margin-top:2rem;">
            <h3>Unable to load movies</h3>
            <p>${escapeHtml(err.message)}</p>
          </div>
        </div>
      `;
    }
  }

  async function renderMovieDetail(movieId) {
    updateActiveNav('home');
    IMoviesSocket.leaveShowtime();
    clearHoldTimer();
    appEl.innerHTML = `<div class="container"><div class="spinner"></div></div>`;

    try {
      const res = await IMoviesAPI.getMovie(movieId, state.selectedDate);
      const { movie, showtimes } = res.data;

      // Group showtimes by theater + screen
      const theaterGroups = new Map();
      for (const st of showtimes) {
        const key = st.theater?._id || 'unknown';
        if (!theaterGroups.has(key)) {
          theaterGroups.set(key, { theater: st.theater, slots: [] });
        }
        theaterGroups.get(key).slots.push(st);
      }

      const datePills = Array.from({ length: 5 }, (_, idx) => {
        const d = new Date();
        d.setDate(d.getDate() + idx);
        const key = toDateKey(d);
        const day = idx === 0 ? 'Today' : idx === 1 ? 'Tmrw' : d.toLocaleDateString([], { weekday: 'short' });
        const num = d.toLocaleDateString([], { day: 'numeric', month: 'short' });
        return `
          <button type="button" class="date-pill ${state.selectedDate === key ? 'active' : ''}" data-date="${key}">
            <span class="day">${escapeHtml(day)}</span>
            <span class="num">${escapeHtml(num)}</span>
          </button>
        `;
      }).join('');

      const showtimesHtml = theaterGroups.size
        ? Array.from(theaterGroups.values())
            .map(
              (group) => `
                <div class="theater-card">
                  <div class="theater-head">
                    <div>
                      <h3 class="theater-name">${escapeHtml(group.theater?.name || 'Cinema')}</h3>
                      <p class="theater-sub">${escapeHtml(group.theater?.screenName || '')} &bull; ${escapeHtml(group.theater?.address || '')}</p>
                    </div>
                    <div class="movie-card-genres" style="margin:0;">
                      ${(group.theater?.amenities || []).map((a) => `<span class="tag">${escapeHtml(a)}</span>`).join('')}
                    </div>
                  </div>
                  <div class="slot-grid">
                    ${group.slots
                      .map((slot) => {
                        const avail = slot.availability?.available ?? 0;
                        const statusClass = avail === 0 ? 'full' : avail <= 12 ? 'low' : '';
                        const availText = avail === 0 ? 'Sold out' : `${avail} seats left`;
                        return `
                          <button type="button" class="slot-btn" data-showtime-id="${escapeHtml(slot._id)}" ${avail === 0 ? 'disabled' : ''}>
                            <span class="slot-time">${escapeHtml(formatTime(slot.startTime))}</span>
                            <span class="slot-meta">${escapeHtml(slot.format)} &bull; From ${formatMoney(slot.basePrice)}</span>
                            <span class="slot-avail ${statusClass}">${escapeHtml(availText)}</span>
                          </button>
                        `;
                      })
                      .join('')}
                  </div>
                </div>
              `
            )
            .join('')
        : `<div class="empty-state">
            <h3>${movie.status === 'coming_soon' ? 'Releasing Soon' : 'No showtimes for this date'}</h3>
            <p>${movie.status === 'coming_soon' ? `Scheduled to release on ${escapeHtml(formatDate(movie.releaseDate))}.` : 'Try selecting another date above.'}</p>
          </div>`;

      appEl.innerHTML = `
        <div class="container">
          <button type="button" class="back-link" id="backToMoviesBtn">&larr; Back to movies</button>
          <section class="detail-card">
            ${posterHtml(movie)}
            <div>
              <div class="movie-card-genres">
                ${(movie.genres || []).map((g) => `<span class="tag tag-accent">${escapeHtml(g)}</span>`).join('')}
                <span class="tag">${escapeHtml(movie.ageRating)}</span>
                <span class="tag">${escapeHtml(movie.language)}</span>
              </div>
              <h1 class="detail-title">${escapeHtml(movie.title)}</h1>
              ${movie.tagline ? `<p class="detail-tagline">${escapeHtml(movie.tagline)}</p>` : ''}
              <p class="detail-synopsis">${escapeHtml(movie.synopsis)}</p>
              <div class="detail-facts">
                <div>
                  <span class="fact-label">Duration</span>
                  <span class="fact-value">${escapeHtml(formatDuration(movie.durationMins))}</span>
                </div>
                <div>
                  <span class="fact-label">Rating</span>
                  <span class="fact-value">&#9733; ${Number(movie.rating).toFixed(1)} / 10</span>
                </div>
                <div>
                  <span class="fact-label">Director</span>
                  <span class="fact-value">${escapeHtml(movie.director || 'TBA')}</span>
                </div>
                <div>
                  <span class="fact-label">Release Date</span>
                  <span class="fact-value">${escapeHtml(formatDate(movie.releaseDate))}</span>
                </div>
              </div>
              ${movie.cast && movie.cast.length ? `<p class="movie-card-meta" style="margin-top:1rem;"><strong>Cast:</strong> ${escapeHtml(movie.cast.join(', '))}</p>` : ''}
            </div>
          </section>

          <div class="section-header">
            <div>
              <h2 class="section-title">Select Showtime</h2>
              <p class="section-subtitle">Choose a date and screening to pick live seats</p>
            </div>
          </div>

          <div class="date-strip">${datePills}</div>
          ${showtimesHtml}
        </div>
      `;

      document.getElementById('backToMoviesBtn').addEventListener('click', () => {
        window.location.hash = movie.status === 'coming_soon' ? '#/coming-soon' : '#/';
      });

      appEl.querySelectorAll('[data-date]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.selectedDate = btn.dataset.date;
          renderMovieDetail(movieId);
        });
      });

      appEl.querySelectorAll('[data-showtime-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          window.location.hash = `#/showtime/${btn.dataset.showtimeId}`;
        });
      });
    } catch (err) {
      appEl.innerHTML = `<div class="container"><div class="empty-state" style="margin-top:2rem;"><h3>Movie not found</h3><p>${escapeHtml(err.message)}</p></div></div>`;
    }
  }

  async function loadShowtimeSeatView(showtimeId) {
    updateActiveNav('home');
    appEl.innerHTML = `<div class="container"><div class="spinner"></div></div>`;

    try {
      const res = await IMoviesAPI.getShowtime(showtimeId);
      state.currentShowtime = res.data;
      state.selectedSeats.clear();

      let earliestExpiry = null;
      for (const seat of state.currentShowtime.seats) {
        if (seat.heldByMe && seat.status === 'held') {
          state.selectedSeats.add(seat.seatId);
          if (!earliestExpiry || new Date(seat.holdExpiresAt) < new Date(earliestExpiry)) {
            earliestExpiry = seat.holdExpiresAt;
          }
        }
      }

      IMoviesSocket.joinShowtime(showtimeId);
      renderSeatStage();
      if (earliestExpiry) {
        startHoldTimer(earliestExpiry);
      } else {
        clearHoldTimer();
      }
    } catch (err) {
      appEl.innerHTML = `<div class="container"><div class="empty-state" style="margin-top:2rem;"><h3>Could not load showtime</h3><p>${escapeHtml(err.message)}</p></div></div>`;
    }
  }

  function renderSeatStage() {
    const st = state.currentShowtime;
    if (!st) return;

    const rowsMap = new Map();
    for (const seat of st.seats) {
      if (!rowsMap.has(seat.row)) rowsMap.set(seat.row, []);
      rowsMap.get(seat.row).push(seat);
    }

    const rowKeys = Array.from(rowsMap.keys()).sort();
    const cols = st.theater?.cols || 10;
    const aisleAfter = Math.floor(cols / 2);

    const rowsHtml = rowKeys
      .map((rowLetter) => {
        const seats = rowsMap.get(rowLetter).sort((a, b) => a.number - b.number);
        const cells = seats
          .map((seat, idx) => {
            const isSelected = state.selectedSeats.has(seat.seatId);
            const isBooked = seat.status === 'booked';
            const isHeldOther = seat.status === 'held' && !seat.heldByMe;
            const classes = [
              'seat-btn',
              `tier-${seat.tier}`,
              isBooked ? 'booked' : '',
              isHeldOther ? 'held-other' : '',
              seat.heldByMe ? 'held-me' : '',
              isSelected ? 'selected' : '',
            ]
              .filter(Boolean)
              .join(' ');
            const disabled = isBooked || isHeldOther ? 'disabled' : '';
            const title = `${seat.seatId} • ${seat.tier.toUpperCase()} • ${formatMoney(seat.price)} (${isBooked ? 'Booked' : isHeldOther ? 'Held by another viewer' : 'Available'})`;
            const aisle = idx + 1 === aisleAfter ? `<span class="seat-aisle" aria-hidden="true"></span>` : '';
            return `<button type="button" class="${classes}" data-seat-id="${escapeHtml(seat.seatId)}" title="${escapeHtml(title)}" ${disabled}>${seat.number}</button>${aisle}`;
          })
          .join('');
        return `<div class="seat-row"><span class="row-label">${escapeHtml(rowLetter)}</span>${cells}<span class="row-label">${escapeHtml(rowLetter)}</span></div>`;
      })
      .join('');

    const selectedList = Array.from(state.selectedSeats).sort();
    const seatById = new Map(st.seats.map((s) => [s.seatId, s]));
    const subtotal = selectedList.reduce((sum, id) => sum + (seatById.get(id)?.price || 0), 0);
    const fee = Math.round(subtotal * (st.serviceFeeRate || 0.05) * 100) / 100;
    const total = subtotal + fee;
    const hasMyHold = selectedList.some((id) => seatById.get(id)?.heldByMe);

    appEl.innerHTML = `
      <div class="container">
        <button type="button" class="back-link" id="backToDetailBtn">&larr; Back to ${escapeHtml(st.movie?.title || 'movie')}</button>

        <div class="booking-layout">
          <div class="seat-stage-card">
            <div class="screen-banner">
              <div class="screen-curve"></div>
              <div class="screen-label">Screen This Way &bull; ${escapeHtml(st.format)}</div>
            </div>
            <div class="seat-grid">${rowsHtml}</div>
            <div class="seat-legend">
              <span class="legend-item"><span class="legend-swatch"></span> Standard (${formatMoney(st.basePrice)})</span>
              <span class="legend-item"><span class="legend-swatch premium"></span> Premium (${formatMoney(st.basePrice * 1.25)})</span>
              <span class="legend-item"><span class="legend-swatch vip"></span> VIP (${formatMoney(st.basePrice * 1.6)})</span>
              <span class="legend-item"><span class="legend-swatch selected"></span> Selected / Your Hold</span>
              <span class="legend-item"><span class="legend-swatch held"></span> Held</span>
              <span class="legend-item"><span class="legend-swatch booked"></span> Booked</span>
            </div>
          </div>

          <aside class="summary-card">
            <h2 class="summary-title">${escapeHtml(st.movie?.title || '')}</h2>
            <div class="summary-meta">
              ${escapeHtml(st.theater?.name || '')} &bull; ${escapeHtml(st.theater?.screenName || '')}<br />
              ${escapeHtml(formatDate(st.startTime))} at ${escapeHtml(formatTime(st.startTime))} &bull; ${escapeHtml(st.format)}<br />
              <span style="color:var(--emerald);font-weight:600;">${st.availability?.available ?? 0} of ${st.availability?.total ?? 0} seats available live</span>
            </div>

            ${hasMyHold && state.holdExpiresAt ? `
              <div class="hold-timer">
                <span>Seats reserved for you</span>
                <span id="holdCountdown">--:--</span>
              </div>
            ` : ''}

            <div class="fact-label">Selected Seats (${selectedList.length}/${st.maxSeatsPerBooking || 8})</div>
            <div class="selected-chips">
              ${selectedList.length
                ? selectedList.map((id) => `<span class="tag tag-accent">${escapeHtml(id)}</span>`).join('')
                : `<span class="movie-card-meta" style="margin:0;">Tap any available seat on the map.</span>`}
            </div>

            <div class="summary-row"><span>Tickets subtotal</span><span>${formatMoney(subtotal)}</span></div>
            <div class="summary-row"><span>Service fee (${Math.round((st.serviceFeeRate || 0.05) * 100)}%)</span><span>${formatMoney(fee)}</span></div>
            <div class="summary-row total"><span>Total</span><span>${formatMoney(total)}</span></div>

            <div class="fact-label" style="margin-top:0.85rem;">Payment Method</div>
            <div class="payment-options">
              ${['card', 'upi', 'wallet']
                .map((m) => `<button type="button" class="pay-opt ${state.paymentMethod === m ? 'active' : ''}" data-pay="${m}">${m.toUpperCase()}</button>`)
                .join('')}
            </div>

            <div style="display:grid;gap:0.55rem;">
              <button type="button" class="btn btn-primary btn-block" id="confirmBookingBtn" ${selectedList.length === 0 ? 'disabled' : ''}>
                ${selectedList.length ? `Confirm Booking (${formatMoney(total)})` : 'Select Seats to Continue'}
              </button>
              <button type="button" class="btn btn-secondary btn-block btn-sm" id="holdSeatsBtn" ${selectedList.length === 0 ? 'disabled' : ''}>
                ${hasMyHold ? 'Extend 5-Min Seat Hold' : 'Hold Seats for 5 Min'}
              </button>
              ${hasMyHold ? `<button type="button" class="btn btn-ghost btn-block btn-sm" id="releaseHoldsBtn">Release Held Seats</button>` : ''}
            </div>
          </aside>
        </div>
      </div>
    `;

    document.getElementById('backToDetailBtn').addEventListener('click', () => {
      window.location.hash = `#/movie/${st.movie?.slug || st.movie?._id || ''}`;
    });

    appEl.querySelectorAll('[data-seat-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const seatId = btn.dataset.seatId;
        if (state.selectedSeats.has(seatId)) {
          state.selectedSeats.delete(seatId);
        } else {
          if (state.selectedSeats.size >= (st.maxSeatsPerBooking || 8)) {
            showToast(`Maximum ${st.maxSeatsPerBooking || 8} seats per booking.`, 'info');
            return;
          }
          state.selectedSeats.add(seatId);
        }
        renderSeatStage();
      });
    });

    appEl.querySelectorAll('[data-pay]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.paymentMethod = btn.dataset.pay;
        renderSeatStage();
      });
    });

    document.getElementById('holdSeatsBtn').addEventListener('click', async () => {
      if (!state.user) {
        openAuthModal('login');
        showToast('Please sign in to hold seats.', 'info');
        return;
      }
      try {
        const res = await IMoviesAPI.holdSeats(st._id, Array.from(state.selectedSeats));
        showToast(res.message, 'success');
        st.seats.forEach((s) => {
          if (state.selectedSeats.has(s.seatId)) {
            s.status = 'held';
            s.heldByMe = true;
            s.holdExpiresAt = res.data.holdExpiresAt;
          }
        });
        st.availability = res.data.availability;
        startHoldTimer(res.data.holdExpiresAt);
        renderSeatStage();
      } catch (err) {
        showToast(err.message, 'error');
        loadShowtimeSeatView(st._id);
      }
    });

    const releaseBtn = document.getElementById('releaseHoldsBtn');
    if (releaseBtn) {
      releaseBtn.addEventListener('click', async () => {
        try {
          const heldIds = st.seats.filter((s) => s.heldByMe).map((s) => s.seatId);
          if (!heldIds.length) return;
          await IMoviesAPI.releaseSeats(st._id, heldIds);
          heldIds.forEach((id) => state.selectedSeats.delete(id));
          st.seats.forEach((s) => {
            if (heldIds.includes(s.seatId)) {
              s.status = 'available';
              s.heldByMe = false;
              s.holdExpiresAt = null;
            }
          });
          clearHoldTimer();
          showToast('Held seats released.', 'info');
          renderSeatStage();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }

    document.getElementById('confirmBookingBtn').addEventListener('click', async (e) => {
      if (!state.user) {
        openAuthModal('login');
        showToast('Please sign in to complete your booking.', 'info');
        return;
      }
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = 'Confirming...';
      try {
        const res = await IMoviesAPI.createBooking({
          showtimeId: st._id,
          seatIds: Array.from(state.selectedSeats),
          paymentMethod: state.paymentMethod,
        });
        clearHoldTimer();
        state.selectedSeats.clear();
        showToast('Booking confirmed!', 'success');
        showTicketModal(res.data);
        loadShowtimeSeatView(st._id);
      } catch (err) {
        showToast(err.message, 'error');
        btn.disabled = false;
        loadShowtimeSeatView(st._id);
      }
    });
  }

  async function renderBookings() {
    updateActiveNav('bookings');
    IMoviesSocket.leaveShowtime();
    clearHoldTimer();

    if (!state.user) {
      appEl.innerHTML = `
        <div class="container">
          <div class="empty-state" style="margin-top:2.5rem;">
            <h3>Sign in to view your bookings</h3>
            <p>Track upcoming tickets, download booking codes, or cancel reservations.</p>
            <button type="button" class="btn btn-primary" id="bookingsSignInBtn" style="margin-top:0.8rem;">Sign In</button>
          </div>
        </div>
      `;
      document.getElementById('bookingsSignInBtn').addEventListener('click', () => openAuthModal('login'));
      return;
    }

    appEl.innerHTML = `<div class="container"><div class="spinner"></div></div>`;

    try {
      const res = await IMoviesAPI.getMyBookings();
      const bookings = res.data || [];

      const listHtml = bookings.length
        ? `<div class="booking-list">
            ${bookings
              .map((b) => {
                const isCancelled = b.status === 'cancelled';
                const seatsText = (b.seats || []).map((s) => `${s.seatId} (${s.tier})`).join(', ');
                const canCancel = !isCancelled && b.showtime && new Date(b.showtime.startTime) > new Date(Date.now() + 30 * 60 * 1000);
                return `
                  <article class="booking-card">
                    <div>
                      <span class="booking-code">${escapeHtml(b.bookingCode)}</span>
                      <h3 class="booking-movie">${escapeHtml(b.movie?.title || 'Movie')}</h3>
                      <div class="booking-meta">
                        ${escapeHtml(b.theater?.name || '')} &bull; ${escapeHtml(b.theater?.screenName || '')}<br />
                        ${b.showtime ? `${escapeHtml(formatDate(b.showtime.startTime))} at ${escapeHtml(formatTime(b.showtime.startTime))} &bull; ${escapeHtml(b.showtime.format)}` : ''}<br />
                        Seats: <strong>${escapeHtml(seatsText)}</strong>
                      </div>
                    </div>
                    <div class="booking-actions">
                      <span class="tag ${isCancelled ? 'tag-rose' : 'tag-emerald'}">${isCancelled ? 'CANCELLED • REFUNDED' : 'CONFIRMED'}</span>
                      <strong style="font-size:1.15rem;color:var(--accent-hover);">${formatMoney(b.totalAmount)}</strong>
                      <div style="display:flex;gap:0.45rem;">
                        <button type="button" class="btn btn-secondary btn-sm" data-view-ticket="${escapeHtml(b._id)}">Ticket</button>
                        ${canCancel ? `<button type="button" class="btn btn-danger btn-sm" data-cancel-booking="${escapeHtml(b._id)}">Cancel</button>` : ''}
                      </div>
                    </div>
                  </article>
                `;
              })
              .join('')}
          </div>`
        : `<div class="empty-state">
            <h3>No bookings yet</h3>
            <p>Browse our latest releases and reserve your favorite seats.</p>
            <a href="#/" class="btn btn-primary" style="margin-top:0.8rem;">Explore Movies</a>
          </div>`;

      appEl.innerHTML = `
        <div class="container">
          <div class="section-header">
            <div>
              <h1 class="section-title">My Bookings</h1>
              <p class="section-subtitle">${bookings.length} reservation${bookings.length === 1 ? '' : 's'} for ${escapeHtml(state.user.name)}</p>
            </div>
          </div>
          ${listHtml}
        </div>
      `;

      appEl.querySelectorAll('[data-view-ticket]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const found = bookings.find((b) => b._id === btn.dataset.viewTicket);
          if (found) showTicketModal(found);
        });
      });

      appEl.querySelectorAll('[data-cancel-booking]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (!window.confirm('Cancel this booking and release the seats?')) return;
          try {
            await IMoviesAPI.cancelBooking(btn.dataset.cancelBooking);
            showToast('Booking cancelled and seats released.', 'info');
            renderBookings();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      });
    } catch (err) {
      appEl.innerHTML = `<div class="container"><div class="empty-state" style="margin-top:2rem;"><h3>Failed to load bookings</h3><p>${escapeHtml(err.message)}</p></div></div>`;
    }
  }

  async function renderAdmin() {
    updateActiveNav('admin');
    IMoviesSocket.leaveShowtime();
    clearHoldTimer();

    if (!state.user || state.user.role !== 'admin') {
      appEl.innerHTML = `<div class="container"><div class="empty-state" style="margin-top:2.5rem;"><h3>Admin access required</h3><p>Sign in with an administrator account to manage catalog and showtimes.</p></div></div>`;
      return;
    }

    appEl.innerHTML = `<div class="container"><div class="spinner"></div></div>`;

    try {
      const [moviesRes, theatersRes, bookingsRes] = await Promise.all([
        IMoviesAPI.listMovies({ status: '' }),
        IMoviesAPI.listTheaters(),
        IMoviesAPI.getAllBookings(),
      ]);

      const movies = moviesRes.data || [];
      const theaters = theatersRes.data || [];
      const bookings = bookingsRes.data || [];
      const defaultStart = new Date(Date.now() + 24 * 60 * 60 * 1000);
      defaultStart.setMinutes(0, 0, 0);
      const localISO = new Date(defaultStart.getTime() - defaultStart.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16);

      appEl.innerHTML = `
        <div class="container">
          <div class="section-header">
            <div>
              <h1 class="section-title">Admin Studio</h1>
              <p class="section-subtitle">Manage movies, schedule showtimes, and monitor reservations</p>
            </div>
          </div>

          <div class="admin-grid">
            <div class="panel-card">
              <h2 class="panel-title">Add New Movie</h2>
              <form id="adminMovieForm" class="stack-form">
                <div class="form-group">
                  <label>Title</label>
                  <input name="title" required placeholder="Stellar Drift" />
                </div>
                <div class="form-row-2">
                  <div class="form-group">
                    <label>Genres (comma-separated)</label>
                    <input name="genres" required placeholder="Sci-Fi, Drama" />
                  </div>
                  <div class="form-group">
                    <label>Duration (mins)</label>
                    <input name="durationMins" type="number" min="30" max="400" value="125" required />
                  </div>
                </div>
                <div class="form-row-2">
                  <div class="form-group">
                    <label>Release Date</label>
                    <input name="releaseDate" type="date" value="${toDateKey(new Date())}" required />
                  </div>
                  <div class="form-group">
                    <label>Status</label>
                    <select name="status">
                      <option value="now_showing">Now Showing</option>
                      <option value="coming_soon">Coming Soon</option>
                    </select>
                  </div>
                </div>
                <div class="form-row-2">
                  <div class="form-group">
                    <label>Rating (0–10)</label>
                    <input name="rating" type="number" step="0.1" min="0" max="10" value="8.1" />
                  </div>
                  <div class="form-group">
                    <label>Age Rating</label>
                    <select name="ageRating">
                      <option value="PG-13">PG-13</option>
                      <option value="PG">PG</option>
                      <option value="R">R</option>
                      <option value="G">G</option>
                    </select>
                  </div>
                </div>
                <div class="form-group">
                  <label>Synopsis</label>
                  <textarea name="synopsis" rows="2" required minlength="10" placeholder="Short synopsis describing the movie..."></textarea>
                </div>
                <button type="submit" class="btn btn-primary">Add Movie</button>
              </form>
            </div>

            <div class="panel-card">
              <h2 class="panel-title">Schedule Showtime</h2>
              <form id="adminShowtimeForm" class="stack-form">
                <div class="form-group">
                  <label>Movie</label>
                  <select name="movieId" required>
                    ${movies.map((m) => `<option value="${escapeHtml(m._id)}">${escapeHtml(m.title)}</option>`).join('')}
                  </select>
                </div>
                <div class="form-group">
                  <label>Theater Screen</label>
                  <select name="theaterId" required>
                    ${theaters.map((t) => `<option value="${escapeHtml(t._id)}">${escapeHtml(t.name)} — ${escapeHtml(t.screenName)}</option>`).join('')}
                  </select>
                </div>
                <div class="form-group">
                  <label>Start Date &amp; Time</label>
                  <input name="startTime" type="datetime-local" value="${localISO}" required />
                </div>
                <div class="form-row-2">
                  <div class="form-group">
                    <label>Format</label>
                    <select name="format">
                      <option value="2D">2D</option>
                      <option value="3D">3D</option>
                      <option value="IMAX">IMAX</option>
                      <option value="Dolby Atmos">Dolby Atmos</option>
                    </select>
                  </div>
                  <div class="form-group">
                    <label>Base Price ($)</label>
                    <input name="basePrice" type="number" min="1" step="0.5" value="15" required />
                  </div>
                </div>
                <button type="submit" class="btn btn-primary">Schedule Showtime</button>
              </form>
            </div>
          </div>

          <div class="panel-card">
            <h2 class="panel-title">Recent Reservations (${bookings.length})</h2>
            <div class="data-table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Customer</th>
                    <th>Movie</th>
                    <th>Seats</th>
                    <th>Total</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${bookings.length
                    ? bookings
                        .map(
                          (b) => `
                            <tr>
                              <td><code>${escapeHtml(b.bookingCode)}</code></td>
                              <td>${escapeHtml(b.user?.name || '—')}</td>
                              <td>${escapeHtml(b.movie?.title || '—')}</td>
                              <td>${escapeHtml((b.seats || []).map((s) => s.seatId).join(', '))}</td>
                              <td>${formatMoney(b.totalAmount)}</td>
                              <td><span class="tag ${b.status === 'cancelled' ? 'tag-rose' : 'tag-emerald'}">${escapeHtml(b.status)}</span></td>
                            </tr>
                          `
                        )
                        .join('')
                    : `<tr><td colspan="6" style="color:var(--text-muted);text-align:center;">No bookings recorded yet.</td></tr>`}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;

      document.getElementById('adminMovieForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        try {
          await IMoviesAPI.createMovie({
            title: fd.get('title'),
            genres: String(fd.get('genres')).split(',').map((g) => g.trim()).filter(Boolean),
            durationMins: Number(fd.get('durationMins')),
            releaseDate: fd.get('releaseDate'),
            status: fd.get('status'),
            rating: Number(fd.get('rating')),
            ageRating: fd.get('ageRating'),
            synopsis: fd.get('synopsis'),
          });
          showToast('Movie added to catalog!', 'success');
          renderAdmin();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });

      document.getElementById('adminShowtimeForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        try {
          await IMoviesAPI.createShowtime({
            movieId: fd.get('movieId'),
            theaterId: fd.get('theaterId'),
            startTime: new Date(fd.get('startTime')).toISOString(),
            format: fd.get('format'),
            basePrice: Number(fd.get('basePrice')),
          });
          showToast('Showtime scheduled!', 'success');
          renderAdmin();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    } catch (err) {
      appEl.innerHTML = `<div class="container"><div class="empty-state" style="margin-top:2rem;"><h3>Admin panel error</h3><p>${escapeHtml(err.message)}</p></div></div>`;
    }
  }

  // ---- Router ----

  function renderRoute() {
    const hash = window.location.hash || '#/';
    const path = hash.replace(/^#/, '');

    if (path === '/' || path === '') {
      renderCatalog('now_showing');
    } else if (path === '/coming-soon') {
      renderCatalog('coming_soon');
    } else if (path === '/bookings') {
      renderBookings();
    } else if (path === '/admin') {
      renderAdmin();
    } else if (path.startsWith('/movie/')) {
      renderMovieDetail(path.slice('/movie/'.length));
    } else if (path.startsWith('/showtime/')) {
      loadShowtimeSeatView(path.slice('/showtime/'.length));
    } else {
      renderCatalog('now_showing');
    }
  }

  // ---- Realtime events ----

  IMoviesSocket.on('status', (status) => {
    const connected = status === 'connected';
    liveIndicator.classList.toggle('connected', connected);
    liveIndicator.querySelector('.live-text').textContent = connected ? 'Live' : 'Offline';
  });

  IMoviesSocket.on('seatsUpdated', (payload) => {
    if (!state.currentShowtime || String(state.currentShowtime._id) !== String(payload.showtimeId)) {
      return;
    }

    const patchMap = new Map((payload.seats || []).map((s) => [s.seatId, s]));
    const myId = state.user ? String(state.user.id || state.user._id) : null;
    let conflictFound = false;

    state.currentShowtime.seats.forEach((seat) => {
      const patch = patchMap.get(seat.seatId);
      if (!patch) return;

      seat.status = patch.status;
      seat.holdExpiresAt = patch.holdExpiresAt;
      seat.heldByMe = Boolean(myId && patch.heldBy && String(patch.heldBy) === myId);

      if (state.selectedSeats.has(seat.seatId) && (seat.status === 'booked' || (seat.status === 'held' && !seat.heldByMe))) {
        state.selectedSeats.delete(seat.seatId);
        conflictFound = true;
      }
    });

    if (payload.availability) {
      state.currentShowtime.availability = payload.availability;
    }

    if (conflictFound) {
      showToast('A seat you selected was just taken by another viewer.', 'info');
    }

    renderSeatStage();
  });

  // ---- Global Modal Listeners ----

  document.getElementById('closeAuthModal').addEventListener('click', closeAuthModal);
  authModal.addEventListener('click', (e) => {
    if (e.target === authModal) closeAuthModal();
  });

  document.getElementById('closeTicketModal').addEventListener('click', () => {
    ticketModal.classList.add('hidden');
  });
  ticketModal.addEventListener('click', (e) => {
    if (e.target === ticketModal) ticketModal.classList.add('hidden');
  });

  document.querySelectorAll('[data-auth-tab]').forEach((tab) => {
    tab.addEventListener('click', () => openAuthModal(tab.dataset.authTab));
  });

  authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    authError.classList.add('hidden');
    const submitBtn = document.getElementById('authSubmitBtn');
    submitBtn.disabled = true;

    const payload = {
      email: document.getElementById('authEmail').value.trim(),
      password: document.getElementById('authPassword').value,
    };

    try {
      let res;
      if (state.authMode === 'register') {
        payload.name = document.getElementById('authName').value.trim();
        res = await IMoviesAPI.register(payload);
      } else {
        res = await IMoviesAPI.login(payload);
      }
      state.user = res.data.user;
      updateAuthUI();
      closeAuthModal();
      showToast(res.message || 'Welcome to IMovies!', 'success');
      if (state.currentShowtime && window.location.hash.startsWith('#/showtime/')) {
        // Reload current showtime seat map with user identity attached
        loadShowtimeSeatView(state.currentShowtime._id);
      } else {
        renderRoute();
      }
    } catch (err) {
      authError.textContent = err.message;
      authError.classList.remove('hidden');
    } finally {
      submitBtn.disabled = false;
    }
  });

  window.addEventListener('hashchange', renderRoute);

  async function bootstrap() {
    IMoviesSocket.connect();
    try {
      const res = await IMoviesAPI.me();
      state.user = res.data.user;
    } catch (_) {
      state.user = null;
    }
    updateAuthUI();
    renderRoute();
  }

  bootstrap();
})();
