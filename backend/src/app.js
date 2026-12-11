const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { HttpError } = require('./errors');
const events = require('./eventService');
const bookings = require('./bookingService');

/** Builds the Express app. Admins are emails listed in opts.adminEmails. */
function createApp(db, { jwtSecret = 'dev-secret', adminEmails = [] } = {}) {
  const app = express();
  app.use(cors());
  app.use(express.json());
  const wrap = (fn) => (req, res, next) => { try { fn(req, res); } catch (e) { next(e); } };

  const auth = (req, _res, next) => {
    const token = (req.headers.authorization || '').replace(/^Bearer /, '');
    try { req.user = jwt.verify(token, jwtSecret); next(); }
    catch { next(new HttpError(401, 'Authentication required')); }
  };
  const admin = (req, _res, next) =>
    req.user.role === 'admin' ? next() : next(new HttpError(403, 'Admin only'));
  const sign = (u) => jwt.sign({ id: u.id, role: u.role }, jwtSecret, { expiresIn: '8h' });

  app.post('/api/auth/register', wrap((req, res) => {
    const { name, email, password } = req.body;
    if (!name || !email || !password || password.length < 6) throw new HttpError(400, 'name, email and a password of 6+ characters are required');
    if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) throw new HttpError(409, 'Email already registered');
    const role = adminEmails.includes(email) ? 'admin' : 'user';
    const info = db.prepare('INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?)')
      .run(name, email, bcrypt.hashSync(password, 10), role);
    const user = { id: info.lastInsertRowid, name, email, role };
    res.status(201).json({ user, token: sign(user) });
  }));

  app.post('/api/auth/login', wrap((req, res) => {
    const u = db.prepare('SELECT * FROM users WHERE email = ?').get(req.body.email);
    if (!u || !bcrypt.compareSync(req.body.password || '', u.password_hash)) throw new HttpError(401, 'Invalid credentials');
    res.json({ user: { id: u.id, name: u.name, email: u.email, role: u.role }, token: sign(u) });
  }));

  app.get('/api/events/search', auth, wrap((req, res) => res.json(events.searchEvents(db, req.query))));
  app.get('/api/events', auth, wrap((_req, res) => res.json(events.searchEvents(db))));
  app.post('/api/events', auth, admin, wrap((req, res) => res.status(201).json(events.createEvent(db, req.body))));
  app.put('/api/events/:id', auth, admin, wrap((req, res) => res.json(events.updateEvent(db, +req.params.id, req.body))));
  app.delete('/api/events/:id', auth, admin, wrap((req, res) => { events.deleteEvent(db, +req.params.id); res.status(204).end(); }));
  app.post('/api/events/:id/add-seats', auth, admin, wrap((req, res) => res.json(events.addSeats(db, +req.params.id, req.body.seats))));
  app.post('/api/events/:id/book', auth, wrap((req, res) => res.status(201).json(bookings.bookTickets(db, req.user.id, +req.params.id, req.body.tickets))));
  app.get('/api/bookings/me', auth, wrap((req, res) => res.json(bookings.listUserBookings(db, req.user.id))));
  app.post('/api/bookings/:id/cancel', auth, wrap((req, res) => res.json(bookings.cancelBooking(db, req.user.id, +req.params.id))));

  app.use((err, _req, res, _next) => res.status(err.status || 500).json({ error: err.status ? err.message : 'Internal server error' }));
  return app;
}
module.exports = { createApp };
