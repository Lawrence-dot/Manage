import { api } from '../lib/api';

export const reportsService = {
  receivables: async (params = {}) => (await api.get('/reports/receivables', { params })).data,
  payables: async (params = {}) => (await api.get('/reports/payables', { params })).data,
  collections: async (params = {}) => (await api.get('/reports/collections', { params })).data,
  supplierPayments: async (params = {}) => (await api.get('/reports/supplier-payments', { params })).data,
  overdue: async (params = {}) => (await api.get('/reports/overdue', { params })).data,
  customerPerformance: async () => (await api.get('/reports/customer-performance')).data,
  cashFlow: async (params = {}) => (await api.get('/reports/cash-flow', { params })).data,
};
