import { aiAdvisorService } from './aiAdvisor';

// Legacy facade. New code should use aiAdvisorService directly.
export const advisorService = {
  ask: (question) => aiAdvisorService.sendMessage(question),
};