
import api from '../lib/api';

export const authService = {
  requestVerification: async (email) => {
    const response = await api.post(
      '/auth/registration/request-verification',
      { email }
    );

    return response.data;
  },

  confirmEmail: async ({ email, verificationCode }) => {
    const response = await api.post(
      '/auth/registration/confirm-email',
      {
        email,
        verificationCode,
      }
    );

    return response.data;
  },

  register: async (values) => {
    const response = await api.post(
      '/auth/register',
      values
    );

    return response.data;
  },

  login: async (values) => {
    const response = await api.post(
      '/auth/login',
      values
    );

    return response.data;
  },

  refresh: async () => {
    const response = await api.post('/auth/refresh');

    return response.data;
  },

  logout: async () => {
    const response = await api.post('/auth/logout');

    return response.data;
  },
};
