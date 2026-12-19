// src/services/debtTransactions.js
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
    counterpartyId: t.counterpartyId ?? (direction === 'payable' ? t.supplierId : t.customerId),
    counterpartyName: t.counterpartyName ?? t.customerName ?? t.supplierName,
    amount, paidAmount, remaining,
    date: t.transactionDateUtc ?? t.date,
    dueDate: t.dueDateUtc ?? t.dueDate,
    status: t.status ?? null,
    daysOverdue: t.daysOverdue ?? null,
    lastPaymentAtUtc: t.lastPaymentAtUtc ?? null,
  };
};

const buildQuery = (params = {}) => {
  const q = {};
  if (params.fromUtc) q.fromUtc = params.fromUtc;
  if (params.toUtc) q.toUtc = params.toUtc;
  if (params.dateField) q.dateField = params.dateField;
  if (params.status) q.status = params.status;
  if (params.page) q.page = params.page;
  if (params.pageSize) q.pageSize = params.pageSize;
  if (params.sort) q.sort = params.sort;
  return Object.keys(q).length > 0 ? { params: q } : undefined;
};

const unwrapList = (data) => {
  if (Array.isArray(data)) {
    return { items: data.map(normalize), totalCount: data.length, summary: null };
  }
  const items = (data?.items || []).map(normalize);
  return {
    items,
    totalCount: data?.totalCount ?? items.length,
    summary: data?.summary ?? null,
    page: data?.page ?? 1,
    pageSize: data?.pageSize ?? items.length,
  };
};

export const debtTransactionsService = {
  receivablesWithSummary: async (params) => {
    const { data } = await api.get('/debt-transactions/receivables', buildQuery(params));
    return unwrapList(data);
  },
  payablesWithSummary: async (params) => {
    const { data } = await api.get('/debt-transactions/payables', buildQuery(params));
    return unwrapList(data);
  },

  receivables: async (params) => (await debtTransactionsService.receivablesWithSummary(params)).items,
  payables: async (params) => (await debtTransactionsService.payablesWithSummary(params)).items,
  list: async (params) => {
    const [rec, pay] = await Promise.all([
      debtTransactionsService.receivables(params),
      debtTransactionsService.payables(params),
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