'use strict';

require('dotenv').config();
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');
const Movie = require('../models/Movie');
const Theater = require('../models/Theater');
const Showtime = require('../models/Showtime');
const Booking = require('../models/Booking');
const { slugify, buildSeatMap } = require('./helpers');

const shouldReset = process.argv.includes('--reset');

const MOVIES = [
  {
    title: 'Eclipse Horizon',
    tagline: 'Beyond the last light lies the only way home.',
    synopsis:
      'When a deep-space relay station vanishes near Saturn, a veteran navigator and a rookie astrophysicist uncover a temporal anomaly that forces humanity to rethink time itself.',
    genres: ['Sci-Fi', 'Thriller', 'Adventure'],
    language: 'English',
    ageRating: 'PG-13',
    durationMins: 148,
    rating: 8.9,
    releaseDate: daysFromNow(-18),
    director: 'Elena Vance',
    cast: ['Marcus Cole', 'Aria Chen', 'David Mercer', 'Nadia Okafor'],
    accentColor: '#f59e0b',
    secondaryColor: '#0f172a',
    status: 'now_showing',
    featured: true,
  },
  {
    title: 'Velvet Requiem',
    tagline: 'Every note hides a confession.',
    synopsis:
      'In rain-soaked Vienna, an obsessive orchestra conductor discovers an unsigned symphony whose final movement predicts a crime that has not yet occurred.',
    genres: ['Mystery', 'Drama', 'Thriller'],
    language: 'English',
    ageRating: 'PG-13',
    durationMins: 126,
    rating: 8.4,
    releaseDate: daysFromNow(-11),
    director: 'Lukas Brenner',
    cast: ['Clara Lindqvist', 'Thomas Hale', 'Sofia Conti'],
    accentColor: '#e11d48',
    secondaryColor: '#1f1024',
    status: 'now_showing',
    featured: true,
  },
  {
    title: 'Neon Monsoon',
    tagline: 'Outrun the rain. Outsmart the syndicate.',
    synopsis:
      'A former courier living off the grid in a towering coastal metropolis takes one final overnight delivery that pulls her into a high-stakes race across rooftops and rail lines.',
    genres: ['Action', 'Sci-Fi'],
    language: 'English',
    ageRating: 'R',
    durationMins: 119,
    rating: 8.2,
    releaseDate: daysFromNow(-6),
    director: 'Kenji Takahashi',
    cast: ['Maya Rao', 'Devon Brooks', 'Hana Sato', 'Rico Alvarez'],
    accentColor: '#06b6d4',
    secondaryColor: '#0a192f',
    status: 'now_showing',
    featured: true,
  },
  {
    title: 'The Amber Orchard',
    tagline: 'Some seasons never really end.',
    synopsis:
      'Three estranged siblings return to their grandmother’s mountain orchard during autumn harvest and stumble across decades of unsent letters that reshape their family story.',
    genres: ['Drama', 'Romance'],
    language: 'English',
    ageRating: 'PG',
    durationMins: 112,
    rating: 7.9,
    releaseDate: daysFromNow(-25),
    director: 'Priya Nair',
    cast: ['Hannah Reyes', 'Liam Carter', 'Meera Kapoor'],
    accentColor: '#fb923c',
    secondaryColor: '#271710',
    status: 'now_showing',
    featured: false,
  },
  {
    title: 'Clockwork Caravan',
    tagline: 'Pack light. Imagination weighs nothing.',
    synopsis:
      'A young inventor and her brass automaton join a traveling desert circus to recover the stolen starlight compass powering their floating hometown.',
    genres: ['Animation', 'Adventure', 'Family'],
    language: 'English',
    ageRating: 'PG',
    durationMins: 104,
    rating: 8.6,
    releaseDate: daysFromNow(-14),
    director: 'Mateo Silva',
    cast: ['Zoe Patel', 'Benji Moore', 'Grace Kim'],
    accentColor: '#a855f7',
    secondaryColor: '#1e1033',
    status: 'now_showing',
    featured: false,
  },
  {
    title: 'Zero Latitude',
    tagline: 'Cold water. Hot trail.',
    synopsis:
      'A coastal hydrographer mapping uncharted Arctic trenches realizes the sonar echoes beneath the ice aren’t geological — they’re moving on purpose.',
    genres: ['Thriller', 'Action'],
    language: 'English',
    ageRating: 'PG-13',
    durationMins: 132,
    rating: 8.0,
    releaseDate: daysFromNow(-4),
    director: 'Jonas Berg',
    cast: ['Owen Gallagher', 'Tessa Morales', 'Viktor Novak'],
    accentColor: '#38bdf8',
    secondaryColor: '#082032',
    status: 'now_showing',
    featured: false,
  },
  {
    title: 'Paper Lanterns at Dawn',
    tagline: 'A century of secrets, lit in one night.',
    synopsis:
      'Set across two timelines in Kyoto and San Francisco, a documentary filmmaker traces the journey of an heirloom lantern through war, migration, and enduring love.',
    genres: ['Drama', 'Romance'],
    language: 'Japanese / English',
    ageRating: 'PG',
    durationMins: 138,
    rating: 8.7,
    releaseDate: daysFromNow(14),
    director: 'Aoi Watanabe',
    cast: ['Ren Kobayashi', 'Sora Fujimoto', 'Emily Hart'],
    accentColor: '#f43f5e',
    secondaryColor: '#25101a',
    status: 'coming_soon',
    featured: false,
  },
  {
    title: 'Iron Meridian',
    tagline: 'Hold the line between dusk and legend.',
    synopsis:
      'A sprawling historical epic following the engineers and outriders who built a transcontinental railway across untamed canyons while racing a looming winter storm.',
    genres: ['Adventure', 'Action', 'Drama'],
    language: 'English',
    ageRating: 'PG-13',
    durationMins: 155,
    rating: 8.5,
    releaseDate: daysFromNow(28),
    director: 'Samuel Osei',
    cast: ['Daniel Kofi', 'Rebecca Shaw', 'Caleb Grant'],
    accentColor: '#eab308',
    secondaryColor: '#1f1c12',
    status: 'coming_soon',
    featured: false,
  },
];

const THEATERS = [
  {
    name: 'IMovies Grand Pavilion',
    city: 'Downtown',
    address: '420 Cinema Boulevard, Central District',
    screenName: 'Audi 1 - IMAX Laser',
    rows: 8,
    cols: 12,
    amenities: ['IMAX Laser', 'Dolby Atmos', 'Recliner Seats', 'Gourmet Lounge'],
    premiumRows: ['E', 'F', 'G'],
    vipRows: ['H'],
  },
  {
    name: 'IMovies Grand Pavilion',
    city: 'Downtown',
    address: '420 Cinema Boulevard, Central District',
    screenName: 'Audi 2 - Dolby Cinema',
    rows: 7,
    cols: 10,
    amenities: ['Dolby Vision', 'Dolby Atmos', 'Reserved Seating'],
    premiumRows: ['E', 'F'],
    vipRows: ['G'],
  },
  {
    name: 'IMovies Skyline Multiplex',
    city: 'Westside',
    address: '88 Harbor Avenue, Skyline Plaza',
    screenName: 'Screen 3 - Signature',
    rows: 8,
    cols: 10,
    amenities: ['4K Projection', 'Couple Loungers', 'In-Seat Ordering'],
    premiumRows: ['E', 'F', 'G'],
    vipRows: ['H'],
  },
];

function daysFromNow(offsetDays, hour = 0, minute = 0) {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  d.setDate(d.getDate() + offsetDays);
  return d;
}

async function seed() {
  await connectDB();

  if (shouldReset) {
    console.log('[seed] --reset flag detected. Clearing existing collections...');
    await Promise.all([
      Booking.deleteMany({}),
      Showtime.deleteMany({}),
      Movie.deleteMany({}),
      Theater.deleteMany({}),
      User.deleteMany({}),
    ]);
  }

  // 1. Seed users
  const adminEmail = 'admin@imovies.local';
  const demoEmail = 'demo@imovies.local';

  let admin = await User.findOne({ email: adminEmail });
  if (!admin) {
    admin = await User.create({
      name: 'IMovies Admin',
      email: adminEmail,
      passwordHash: await User.hashPassword('Admin123!'),
      role: 'admin',
      favoriteGenres: ['Sci-Fi', 'Thriller'],
    });
    console.log('[seed] Created admin user: admin@imovies.local / Admin123!');
  }

  let demoUser = await User.findOne({ email: demoEmail });
  if (!demoUser) {
    demoUser = await User.create({
      name: 'Alex Morgan',
      email: demoEmail,
      passwordHash: await User.hashPassword('Demo123!'),
      role: 'user',
      favoriteGenres: ['Sci-Fi', 'Action', 'Mystery'],
    });
    console.log('[seed] Created demo user: demo@imovies.local / Demo123!');
  }

  // 2. Seed movies (idempotent by slug)
  const movieDocs = [];
  for (const data of MOVIES) {
    const slug = slugify(data.title);
    const doc = await Movie.findOneAndUpdate(
      { slug },
      { $setOnInsert: { ...data, slug } },
      { upsert: true, new: true }
    );
    movieDocs.push(doc);
  }
  console.log(`[seed] Ready with ${movieDocs.length} movies`);

  // 3. Seed theaters (idempotent by name + screenName)
  const theaterDocs = [];
  for (const data of THEATERS) {
    const doc = await Theater.findOneAndUpdate(
      { name: data.name, screenName: data.screenName },
      { $setOnInsert: data },
      { upsert: true, new: true }
    );
    theaterDocs.push(doc);
  }
  console.log(`[seed] Ready with ${theaterDocs.length} screens`);

  // 4. Seed upcoming showtimes for now_showing movies if none exist in the future
  const existingUpcoming = await Showtime.countDocuments({ startTime: { $gt: new Date() } });
  if (existingUpcoming === 0 || shouldReset) {
    const nowShowing = movieDocs.filter((m) => m.status === 'now_showing');
    const dailySlots = [
      { hour: 11, minute: 15, format: '2D', price: 11 },
      { hour: 14, minute: 30, format: '3D', price: 14 },
      { hour: 18, minute: 0, format: 'IMAX', price: 18 },
      { hour: 21, minute: 15, format: 'Dolby Atmos', price: 16 },
    ];

    const showtimesToInsert = [];
    for (let dayOffset = 0; dayOffset < 5; dayOffset += 1) {
      nowShowing.forEach((movie, mIdx) => {
        const slotsForMovie =
          mIdx < 3 ? [dailySlots[0], dailySlots[2], dailySlots[3]] : [dailySlots[1], dailySlots[3]];

        slotsForMovie.forEach((slot, sIdx) => {
          const theater = theaterDocs[(mIdx + sIdx + dayOffset) % theaterDocs.length];
          const startTime = daysFromNow(dayOffset, slot.hour, slot.minute);
          if (startTime <= new Date(Date.now() + 15 * 60 * 1000)) {
            return;
          }
          const endTime = new Date(startTime.getTime() + (movie.durationMins + 20) * 60 * 1000);
          const seats = buildSeatMap(theater);

          // Pre-occupy a handful of realistic seats for visual vibrancy
          const preBookedIds = ['C4', 'C5', 'F5', 'F6', 'F7'];
          if ((mIdx + dayOffset) % 2 === 0) {
            preBookedIds.push('D3', 'D4', 'G6', 'G7');
          }
          for (const seat of seats) {
            if (preBookedIds.includes(seat.seatId)) {
              seat.status = 'booked';
            }
          }

          showtimesToInsert.push({
            movie: movie._id,
            theater: theater._id,
            startTime,
            endTime,
            language: movie.language,
            format: slot.format,
            basePrice: slot.price,
            seats,
          });
        });
      });
    }

    if (showtimesToInsert.length > 0) {
      await Showtime.insertMany(showtimesToInsert);
      console.log(`[seed] Created ${showtimesToInsert.length} upcoming showtimes`);
    }
  } else {
    console.log(`[seed] Skipped showtimes (${existingUpcoming} upcoming already exist)`);
  }

  console.log('[seed] Done.');
  await disconnectDB();
}

seed().catch(async (err) => {
  console.error('[seed] Failed:', err);
  try {
    await disconnectDB();
  } catch (_) {
    // ignore close error
  }
  process.exit(1);
});
