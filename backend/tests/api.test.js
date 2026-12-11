const request = require('supertest');
const os = require('os'); const path = require('path'); const fs = require('fs');
const { createDb } = require('../src/db');
const { createApp } = require('../src/app');

const future = (days) => new Date(Date.now() + days * 864e5).toISOString();
let db, app, file, admin, user, other;

const register = async (email) =>
  (await request(app).post('/api/auth/register').send({ name: 'T', email, password: 'secret1' })).body;
const ev = (o = {}) => ({ code: 'C1', name: 'Rock Night', venue: 'Arena', category: 'concert', starts_at: future(5), price: 100, seats_available: 10, ...o });
const mk = async (o) => (await request(app).post('/api/events').set('Authorization', `Bearer ${admin.token}`).send(ev(o))).body;
const as = (u) => ({ Authorization: `Bearer ${u.token}` });

beforeEach(async () => {
  file = path.join(os.tmpdir(), `t-${Date.now()}-${Math.random()}.db`);
  db = createDb(file);
  app = createApp(db, { adminEmails: ['admin@x.com'] });
  admin = await register('admin@x.com'); user = await register('u@x.com'); other = await register('o@x.com');
});
afterEach(() => { db.close(); fs.rmSync(file, { force: true }); });

describe('auth', () => {
  test('login succeeds and rejects bad password', async () => {
    expect((await request(app).post('/api/auth/login').send({ email: 'u@x.com', password: 'secret1' })).body.token).toBeTruthy();
    expect((await request(app).post('/api/auth/login').send({ email: 'u@x.com', password: 'nope' })).status).toBe(401);
  });
  test('duplicate email and weak password rejected', async () => {
    expect((await request(app).post('/api/auth/register').send({ name: 'a', email: 'u@x.com', password: 'secret1' })).status).toBe(409);
    expect((await request(app).post('/api/auth/register').send({ name: 'a', email: 'n@x.com', password: '1' })).status).toBe(400);
  });
  test('protected routes need a token', async () => {
    expect((await request(app).get('/api/events')).status).toBe(401);
  });
});

describe('events', () => {
  test('admin creates; normal user forbidden', async () => {
    expect((await request(app).post('/api/events').set(as(admin)).send(ev())).status).toBe(201);
    expect((await request(app).post('/api/events').set(as(user)).send(ev({ code: 'C2' }))).status).toBe(403);
  });
  test('duplicate code rejected on create and update', async () => {
    await mk(); const b = await mk({ code: 'C2' });
    expect((await request(app).post('/api/events').set(as(admin)).send(ev())).status).toBe(409);
    expect((await request(app).put(`/api/events/${b.id}`).set(as(admin)).send({ code: 'C1' })).status).toBe(409);
  });
  test('update keeps own code and changes fields', async () => {
    const e = await mk();
    const r = await request(app).put(`/api/events/${e.id}`).set(as(admin)).send({ code: 'C1', price: 150 });
    expect(r.body.price).toBe(150);
  });
  test('list hides past events; search filters', async () => {
    await mk(); await mk({ code: 'P', starts_at: future(-1) });
    await mk({ code: 'T', name: 'Play', category: 'theatre', venue: 'Hall', price: 500, starts_at: future(30) });
    expect((await request(app).get('/api/events').set(as(user))).body).toHaveLength(2);
    const q = (s) => request(app).get(`/api/events/search?${s}`).set(as(user)).then((r) => r.body);
    expect(await q('name=rock')).toHaveLength(1);
    expect(await q('venue=hall')).toHaveLength(1);
    expect(await q('category=theatre')).toHaveLength(1);
    expect(await q('minPrice=200')).toHaveLength(1);
    expect(await q('maxPrice=200')).toHaveLength(1);
    expect(await q(`from=${future(20)}&to=${future(40)}`)).toHaveLength(1);
  });
  test('delete and add-seats (admin only)', async () => {
    const e = await mk();
    expect((await request(app).post(`/api/events/${e.id}/add-seats`).set(as(user)).send({ seats: 5 })).status).toBe(403);
    expect((await request(app).post(`/api/events/${e.id}/add-seats`).set(as(admin)).send({ seats: 5 })).body.seats_available).toBe(15);
    expect((await request(app).post(`/api/events/${e.id}/add-seats`).set(as(admin)).send({ seats: 0 })).status).toBe(400);
    expect((await request(app).delete(`/api/events/${e.id}`).set(as(admin))).status).toBe(204);
    expect((await request(app).delete(`/api/events/${e.id}`).set(as(admin))).status).toBe(404);
  });
  test('missing fields rejected', async () => {
    expect((await request(app).post('/api/events').set(as(admin)).send({ code: 'X' })).status).toBe(400);
  });
});

describe('bookings', () => {
  const book = (u, id, tickets) => request(app).post(`/api/events/${id}/book`).set(as(u)).send({ tickets });
  const seats = async (id) => (await request(app).get('/api/events').set(as(user))).body.find((e) => e.id === id).seats_available;

  test('books, stores total price, reduces seats', async () => {
    const e = await mk(); const r = await book(user, e.id, 3);
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ tickets: 3, total_price: 300, status: 'confirmed' });
    expect(await seats(e.id)).toBe(7);
  });
  test.each([0, -1, 1.5, '2', undefined])('invalid ticket count %p rejected, seats unchanged', async (n) => {
    const e = await mk();
    expect((await book(user, e.id, n)).status).toBe(400);
    expect(await seats(e.id)).toBe(10);
  });
  test('cannot exceed seats; sold out rejected', async () => {
    const e = await mk();
    expect((await book(user, e.id, 11)).status).toBe(400);
    expect((await book(user, e.id, 10)).status).toBe(201);
    expect((await book(other, e.id, 1)).status).toBe(400);
  });
  test('past events cannot be booked', async () => {
    const e = await mk({ code: 'P', starts_at: future(-1) });
    expect((await book(user, e.id, 1)).status).toBe(400);
  });
  test('price at booking time is kept after price change', async () => {
    const e = await mk(); const b = (await book(user, e.id, 1)).body;
    await request(app).put(`/api/events/${e.id}`).set(as(admin)).send({ price: 999 });
    expect((await request(app).get('/api/bookings/me').set(as(user))).body[0]).toMatchObject({ id: b.id, total_price: 100 });
  });
  test('my bookings only lists own', async () => {
    const e = await mk(); await book(user, e.id, 1); await book(other, e.id, 1);
    expect((await request(app).get('/api/bookings/me').set(as(user))).body).toHaveLength(1);
  });
  test('cancel returns seats, only once, only owner', async () => {
    const e = await mk(); const b = (await book(user, e.id, 4)).body;
    const cancel = (u) => request(app).post(`/api/bookings/${b.id}/cancel`).set(as(u));
    expect((await cancel(other)).status).toBe(403);
    expect((await cancel(user)).body.status).toBe('cancelled');
    expect(await seats(e.id)).toBe(10);
    expect((await cancel(user)).status).toBe(409);
    expect(await seats(e.id)).toBe(10);
  });
  test('cannot cancel after event started; unknown booking 404', async () => {
    const e = await mk(); const b = (await book(user, e.id, 1)).body;
    db.prepare('UPDATE events SET starts_at = ? WHERE id = ?').run(future(-1), e.id);
    expect((await request(app).post(`/api/bookings/${b.id}/cancel`).set(as(user))).status).toBe(400);
    expect((await request(app).post('/api/bookings/999/cancel').set(as(user))).status).toBe(404);
  });
});
