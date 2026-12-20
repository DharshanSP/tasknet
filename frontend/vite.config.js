import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In local development the frontend calls `/api`, which Vite proxies to the
// Express server on port 5000 (see backend/.env.example).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
});
