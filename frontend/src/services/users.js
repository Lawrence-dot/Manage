import { api } from '../lib/api';

export const usersService = {
  me: async () => (await api.get('/users/me')).data,
  update: async ({ fullName, phoneNumber, language, imageUrl }) =>
    (await api.put('/users/me', { fullName, phoneNumber, language, imageUrl })).data,
  changePassword: async ({ currentPassword, newPassword }) =>
    (await api.put('/users/me/password', { currentPassword, newPassword })).data,
};
