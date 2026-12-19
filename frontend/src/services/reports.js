// src/services/reports.js
import { api } from '../lib/api';
import { downloadBlob, filenameFromDisposition, todayStamp } from '../lib/download';

const VALID_TYPES = new Set([
  'receivables',
  'payables',
  'collections',
  'supplier-payments',
  'overdue',
  'customer-performance',
  'cash-flow',
]);

export const reportsService = {
  receivables: async (params = {}) => (await api.get('/reports/receivables', { params })).data,
  payables: async (params = {}) => (await api.get('/reports/payables', { params })).data,
  collections: async (params = {}) => (await api.get('/reports/collections', { params })).data,
  supplierPayments: async (params = {}) => (await api.get('/reports/supplier-payments', { params })).data,
  overdue: async (params = {}) => (await api.get('/reports/overdue', { params })).data,
  customerPerformance: async (params = {}) => (await api.get('/reports/customer-performance', { params })).data,
  cashFlow: async (params = {}) => (await api.get('/reports/cash-flow', { params })).data,

  /** Existing CSV export — kept intact. format defaults to csv on the backend. */
  exportCsv: async (reportType, params = {}) => {
    const { data } = await api.get(`/reports/${reportType}/export`, {
      params: { ...params, format: 'csv' },
      responseType: 'blob',
    });
    return data;
  },

  /**
   * PDF export for a report.
   * Downloads the file in-place and returns { filename } for a success toast.
   */
  exportPdf: async (reportType, params = {}) => {
    if (!VALID_TYPES.has(reportType)) {
      throw new Error(`Unknown report type: ${reportType}`);
    }
    const response = await api.get(`/reports/${reportType}/export`, {
      params: { ...params, format: 'pdf' },
      responseType: 'blob',
    });
    const fallback = `lmanage-${reportType}-${todayStamp()}.pdf`;
    const filename = filenameFromDisposition(response.headers, fallback);
    const blob = new Blob([response.data], { type: 'application/pdf' });
    downloadBlob(blob, filename);
    return { filename };
  },

  /**
   * CSV export that triggers the download (for the Reports page button).
   * Keeps backwards-compat with the old return-a-blob shape.
   */
  downloadCsv: async (reportType, params = {}) => {
    if (!VALID_TYPES.has(reportType)) {
      throw new Error(`Unknown report type: ${reportType}`);
    }
    const response = await api.get(`/reports/${reportType}/export`, {
      params: { ...params, format: 'csv' },
      responseType: 'blob',
    });
    const fallback = `lmanage-${reportType}-${todayStamp()}.csv`;
    const filename = filenameFromDisposition(response.headers, fallback);
    const blob = new Blob([response.data], { type: 'text/csv' });
    downloadBlob(blob, filename);
    return { filename };
  },
};