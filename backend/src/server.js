const { createDb } = require('./db');
const { createApp } = require('./app');
const db = createDb(process.env.DB_PATH || 'tickets.db');
const app = createApp(db, {
  jwtSecret: process.env.JWT_SECRET || 'dev-secret',
  adminEmails: (process.env.ADMIN_EMAILS || '').split(',').filter(Boolean),
});
app.listen(process.env.PORT || 4000, () => console.log('API running'));
