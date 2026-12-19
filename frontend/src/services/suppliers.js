// src/services/suppliers.js
import { api } from '../lib/api';

const normalize = (s) => s ? {
  ...s,
  phone: s.phoneNumber ?? s.phone ?? '',
  type: s.profileType === 'oneTime' ? 'one-time'
       : s.profileType === 'permanent' ? 'permanent'
       : (s.type ?? 'permanent'),
  currentOutstanding: s.currentOutstanding ?? null,
  creditReceivedInPeriod: s.creditReceivedInPeriod ?? null,
  paidInPeriod: s.paidInPeriod ?? null,
  activityCountInPeriod: s.activityCountInPeriod ?? null,
  lastActivityAtUtc: s.lastActivityAtUtc ?? null,
} : null;

const buildQuery = (params = {}) => {
  const q = {};
  if (params.search) q.search = params.search;
  if (params.fromUtc) q.fromUtc = params.fromUtc;
  if (params.toUtc) q.toUtc = params.toUtc;
  if (params.profileType) q.profileType = params.profileType;
  if (params.page) q.page = params.page;
  if (params.pageSize) q.pageSize = params.pageSize;
  if (params.sort) q.sort = params.sort;
  if (params.onlyWithActivityInPeriod !== undefined) {
    q.onlyWithActivityInPeriod = params.onlyWithActivityInPeriod;
  }
  return Object.keys(q).length > 0 ? { params: q } : undefined;
};

const normalizeEnvelope = (data) => {
  if (Array.isArray(data)) {
    return {
      items: data.map(normalize),
      totalCount: data.length,
      summary: null,
      page: 1,
      pageSize: data.length,
    };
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

export const suppliersService = {
  /** Legacy — returns array for existing callers (TransactionModal, etc.). */
  list: async (params) => {
    if (typeof params === 'string') params = { search: params };
    const { data } = await api.get('/suppliers', buildQuery(params));
    return normalizeEnvelope(data).items;
  },

  /** Full envelope for pages that want summary + pagination. */
  listWithSummary: async (params) => {
    if (typeof params === 'string') params = { search: params };
    const { data } = await api.get('/suppliers', buildQuery(params));
    return normalizeEnvelope(data);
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
  convertToPermanent: async (id) =>
    normalize((await api.post(`/suppliers/${id}/convert`)).data),
  transactions: async (id, params = {}) => {
    const { data } = await api.get(`/suppliers/${id}/transactions`, { params });
    return {
      items: Array.isArray(data) ? data : (data?.items || []),
      totalCount: data?.totalCount ?? 0,
    };
  },
};