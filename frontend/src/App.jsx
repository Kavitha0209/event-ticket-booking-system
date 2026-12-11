import { useCallback, useEffect, useState } from 'react';
import { api, session } from './api.js';

const CATEGORIES = ['concert', 'conference', 'sports', 'theatre'];
const money = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
const when = (iso) => new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const started = (iso) => new Date(iso) <= new Date();
const toInput = (iso) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

function Banner({ msg, onClose }) {
  if (!msg) return null;
  const bad = msg.type === 'error';
  return (
    <div role="status" className={`mb-4 flex items-center justify-between rounded-lg px-4 py-2 text-sm font-medium ${bad ? 'bg-ember/10 text-ember' : 'bg-emerald-100 text-emerald-800'}`}>
      <span>{msg.text}</span><button onClick={onClose} aria-label="Dismiss" className="ml-4 text-lg leading-none">×</button>
    </div>
  );
}

function AuthForm({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [err, setErr] = useState();
  const submit = async (e) => {
    e.preventDefault();
    try { onAuth(await api(`/auth/${mode}`, { method: 'POST', body: f })); }
    catch (x) { setErr({ type: 'error', text: x.message }); }
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="mx-auto grid max-w-4xl gap-8 px-4 py-12 md:grid-cols-2 md:items-center">
      <div>
        <h1 className="font-display text-5xl font-extrabold leading-tight">Your seat is waiting.</h1>
        <p className="mt-4 max-w-sm text-ink/70">Find concerts, talks, matches and plays near you, and book in a few taps.</p>
      </div>
      <form onSubmit={submit} className="space-y-3 rounded-2xl bg-white p-6 shadow-sm">
        <h2 className="font-display text-2xl font-bold">{mode === 'login' ? 'Log in' : 'Create your account'}</h2>
        <Banner msg={err} onClose={() => setErr()} />
        {mode === 'register' && <input className="field" placeholder="Full name" value={f.name} onChange={set('name')} required />}
        <input className="field" type="email" placeholder="Email" value={f.email} onChange={set('email')} required />
        <input className="field" type="password" placeholder="Password (6+ characters)" value={f.password} onChange={set('password')} required />
        <button className="btn w-full">{mode === 'login' ? 'Log in' : 'Sign up'}</button>
        <button type="button" className="w-full text-sm underline" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setErr(); }}>
          {mode === 'login' ? 'New here? Create an account' : 'Have an account? Log in'}
        </button>
      </form>
    </div>
  );
}

function Filters({ onSearch }) {
  const empty = { name: '', venue: '', category: '', from: '', to: '', minPrice: '', maxPrice: '' };
  const [f, setF] = useState(empty);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const go = (e) => { e?.preventDefault(); onSearch(f); };
  return (
    <form onSubmit={go} className="mb-6 grid gap-2 rounded-2xl bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
      <input className="field" placeholder="Event name" value={f.name} onChange={set('name')} aria-label="Event name" />
      <input className="field" placeholder="Venue" value={f.venue} onChange={set('venue')} aria-label="Venue" />
      <select className="field" value={f.category} onChange={set('category')} aria-label="Category">
        <option value="">All categories</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}
      </select>
      <div className="flex gap-2">
        <input className="field" type="number" min="0" placeholder="Min ₹" value={f.minPrice} onChange={set('minPrice')} aria-label="Minimum price" />
        <input className="field" type="number" min="0" placeholder="Max ₹" value={f.maxPrice} onChange={set('maxPrice')} aria-label="Maximum price" />
      </div>
      <label className="text-xs">From<input className="field mt-1" type="date" value={f.from} onChange={set('from')} /></label>
      <label className="text-xs">To<input className="field mt-1" type="date" value={f.to} onChange={set('to')} /></label>
      <div className="flex items-end gap-2 lg:col-span-2">
        <button className="btn">Search</button>
        <button type="button" className="btn-ghost" onClick={() => { setF(empty); onSearch(empty); }}>Clear filters</button>
      </div>
    </form>
  );
}

function EventCard({ e, isAdmin, onBook, onEdit, onDelete, onAddSeats }) {
  const [n, setN] = useState(1);
  const soldOut = e.seats_available === 0, over = started(e.starts_at);
  const d = new Date(e.starts_at);
  return (
    <article className="ticket flex overflow-hidden rounded-2xl shadow-sm">
      <div className="flex w-[5.5rem] shrink-0 flex-col items-center justify-center bg-stub py-4 text-ink">
        <span className="font-display text-3xl font-extrabold leading-none">{d.getDate()}</span>
        <span className="text-xs font-semibold">{d.toLocaleString([], { month: 'short' })}</span>
        <span className="mt-1 text-[11px]">{d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div>
          <h3 className="font-display text-xl font-bold">{e.name}</h3>
          <p className="text-sm text-ink/70">{e.venue} · {e.category} · code {e.code}</p>
        </div>
        <p className="text-sm"><b>{money(e.price)}</b> per ticket · {soldOut ? <span className="font-semibold text-ember">Sold out</span> : `${e.seats_available} seats left`}</p>
        <div className="mt-auto flex flex-wrap items-center gap-2">
          <input type="number" min="1" max={e.seats_available} value={n} onChange={(x) => setN(Number(x.target.value))}
            className="field !w-20" aria-label={`Tickets for ${e.name}`} disabled={soldOut || over} />
          <button className="btn" disabled={soldOut || over} onClick={() => onBook(e, n)}>{over ? 'Started' : soldOut ? 'Sold out' : 'Book'}</button>
          {isAdmin && <>
            <button className="btn-ghost" onClick={() => onEdit(e)}>Edit</button>
            <button className="btn-ghost" onClick={() => onAddSeats(e)}>Add seats</button>
            <button className="btn-ghost text-ember" onClick={() => onDelete(e)}>Delete</button>
          </>}
        </div>
      </div>
    </article>
  );
}

function EventForm({ initial, onSave, onCancel }) {
  const [f, setF] = useState(initial ? { ...initial, starts_at: toInput(initial.starts_at) } : { code: '', name: '', venue: '', category: 'concert', starts_at: '', price: '', seats_available: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = (e) => { e.preventDefault(); onSave({ ...f, starts_at: new Date(f.starts_at).toISOString(), price: Number(f.price), seats_available: Number(f.seats_available) }); };
  return (
    <form onSubmit={submit} className="mb-6 grid gap-2 rounded-2xl bg-white p-4 shadow-sm sm:grid-cols-2">
      <h2 className="font-display text-xl font-bold sm:col-span-2">{initial ? 'Edit event' : 'Add an event'}</h2>
      <input className="field" placeholder="Event code (unique)" value={f.code} onChange={set('code')} required />
      <input className="field" placeholder="Name" value={f.name} onChange={set('name')} required />
      <input className="field" placeholder="Venue" value={f.venue} onChange={set('venue')} required />
      <select className="field" value={f.category} onChange={set('category')}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
      <input className="field" type="datetime-local" value={f.starts_at} onChange={set('starts_at')} required />
      <input className="field" type="number" min="0" placeholder="Ticket price (₹)" value={f.price} onChange={set('price')} required />
      <input className="field" type="number" min="0" placeholder="Seats available" value={f.seats_available} onChange={set('seats_available')} required />
      <div className="flex gap-2 sm:col-span-2"><button className="btn">Save event</button><button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button></div>
    </form>
  );
}

function Events({ isAdmin, notify }) {
  const [events, setEvents] = useState(null);
  const [form, setForm] = useState(null); // null | 'new' | event
  const load = useCallback(async (filters = {}) => {
    const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v !== ''));
    try { setEvents(await api(`/events/search?${qs}`)); } catch (x) { notify('error', x.message); }
  }, [notify]);
  useEffect(() => { load(); }, [load]);

  const act = async (fn, okText) => { try { await fn(); notify('ok', okText); setForm(null); load(); } catch (x) { notify('error', x.message); } };
  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-display text-3xl font-extrabold">Upcoming events</h2>
        {isAdmin && <button className="btn" onClick={() => setForm('new')}>Add event</button>}
      </div>
      {form && <EventForm initial={form === 'new' ? null : form} onCancel={() => setForm(null)}
        onSave={(body) => act(() => form === 'new' ? api('/events', { method: 'POST', body }) : api(`/events/${form.id}`, { method: 'PUT', body }), 'Event saved')} />}
      <Filters onSearch={load} />
      {events === null ? <p>Loading events…</p> : events.length === 0 ? <p className="rounded-2xl bg-white p-6">No events match. Try clearing a filter.</p> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {events.map((e) => <EventCard key={e.id} e={e} isAdmin={isAdmin}
            onBook={(ev, n) => act(() => api(`/events/${ev.id}/book`, { method: 'POST', body: { tickets: n } }), `Booked ${n} ticket(s) for ${ev.name}`)}
            onEdit={setForm}
            onDelete={(ev) => window.confirm(`Delete "${ev.name}" and its bookings?`) && act(() => api(`/events/${ev.id}`, { method: 'DELETE' }), 'Event deleted')}
            onAddSeats={(ev) => { const s = Number(window.prompt('How many seats to add?', '10')); if (s) act(() => api(`/events/${ev.id}/add-seats`, { method: 'POST', body: { seats: s } }), `Added ${s} seats`); }} />)}
        </div>)}
    </>
  );
}

function Bookings({ notify }) {
  const [rows, setRows] = useState(null);
  const load = useCallback(() => api('/bookings/me').then(setRows).catch((x) => notify('error', x.message)), [notify]);
  useEffect(() => { load(); }, [load]);
  const cancel = async (b) => {
    if (!window.confirm('Cancel this booking?')) return;
    try { await api(`/bookings/${b.id}/cancel`, { method: 'POST' }); notify('ok', 'Booking cancelled'); load(); } catch (x) { notify('error', x.message); }
  };
  return (
    <>
      <h2 className="mb-4 font-display text-3xl font-extrabold">My bookings</h2>
      {rows === null ? <p>Loading…</p> : rows.length === 0 ? <p className="rounded-2xl bg-white p-6">You haven't booked anything yet. Pick an event from Events.</p> : (
        <ul className="space-y-3">{rows.map((b) => (
          <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm">
            <div>
              <p className="font-display text-lg font-bold">{b.event_name}</p>
              <p className="text-sm text-ink/70">{b.venue} · {when(b.starts_at)}</p>
              <p className="text-sm">{b.tickets} ticket(s) · {money(b.total_price)} · booked {when(b.booked_at)}</p>
            </div>
            <div className="flex items-center gap-3">
              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${b.status === 'confirmed' ? 'bg-emerald-100 text-emerald-800' : 'bg-ink/10 text-ink/60'}`}>{b.status}</span>
              {b.status === 'confirmed' && !started(b.starts_at) && <button className="btn-ghost text-ember" onClick={() => cancel(b)}>Cancel</button>}
            </div>
          </li>))}
        </ul>)}
    </>
  );
}

export default function App() {
  const [user, setUser] = useState(session.get()?.user);
  const [page, setPage] = useState('events');
  const [msg, setMsg] = useState();
  const notify = useCallback((type, text) => setMsg({ type, text }), []);
  if (!user) return <AuthForm onAuth={(s) => { session.set(s); setUser(s.user); }} />;
  return (
    <div className="mx-auto max-w-5xl px-4 pb-16">
      <header className="flex flex-wrap items-center justify-between gap-2 py-6">
        <span className="font-display text-2xl font-extrabold">Stubs</span>
        <nav className="flex items-center gap-2">
          {['events', 'bookings'].map((p) => (
            <button key={p} onClick={() => { setPage(p); setMsg(); }} className={`rounded-lg px-3 py-2 text-sm font-semibold ${page === p ? 'bg-ink text-white' : 'hover:bg-ink/5'}`}>{p === 'events' ? 'Events' : 'My bookings'}</button>))}
          <span className="px-2 text-sm text-ink/60">{user.name}{user.role === 'admin' && ' (admin)'}</span>
          <button className="btn-ghost" onClick={() => { session.clear(); setUser(null); }}>Log out</button>
        </nav>
      </header>
      <Banner msg={msg} onClose={() => setMsg()} />
      {page === 'events' ? <Events isAdmin={user.role === 'admin'} notify={notify} /> : <Bookings notify={notify} />}
    </div>
  );
}
