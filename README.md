# Stubs – Event Ticket Booking System

A full-stack event ticket booking app built for the Incubyte TDD kata.
Users register, browse and search upcoming events, book tickets and cancel bookings.
Admins add, edit and delete events and add seats.

- **Backend:** Node.js, Express, SQLite (`better-sqlite3`, file-backed), JWT auth, bcrypt, Jest + Supertest
- **Frontend:** React 18, Vite, Tailwind CSS, HTML5/CSS3

## Setup

Requires Node 18+.

### Backend
```bash
cd backend
npm install
npm test                                     # run the test suite with coverage
ADMIN_EMAILS=admin@example.com npm start     # API on http://localhost:4000
```
Environment variables: `PORT` (4000), `DB_PATH` (`tickets.db`), `JWT_SECRET` (**set this outside development**), `ADMIN_EMAILS` (comma-separated; users who register with these emails become admins).

### Frontend
```bash
cd frontend
npm install
npm run dev        # http://localhost:5173, proxies /api to the backend
```
To try the admin screens, register with the email you put in `ADMIN_EMAILS`.

## API
| Method | Path | Access |
|---|---|---|
| POST | /api/auth/register, /api/auth/login | public |
| GET | /api/events, /api/events/search | logged in |
| POST/PUT/DELETE | /api/events, /api/events/:id | admin |
| POST | /api/events/:id/add-seats | admin |
| POST | /api/events/:id/book `{ "tickets": 2 }` | logged in |
| GET | /api/bookings/me | logged in |
| POST | /api/bookings/:id/cancel | booking owner |

Search query params: `name, venue, category, from, to, minPrice, maxPrice`. Dates are ISO 8601.

## Design notes
- `eventService` and `bookingService` hold all business rules; `app.js` only handles HTTP and auth (single responsibility, easy to test).
- Booking and cancelling run inside database transactions so seats never go out of sync.
- Totals use the ticket price at booking time and are stored on the booking.

## Test report
See `TEST_REPORT.txt` (21 tests passing, ~98% statement coverage). Regenerate with `cd backend && npm test`.

## Screenshots
_Add screenshots of the running app here (login, events, My bookings, admin forms)._

## My AI Usage
_Fill this in yourself – the assessment requires your own account of it._
- **Tools used:** (e.g. Claude)
- **How I used them:** (what I asked for: backend, tests, frontend, README; what I reviewed or changed myself)
- **Reflection:** (how it affected speed and quality; what I verified; what I'd do differently)

AI chat history is in `prompts/`.
