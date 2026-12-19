// src/services/customers.js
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
  /**
   * @param {string | {
   *   search?: string,
   *   fromUtc?: string,
   *   toUtc?: string,
   *   profileType?: 'permanent' | 'oneTime',
   *   page?: number,
   *   pageSize?: number,
   *   sort?: 'name' | 'outstanding' | 'lastActivity',
   *   onlyWithActivityInPeriod?: boolean,
   * }} params
   */
  list: async (params) => {
    // Support legacy `list('search string')` signature.
    if (typeof params === 'string') params = { search: params };
    params = params || {};

    const query = {};
    if (params.search) query.search = params.search;
    if (params.fromUtc) query.fromUtc = params.fromUtc;
    if (params.toUtc) query.toUtc = params.toUtc;
    if (params.profileType) query.profileType = params.profileType;
    if (params.page) query.page = params.page;
    if (params.pageSize) query.pageSize = params.pageSize;
    if (params.sort) query.sort = params.sort;
    if (params.onlyWithActivityInPeriod !== undefined) {
      query.onlyWithActivityInPeriod = params.onlyWithActivityInPeriod;
    }

    const { data } = await api.get(
      '/customers',
      Object.keys(query).length > 0 ? { params: query } : undefined
    );

    // Handle both response shapes: bare array (legacy) and paginated envelope
    const rawItems = Array.isArray(data) ? data : (data?.items || []);
    return rawItems.map(normalize);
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
    return {
      items: Array.isArray(data) ? data : (data?.items || []),
      totalCount: data?.totalCount ?? 0,
    };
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