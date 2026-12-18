import { api } from '../lib/api';

const normalizeResponse = (data) => ({
  answer: data.answer ?? data.message ?? data.response ?? data.content ?? data.reply ?? '',
  references: data.references ?? data.citations ?? data.sources ?? [],
  followUps: data.followUps ?? data.suggestedQuestions ?? data.suggestions ?? [],
  provider: data.provider ?? data.providerName ?? 'RulesBasedAdvisor',
  conversationId: data.conversationId ?? data.id,
});

export const aiAdvisorService = {
  send: async ({ message, conversationId }) => {
    const payload = { message };
    if (conversationId) payload.conversationId = conversationId;
    const { data } = await api.post('/ai-advisor/messages', payload);
    return normalizeResponse(data);
  },
  conversations: async () => {
    const { data } = await api.get('/ai-advisor/conversations');
    return Array.isArray(data) ? data : (data?.items || []);
  },
  conversation: async (id) => (await api.get(`/ai-advisor/conversations/${id}`)).data,
  feedback: async (conversationId, { rating, comment }) =>
    (await api.post(`/ai-advisor/conversations/${conversationId}/feedback`, { rating, comment })).data,
};
