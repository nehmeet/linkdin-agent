import api from './client';

export const getAuthStatus = () => api.get('/auth/status');
export const saveWebhookAuth = (data) => api.post('/auth/webhook', data);
export const disconnect = () => api.delete('/auth/disconnect');
