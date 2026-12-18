import { api } from '../lib/api';

const normalize = (t) => {
  const direction = t.direction ?? (t.kind === 'supplier-credit' ? 'payable' : 'receivable');
  const amount = t.amount ?? t.originalAmount ?? t.principal ?? 0;
  const paidAmount = t.paidAmount ?? t.totalPaid ?? 0;
  const remaining = t.remainingAmount ?? t.remaining ?? Math.max(0, amount - paidAmount);
  return {
    ...t,
    direction,
    kind: direction === 'payable' ? 'supplier-credit' : 'customer-credit',
    customerId: direction === 'receivable' ? (t.counterpartyId ?? t.customerId) : t.customerId,
    supplierId: direction === 'payable' ? (t.counterpartyId ?? t.supplierId) : t.supplierId,
    customerName: direction === 'receivable' ? (t.counterpartyName ?? t.customerName) : t.customerName,
    supplierName: direction === 'payable' ? (t.counterpartyName ?? t.supplierName) : t.supplierName,
    amount, paidAmount, remaining,
    date: t.transactionDateUtc ?? t.date,
    dueDate: t.dueDateUtc ?? t.dueDate,
  };
};

export const debtTransactionsService = {
  receivables: async () => {
    const { data } = await api.get('/debt-transactions/receivables');
    const items = Array.isArray(data) ? data : (data?.items || []);
    return items.map(normalize);
  },
  payables: async () => {
    const { data } = await api.get('/debt-transactions/payables');
    const items = Array.isArray(data) ? data : (data?.items || []);
    return items.map(normalize);
  },
  list: async () => {
    const [rec, pay] = await Promise.all([
      debtTransactionsService.receivables(),
      debtTransactionsService.payables(),
    ]);
    return [...rec, ...pay];
  },
  get: async (id) => normalize((await api.get(`/debt-transactions/${id}`)).data),
  create: async (txn) => {
    const path = txn.kind === 'supplier-credit'
      ? '/debt-transactions/payables'
      : '/debt-transactions/receivables';
    const payload = {
      amount: txn.amount,
      description: txn.description,
      transactionDateUtc: txn.date ? new Date(txn.date).toISOString() : new Date().toISOString(),
      dueDateUtc: txn.dueDate ? new Date(txn.dueDate).toISOString() : new Date().toISOString(),
      notes: txn.notes || null,
    };
    const partyId = txn.customerId || txn.supplierId || txn.counterpartyId;
    if (partyId) {
      payload.counterpartyId = partyId;
    } else {
      payload.counterpartyName = txn.counterpartyName || 'Walk-in';
      payload.counterpartyPhone = txn.counterpartyPhone || null;
      payload.saveAsPermanent = txn.saveAsPermanent ?? false;
    }
    const { data } = await api.post(path, payload);
    return normalize(data);
  },
  recordPayment: async (id, { amount, note = null, paidAtUtc }) => {
    const { data } = await api.post(`/debt-transactions/${id}/payments`, {
      amount,
      paidAtUtc: paidAtUtc || new Date().toISOString(),
      note,
    });
    return data;
  },
  addAdjustment: async (id, payload) =>
    (await api.post(`/debt-transactions/${id}/adjustments`, payload)).data,
  reverseAdjustment: async (id, adjustmentId, { reason }) =>
    (await api.post(`/debt-transactions/${id}/adjustments/${adjustmentId}/reverse`, { reason })).data,
  reverse: async (id, { reason }) =>
    (await api.post(`/debt-transactions/${id}/reverse`, { reason })).data,
};
