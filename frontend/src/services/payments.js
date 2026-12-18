import { api } from '../lib/api';

const normalize = (p) => ({
  ...p,
  transactionId: p.debtTransactionId ?? p.transactionId,
  amount: p.amount ?? 0,
  date: p.paidAtUtc ?? p.date,
  note: p.note ?? p.notes ?? '',
});

export const paymentsService = {
  list: async (params = {}) => {
    const { data } = await api.get('/payments', { params });
    const items = Array.isArray(data) ? data : (data?.items || []);
    return { items: items.map(normalize), totalCount: data?.totalCount ?? items.length };
  },
  get: async (id) => normalize((await api.get(`/payments/${id}`)).data),
  reverse: async (id, { reason }) =>
    (await api.post(`/payments/${id}/reverse`, { reason })).data,
};
