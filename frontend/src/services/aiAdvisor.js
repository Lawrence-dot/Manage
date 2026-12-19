import { api } from '../lib/api';

export const aiAdvisorService = {
  sendMessage: async (message, conversationId = null) => {
    const payload = { message };
    if (conversationId) payload.conversationId = conversationId;
    const { data } = await api.post('/ai-advisor/messages', payload);
    return data;
  },
  getConversations: async () => {
    const { data } = await api.get('/ai-advisor/conversations');
    return Array.isArray(data) ? data : data?.items || [];
  },
  getConversation: async (conversationId) => {
    const { data } = await api.get(`/ai-advisor/conversations/${conversationId}`);
    return data;
  },
  submitFeedback: async (conversationId, rating, comment = null) => {
    await api.post(`/ai-advisor/conversations/${conversationId}/feedback`, {
      rating,
      comment,
    });
  },

  // Transaction drafts
  getDraft: async (draftId) => {
    const { data } = await api.get(`/ai-advisor/drafts/${draftId}`);
    return data;
  },
  confirmDraft: async (draftId) => {
    const { data } = await api.post(`/ai-advisor/drafts/${draftId}/confirm`);
    return data;
  },
  cancelDraft: async (draftId) => {
    const { data } = await api.post(`/ai-advisor/drafts/${draftId}/cancel`);
    return data;
  },
};