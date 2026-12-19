// src/services/history.js
import { api } from '../lib/api';
import { downloadBlob, filenameFromDisposition, todayStamp } from '../lib/download';

const VALID_KINDS = new Set([
  'receivable-created',
  'receivable-payment',
  'payable-created',
  'payable-payment',
]);

const normalize = (e) => {
  const kind = VALID_KINDS.has(e.kind) ? e.kind
    : VALID_KINDS.has(e.eventType) ? e.eventType
    : e.kind ?? 'receivable-created';

  return {
    id: e.id,
    kind,
    occurredAtUtc: e.occurredAtUtc ?? e.date ?? e.createdAtUtc,
    counterpartyId: e.counterpartyId ?? null,
    counterpartyName: e.counterpartyName ?? e.customerName ?? e.supplierName ?? '—',
    amount: Number(e.amount ?? 0) || 0,
    description: e.description ?? e.note ?? '',
    referenceTransactionId: e.referenceTransactionId ?? e.transactionId ?? null,
    direction: e.direction ?? (kind.startsWith('receivable') ? 'receivable' : 'payable'),
  };
};

const buildQuery = (params = {}) => {
  const q = {};
  if (params.fromUtc) q.fromUtc = params.fromUtc;
  if (params.toUtc) q.toUtc = params.toUtc;
  if (params.kind) {
    q.kind = Array.isArray(params.kind) ? params.kind.join(',') : params.kind;
  }
  if (params.search) q.search = params.search;
  if (params.page) q.page = params.page;
  if (params.pageSize) q.pageSize = params.pageSize;
  if (params.sort) q.sort = params.sort;
  return q;
};

export const historyService = {
  list: async (params = {}) => {
    const { data } = await api.get('/history', { params: buildQuery(params) });
    if (Array.isArray(data)) {
      return {
        items: data.map(normalize),
        totalCount: data.length,
        page: 1,
        pageSize: data.length,
        summary: null,
      };
    }
    return {
      items: (data?.items || []).map(normalize),
      totalCount: data?.totalCount ?? 0,
      page: data?.page ?? 1,
      pageSize: data?.pageSize ?? 50,
      summary: data?.summary ?? null,
    };
  },

  exportPdf: async (params = {}) => {
    const q = buildQuery({
      fromUtc: params.fromUtc,
      toUtc: params.toUtc,
      kind: params.kind,
      search: params.search,
      sort: params.sort,
    });
    const response = await api.get('/history/export/pdf', {
      params: q,
      responseType: 'blob',
    });
    const fallback = `lmanage-financial-history-${todayStamp()}.pdf`;
    const filename = filenameFromDisposition(response.headers, fallback);
    const blob = new Blob([response.data], { type: 'application/pdf' });
    downloadBlob(blob, filename);
    return { filename };
  },
};
