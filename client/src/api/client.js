import axios from 'axios';

const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';
const RAW_API_URL = (import.meta.env.VITE_API_URL || '').trim();
const API_BASE_URL = RAW_API_URL ? RAW_API_URL.replace(/\/+$/, '') : '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 120000,
  headers: { 'Content-Type': 'application/json' }
});

if (DEMO_MODE) {
  api.interceptors.request.use(config => {
    if (config.url.includes('/api/agent/approve')) {
      return Promise.reject({
        isDemoMock: true,
        data: {
          status: 'scheduled',
          selected_draft: 'Mocked in demo mode',
          schedule_time: new Date().toISOString()
        }
      });
    }
    return config;
  });
}

api.interceptors.request.use(config => {
  // Prevent accidental /api/api/* when both baseURL and request path include /api.
  if (typeof config.url === 'string') {
    const base = (config.baseURL || '').replace(/\/+$/, '');
    if (base.endsWith('/api') && config.url.startsWith('/api/')) {
      config.url = config.url.replace(/^\/api/, '');
    }
  }
  return config;
});

api.interceptors.response.use(
  res => res.data,
  err => {
    if (err.isDemoMock) return Promise.resolve(err.data);
    const msg = err.response?.data?.error || err.message;
    return Promise.reject(new Error(msg));
  }
);

export default api;
