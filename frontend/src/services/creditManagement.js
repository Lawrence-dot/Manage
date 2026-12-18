import { api } from '../lib/api';

export const creditManagementService = {
  overview: async () => (await api.get('/credit-management/overview')).data,
};
