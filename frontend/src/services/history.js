// src/services/history.js
import { api } from '../lib/api';

const normalize = (e) => {
  const kind = String(e.kind ?? e.type ?? e.eventType ?? '').toLowerCase();
  let normalizedKind = 'unknown';
  if (kind.includes('receivable') && (kind.includes('creat') || kind.includes('given') || kind.includes('new'))) {
    normalizedKind = 'receivable-created';
  } else if (kind.includes('collection') || (kind.includes('receivable') && kind.includes('pay'))) {
    normalizedKind = 'receivable-payment';
  } else if (kind.includes('payable') && (kind.includes('creat') || kind.includes('receiv') || kind.includes('new'))) {
    normalizedKind = 'payable-created';
  } else if (kind.includes('supplier') && kind.includes('pay')) {
    normalizedKind = 'payable-payment';
  } else if (e.kind === 'receivable-created' || e.kind === 'receivable-payment' ||
             e.kind === 'payable-created' || e.kind === 'payable-payment') {
    normalizedKind = e.kind;
  }

  return {
    ...e,
    kind: normalizedKind,
    amount: Number(e.amount ?? e.totalAmount ?? 0) || 0,
    date: e.occurredAtUtc ?? e.date ?? e.transactionDateUtc ?? e.paidAtUtc ?? e.createdAtUtc,
    counterpartyName: e.counterpartyName ?? e.customerName ?? e.supplierName ?? '—',
    counterpartyId: e.counterpartyId ?? e.customerId ?? e.supplierId,
    description: e.description ?? e.note ?? '',
  };
};

const buildQuery = (params = {}) => {
  const q = {};
  if (params.fromUtc) q.fromUtc = params.fromUtc;
  if (params.toUtc) q.toUtc = params.toUtc;
  if (params.kind) q.kind = params.kind; // comma-separated list
  if (params.search) q.search = params.search;
  if (params.page) q.page = params.page;
  if (params.pageSize) q.pageSize = params.pageSize;
  if (params.sort) q.sort = params.sort;
  return Object.keys(q).length > 0 ? { params: q } : undefined;
};

export const historyService = {
  list: async (params) => {
    const { data } = await api.get('/history', buildQuery(params));
    if (Array.isArray(data)) {
      return {
        items: data.map(normalize),
        totalCount: data.length,
        summary: null,
        page: 1,
        pageSize: data.length,
      };
    }
    return {
      items: (data?.items || []).map(normalize),
      totalCount: data?.totalCount ?? 0,
      summary: data?.summary ?? null,
      page: data?.page ?? 1,
      pageSize: data?.pageSize ?? 100,
    };
  },
};