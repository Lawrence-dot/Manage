import { api } from '../lib/api';

const normalizeInstallment = (i) => ({
  ...i,
  number: i.installmentNumber ?? i.number,
  amount: i.amount ?? 0,
  dueDate: i.dueDateUtc ?? i.dueDate,
  status: (i.status ?? 'upcoming').toLowerCase(),
  paidDate: i.paidAtUtc ?? i.paidDate,
});

const normalizePlan = (p) => ({
  ...p,
  name: p.title ?? p.name,
  customerId: p.customerId ?? p.counterpartyId,
  totalAmount: p.totalAmount ?? p.amount ?? 0,
  frequency: (p.frequency ?? 'monthly').toLowerCase(),
  installments: (p.installments || []).map(normalizeInstallment),
});

export const repaymentPlansService = {
  list: async (status) => {
    const { data } = await api.get('/repayment-plans', status ? { params: { status } } : undefined);
    const items = Array.isArray(data) ? data : (data?.items || []);
    return items.map(normalizePlan);
  },
  get: async (id) => normalizePlan((await api.get(`/repayment-plans/${id}`)).data),
  create: async ({ transactionId, title, frequency, installments, notes }) => {
    const { data } = await api.post('/repayment-plans', {
      transactionId, title, frequency, installments, notes,
    });
    return normalizePlan(data);
  },
  update: async (id, { title, notes }) =>
    (await api.put(`/repayment-plans/${id}`, { title, notes })).data,
  recordPayment: async (planId, installmentId, { amount, paidAtUtc }) =>
    (await api.post(
      `/repayment-plans/${planId}/installments/${installmentId}/payments`,
      { amount, paidAtUtc: paidAtUtc || new Date().toISOString() }
    )).data,
  cancel: async (id) => (await api.post(`/repayment-plans/${id}/cancel`)).data,
};
