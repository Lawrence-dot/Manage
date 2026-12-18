import { api } from '../lib/api';

export const dashboardService = {
  summary: async () => (await api.get('/dashboard/summary')).data,
  recentActivity: async (take = 15) => {
    const { data } = await api.get('/dashboard/recent-activity', { params: { take } });
    return Array.isArray(data) ? data : (data?.items || []);
  },
  cashFlow: async (months = 6) => {
    const { data } = await api.get('/dashboard/cash-flow', { params: { months } });
    return Array.isArray(data) ? data : (data?.items || data?.months || []);
  },
  attentionItems: async (daysAhead = 7) =>
    (await api.get('/dashboard/attention-items', { params: { daysAhead } })).data,
};
