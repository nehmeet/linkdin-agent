import api from './client';

export const buildIndex = (posts) => api.post('/memory/build-index', { posts });
export const getMemoryStatus = () => api.get('/memory/status');
