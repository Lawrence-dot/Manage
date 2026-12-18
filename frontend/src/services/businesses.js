import { api } from '../lib/api';

export const businessesService = {
  current: async () => (await api.get('/businesses/current')).data,
  update: async ({ name, currency, phoneNumber, address }) =>
    (await api.put('/businesses/current', { name, currency, phoneNumber, address })).data,
};
