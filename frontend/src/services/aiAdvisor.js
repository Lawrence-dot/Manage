import { api } from '../lib/api';

export const aiAdvisorService = {
  /**
   * Send a chat message.
   * Pass `conversationId = null` for a new conversation, or the ID returned
   * by a previous send to continue that conversation.
   *
   * Returns `AdvisorAnswerResponse`:
   *   { conversationId, userMessage, assistantMessage,
   *     totalReceivables, totalPayables, overdueReceivables,
   *     upcomingPayables, provider }
   */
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
};