import { api } from '../lib/api';

export const auditLogsService = {
  list: async (params = {}) => {
    const { data } = await api.get('/audit-logs', { params });
    return {
      items: Array.isArray(data) ? data : (data?.items || []),
      totalCount: data?.totalCount ?? 0,
    };
  },
};
