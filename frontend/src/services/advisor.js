import { aiAdvisorService } from './aiAdvisor';

export const advisorService = {
  ask: (question) => aiAdvisorService.send({ message: question }),
};
