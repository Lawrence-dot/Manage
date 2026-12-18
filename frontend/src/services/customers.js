import { api } from '../lib/api';

const normalize = (c) => c ? {
  ...c,
  phone: c.phoneNumber ?? c.phone ?? '',
  type: c.profileType === 'oneTime' ? 'one-time'
       : c.profileType === 'permanent' ? 'permanent'
       : (c.type ?? 'permanent'),
  creditLimit: c.creditLimit ?? null,
  creditScore: c.creditScore ?? c.score ?? null,
} : null;

export const customersService = {
  list: async (search) => {
    const { data } = await api.get('/customers', search ? { params: { search } } : undefined);
    const items = Array.isArray(data) ? data : (data?.items || []);
    return items.map(normalize);
  },
  get: async (id) => normalize((await api.get(`/customers/${id}`)).data),
  create: async ({ name, phone, permanent = true, creditLimit = null, notes = null }) => {
    const { data } = await api.post('/customers', {
      name,
      phoneNumber: phone || null,
      notes,
      profileType: permanent ? 'permanent' : 'oneTime',
      creditLimit: permanent ? creditLimit : null,
    });
    return normalize(data);
  },
  update: async (id, payload) => {
    const { data } = await api.put(`/customers/${id}`, {
      name: payload.name,
      phoneNumber: payload.phone ?? payload.phoneNumber ?? null,
      notes: payload.notes ?? null,
    });
    return normalize(data);
  },
  convertToPermanent: async (id) => normalize((await api.post(`/customers/${id}/convert`)).data),
  transactions: async (id, params = {}) => {
    const { data } = await api.get(`/customers/${id}/transactions`, { params });
    return { items: Array.isArray(data) ? data : (data?.items || []), totalCount: data?.totalCount ?? 0 };
  },
  creditScore: async (id) => (await api.get(`/customers/${id}/credit-score`)).data,
  recalculateScore: async (id) => (await api.post(`/customers/${id}/credit-score/recalculate`)).data,
  scoreHistory: async (id) => {
    const { data } = await api.get(`/customers/${id}/credit-score/history`);
    return Array.isArray(data) ? data : (data?.items || []);
  },
  updateCreditLimit: async (id, { creditLimit, note = null }) =>
    normalize((await api.put(`/customers/${id}/credit-limit`, { creditLimit, note })).data),
  creditLimitHistory: async (id) => {
    const { data } = await api.get(`/customers/${id}/credit-limit/history`);
    return Array.isArray(data) ? data : (data?.items || []);
  },
};
