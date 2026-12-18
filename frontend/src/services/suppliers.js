import { api } from '../lib/api';

const normalize = (s) => s ? {
  ...s,
  phone: s.phoneNumber ?? s.phone ?? '',
  type: s.profileType === 'oneTime' ? 'one-time'
       : s.profileType === 'permanent' ? 'permanent'
       : (s.type ?? 'permanent'),
} : null;

export const suppliersService = {
  list: async (search) => {
    const { data } = await api.get('/suppliers', search ? { params: { search } } : undefined);
    const items = Array.isArray(data) ? data : (data?.items || []);
    return items.map(normalize);
  },
  get: async (id) => normalize((await api.get(`/suppliers/${id}`)).data),
  create: async ({ name, phone, permanent = true, notes = null }) => {
    const { data } = await api.post('/suppliers', {
      name,
      phoneNumber: phone || null,
      notes,
      profileType: permanent ? 'permanent' : 'oneTime',
    });
    return normalize(data);
  },
  update: async (id, payload) => {
    const { data } = await api.put(`/suppliers/${id}`, {
      name: payload.name,
      phoneNumber: payload.phone ?? payload.phoneNumber ?? null,
      notes: payload.notes ?? null,
    });
    return normalize(data);
  },
  convertToPermanent: async (id) => normalize((await api.post(`/suppliers/${id}/convert`)).data),
  transactions: async (id, params = {}) => {
    const { data } = await api.get(`/suppliers/${id}/transactions`, { params });
    return { items: Array.isArray(data) ? data : (data?.items || []), totalCount: data?.totalCount ?? 0 };
  },
};
