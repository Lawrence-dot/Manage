import { api } from '../lib/api';

const normalizeResponse = (data) => ({
  answer:
    data.answer ?? data.message ?? data.response ??
    data.content ?? data.reply ?? data.text ?? '',
  references:
    data.references ?? data.citations ?? data.sources ?? data.context ?? [],
  followUps:
    data.followUps ?? data.suggestedQuestions ?? data.suggestions ?? [],
  provider:
    data.provider ?? data.providerName ?? data.model ?? 'GroqAdvisor',
  conversationId: data.conversationId ?? data.id,
});

export const aiAdvisorService = {
  /** Primary chat endpoint. */
  send: async ({ message, conversationId }) => {
    const payload = { message };
    if (conversationId) payload.conversationId = conversationId;
    const { data } = await api.post('/ai-advisor/chat', payload);
    return normalizeResponse(data);
  },

  /** Legacy path — kept for backwards compatibility if `/chat` isn't wired yet. */
  sendLegacy: async ({ message, conversationId }) => {
    const payload = { message };
    if (conversationId) payload.conversationId = conversationId;
    const { data } = await api.post('/ai-advisor/messages', payload);
    return normalizeResponse(data);
  },

  conversations: async () => {
    const { data } = await api.get('/ai-advisor/conversations');
    return Array.isArray(data) ? data : data?.items || [];
  },
  conversation: async (id) => (await api.get(`/ai-advisor/conversations/${id}`)).data,
  feedback: async (conversationId, { rating, comment }) =>
    (await api.post(`/ai-advisor/conversations/${conversationId}/feedback`, { rating, comment })).data,
};