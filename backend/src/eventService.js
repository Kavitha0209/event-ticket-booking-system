const { HttpError } = require('./errors');

const FIELDS = ['code', 'name', 'venue', 'category', 'starts_at', 'price', 'seats_available'];

/** Validates event payload; `partial` allows omitted fields (for updates). */
function validate(body, partial = false) {
  for (const f of FIELDS) {
    if (!partial && (body[f] === undefined || body[f] === '')) throw new HttpError(400, `${f} is required`);
  }
  if (body.starts_at !== undefined && Number.isNaN(Date.parse(body.starts_at))) throw new HttpError(400, 'starts_at must be a valid date');
  if (body.price !== undefined && !(Number(body.price) >= 0)) throw new HttpError(400, 'price must be >= 0');
  if (body.seats_available !== undefined && (!Number.isInteger(body.seats_available) || body.seats_available < 0)) throw new HttpError(400, 'seats_available must be a non-negative integer');
}

function assertCodeFree(db, code, exceptId) {
  const clash = db.prepare('SELECT id FROM events WHERE code = ? AND id IS NOT ?').get(code, exceptId ?? null);
  if (clash) throw new HttpError(409, `Event code "${code}" already exists`);
}

function getEvent(db, id) {
  const e = db.prepare('SELECT * FROM events WHERE id = ?').get(id);
  if (!e) throw new HttpError(404, 'Event not found');
  return e;
}

function createEvent(db, body) {
  validate(body);
  assertCodeFree(db, body.code);
  const info = db.prepare(`INSERT INTO events (code,name,venue,category,starts_at,price,seats_available)
    VALUES (@code,@name,@venue,@category,@starts_at,@price,@seats_available)`).run(body);
  return getEvent(db, info.lastInsertRowid);
}

function updateEvent(db, id, body) {
  const current = getEvent(db, id);
  validate(body, true);
  if (body.code) assertCodeFree(db, body.code, id);
  const merged = { ...current };
  for (const f of FIELDS) if (body[f] !== undefined) merged[f] = body[f];
  db.prepare(`UPDATE events SET code=@code,name=@name,venue=@venue,category=@category,
    starts_at=@starts_at,price=@price,seats_available=@seats_available WHERE id=@id`).run(merged);
  return getEvent(db, id);
}

function deleteEvent(db, id) {
  getEvent(db, id);
  db.prepare('DELETE FROM bookings WHERE event_id = ?').run(id);
  db.prepare('DELETE FROM events WHERE id = ?').run(id);
}

/** Upcoming events, optionally filtered by name, venue, category, date range and price range. */
function searchEvents(db, q = {}) {
  const where = ['starts_at > @now'];
  const p = { now: new Date().toISOString() };
  if (q.name) { where.push('name LIKE @name'); p.name = `%${q.name}%`; }
  if (q.venue) { where.push('venue LIKE @venue'); p.venue = `%${q.venue}%`; }
  if (q.category) { where.push('LOWER(category) = LOWER(@category)'); p.category = q.category; }
  if (q.from) { where.push('starts_at >= @from'); p.from = new Date(q.from).toISOString(); }
  if (q.to) { where.push('starts_at <= @to'); p.to = new Date(q.to).toISOString(); }
  if (q.minPrice !== undefined) { where.push('price >= @minPrice'); p.minPrice = Number(q.minPrice); }
  if (q.maxPrice !== undefined) { where.push('price <= @maxPrice'); p.maxPrice = Number(q.maxPrice); }
  return db.prepare(`SELECT * FROM events WHERE ${where.join(' AND ')} ORDER BY starts_at`).all(p);
}

function addSeats(db, id, seats) {
  if (!Number.isInteger(seats) || seats < 1) throw new HttpError(400, 'seats must be a whole number of at least 1');
  getEvent(db, id);
  db.prepare('UPDATE events SET seats_available = seats_available + ? WHERE id = ?').run(seats, id);
  return getEvent(db, id);
}

module.exports = { createEvent, updateEvent, deleteEvent, searchEvents, addSeats, getEvent };
