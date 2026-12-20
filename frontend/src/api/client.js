import axios from 'axios';

export const TOKEN_KEY = 'tasknet_token';

/**
 * Shared Axios instance.
 * - `VITE_API_URL` wins when set (production points at the Render service).
 * - Falls back to `/api`, which Vite proxies to localhost:5000 in development.
 */
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 25000,
  headers: { 'Content-Type': 'application/json' },
});

// Attach the stored JWT to every request.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export default api;
