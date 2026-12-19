// src/services/notifications.js
import { api } from '../lib/api';

const normalize = (n) => ({
  ...n,
  title: n.title ?? n.subject ?? n.message ?? '',
  description: n.description ?? n.body ?? n.messageText ?? '',
  date: n.createdAtUtc ?? n.date ?? n.createdAt,
  severity: n.severity ?? (n.type?.includes('overdue') ? 'danger' : 'warning'),
});

export const notificationsService = {
  list: async (params = {}) => {
    const { data } = await api.get('/notifications', { params });
    const items = Array.isArray(data) ? data : (data?.items || []);
    return items.map(normalize);
  },
  unreadCount: async () => {
    const { data } = await api.get('/notifications/unread-count');
    return typeof data === 'number' ? data : (data?.count ?? data?.unreadCount ?? 0);
  },
  markRead: async (id) => (await api.post(`/notifications/${id}/read`)).data,
  markAllRead: async (id) => (await api.post('/notifications/read-all')).data,
  getPreferences: async () => (await api.get('/notification-preferences')).data,
  updatePreferences: async (prefs) => (await api.put('/notification-preferences', prefs)).data,
};
