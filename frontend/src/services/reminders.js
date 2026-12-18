import { api } from '../lib/api';

export const remindersService = {
  list: async (params = {}) => {
    const { data } = await api.get('/reminders', { params });
    return Array.isArray(data) ? data : (data?.items || []);
  },
  get: async (id) => (await api.get(`/reminders/${id}`)).data,
  create: async (payload) => (await api.post('/reminders', payload)).data,
  send: async (id) => (await api.post(`/reminders/${id}/send`)).data,
  cancel: async (id) => (await api.post(`/reminders/${id}/cancel`)).data,
};
