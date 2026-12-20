// src/services/auth.js
import { api } from '../lib/api';

const OPEN = { _skipAuth: true, withCredentials: true };

export const authService = {
  // ---- Registration flow ----
  requestVerification: async (email) => {
    const { data } = await api.post(
      '/auth/registration/request-verification',
      { email },
      OPEN
    );
    return data;
  },

  confirmEmail: async ({ email, code }) => {
    const { data } = await api.post(
      '/auth/registration/confirm-email',
      { email, VerificationCode: code },
      OPEN
    );
    return data;
  },

  register: async (payload) => {
    const { data } = await api.post('/auth/register', payload, OPEN);
    return data;
  },

  // ---- Existing auth ----
  login: async (payload) => {
    const { data } = await api.post('/auth/login', payload, OPEN);
    return data;
  },

  refresh: async () => {
    const { data } = await api.post('/auth/refresh', null, OPEN);
    return data;
  },

  logout: async () => {
    await api.post('/auth/logout', null, OPEN);
  },
};