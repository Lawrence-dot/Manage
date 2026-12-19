import { api } from '../lib/api';

function attachDraft(data) {
  if (!data || typeof data !== 'object') return data;
  const am = data.assistantMessage;
  if (!am) return data;

  if (!am.draft && data.draft) am.draft = data.draft;
  if (!am.drafts && Array.isArray(data.drafts)) am.drafts = data.drafts;
  if (!am.draftId) {
    const d = data.draft || (Array.isArray(data.drafts) ? data.drafts[0] : null);
    if (d && (d.draftId || d.id)) am.draftId = d.draftId || d.id;
  }
  return data;
}

export const aiAdvisorService = {
  sendMessage: async (message, conversationId = null) => {
    const payload = { message };
    if (conversationId) payload.conversationId = conversationId;
    const { data } = await api.post('/ai-advisor/messages', payload);
    return attachDraft(data);
  },
  getConversations: async () => {
    const { data } = await api.get('/ai-advisor/conversations');
    return Array.isArray(data) ? data : data?.items || [];
  },
  getConversation: async (conversationId) => {
    const { data } = await api.get(`/ai-advisor/conversations/${conversationId}`);
    if (data?.messages) data.messages = data.messages.map(attachDraft);
    return data;
  },
  submitFeedback: async (conversationId, rating, comment = null) => {
    await api.post(`/ai-advisor/conversations/${conversationId}/feedback`, {
      rating,
      comment,
    });
  },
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