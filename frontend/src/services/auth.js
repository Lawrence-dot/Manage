// src/services/auth.js
import { api } from '../lib/api';

export const authService = {
  register: async (payload) => {
    const { data } = await api.post('/auth/register', payload, { _skipAuth: true });
    return data;
  },
  login: async (payload) => {
    const { data } = await api.post('/auth/login', payload, { _skipAuth: true });
    return data;
  },
  refresh: async () => {
    const { data } = await api.post('/auth/refresh', null, { _skipAuth: true });
    return data;
  },
  logout: async () => {
    await api.post('/auth/logout', null, { _skipAuth: true });
  },
};