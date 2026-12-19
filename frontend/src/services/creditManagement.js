// src/services/creditManagement.js
import { api } from '../lib/api';

const buildQuery = (params = {}) => {
  const q = {};
  if (params.fromUtc) q.fromUtc = params.fromUtc;
  if (params.toUtc) q.toUtc = params.toUtc;
  if (params.onlyWithActivityInPeriod !== undefined) {
    q.onlyWithActivityInPeriod = params.onlyWithActivityInPeriod;
  }
  if (params.hasCreditLimit !== undefined) q.hasCreditLimit = params.hasCreditLimit;
  if (params.sort) q.sort = params.sort;
  if (params.page) q.page = params.page;
  if (params.pageSize) q.pageSize = params.pageSize;
  return Object.keys(q).length > 0 ? { params: q } : undefined;
};

const normalizeEnvelope = (data) => {
  if (Array.isArray(data)) {
    return {
      items: data,
      totalCount: data.length,
      summary: null,
      page: 1,
      pageSize: data.length,
    };
  }
  const items = data?.items || data?.customers || [];
  return {
    items,
    totalCount: data?.totalCount ?? items.length,
    summary: data?.summary ?? null,
    page: data?.page ?? 1,
    pageSize: data?.pageSize ?? items.length,
  };
};

export const creditManagementService = {
  overviewWithSummary: async (params) => {
    const { data } = await api.get('/credit-management/overview', buildQuery(params));
    return normalizeEnvelope(data);
  },
  overview: async (params) => (await creditManagementService.overviewWithSummary(params)).items,
};