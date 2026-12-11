import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// Dev server proxies /api to the backend so no CORS or URL config is needed.
export default defineConfig({ plugins: [react()], server: { proxy: { '/api': 'http://localhost:4000' } } });
