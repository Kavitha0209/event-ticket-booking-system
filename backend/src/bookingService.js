const { HttpError } = require('./errors');
const { getEvent } = require('./eventService');

/** Books tickets atomically: validates, decrements seats, stores a confirmed booking. */
function bookTickets(db, userId, eventId, tickets) {
  return db.transaction(() => {
    const event = getEvent(db, eventId);
    if (!Number.isInteger(tickets) || tickets < 1) throw new HttpError(400, 'tickets must be a whole number of at least 1');
    if (new Date(event.starts_at) <= new Date()) throw new HttpError(400, 'Event has already started');
    if (tickets > event.seats_available) throw new HttpError(400, `Only ${event.seats_available} seats available`);
    db.prepare('UPDATE events SET seats_available = seats_available - ? WHERE id = ?').run(tickets, eventId);
    const info = db.prepare(`INSERT INTO bookings (user_id,event_id,tickets,total_price,booked_at,status)
      VALUES (?,?,?,?,?, 'confirmed')`).run(userId, eventId, tickets, event.price * tickets, new Date().toISOString());
    return db.prepare('SELECT * FROM bookings WHERE id = ?').get(info.lastInsertRowid);
  })();
}

function listUserBookings(db, userId) {
  return db.prepare(`SELECT b.*, e.name AS event_name, e.venue, e.starts_at FROM bookings b
    JOIN events e ON e.id = b.event_id WHERE b.user_id = ? ORDER BY b.booked_at DESC`).all(userId);
}

/** Cancels a booking: owner only, before event start, once only; returns seats. */
function cancelBooking(db, userId, bookingId) {
  return db.transaction(() => {
    const b = db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
    if (!b) throw new HttpError(404, 'Booking not found');
    if (b.user_id !== userId) throw new HttpError(403, 'You can only cancel your own bookings');
    if (b.status === 'cancelled') throw new HttpError(409, 'Booking already cancelled');
    const event = getEvent(db, b.event_id);
    if (new Date(event.starts_at) <= new Date()) throw new HttpError(400, 'Event has already started');
    db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ?").run(bookingId);
    db.prepare('UPDATE events SET seats_available = seats_available + ? WHERE id = ?').run(b.tickets, b.event_id);
    return db.prepare('SELECT * FROM bookings WHERE id = ?').get(bookingId);
  })();
}
module.exports = { bookTickets, listUserBookings, cancelBooking };
