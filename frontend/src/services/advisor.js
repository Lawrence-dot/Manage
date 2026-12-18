// src/services/advisor.js
export const advisorService = {
  ask: async (question) => {
    await new Promise((r) => setTimeout(r, 600));
    const q = question.toLowerCase();

    if (q.includes('supplier') && (q.includes('owe') || q.includes('pay'))) {
      return {
        answer: 'You currently owe ₦400,000 to 3 suppliers. The largest balance is ₦200,000 to Lagos Wholesale Mart.',
        references: [
          { label: 'Lagos Wholesale Mart', detail: '₦200,000 outstanding, due in 10 days' },
          { label: 'Chief Emeka Supplies', detail: '₦120,000 outstanding, due in 3 days' },
          { label: 'Balogun Textiles', detail: '₦80,000 outstanding, due in 20 days' },
        ],
        followUps: [
          'Which supplier should I pay first?',
          'How much should I reserve for supplier payments?',
        ],
      };
    }
    if (q.includes('overdue') || q.includes('follow up')) {
      return {
        answer: 'One customer has an overdue payment: Tunde Bakare owes ₦120,000, 15 days past due.',
        references: [
          { label: 'Tunde Bakare', detail: '₦120,000 overdue by 15 days · last payment 20 days ago' },
        ],
        followUps: [
          "What is Tunde's repayment history?",
          'Show me all customers with missed payments',
        ],
      };
    }
    if (q.includes('afford') || q.includes('credit')) {
      return {
        answer: 'Your net position is +₦250,000 (receivables ₦650,000 − payables ₦400,000). You have ₦150,000 available cash. Taking on more than ₦100,000 in new supplier credit would leave little buffer.',
        references: [],
        followUps: [
          'Which customers owe me the most?',
          'Show me my cash flow overview',
        ],
      };
    }
    if (q.includes('on time') || q.includes('consistently')) {
      return {
        answer: 'Funmi Adeyemi (750) and Adaeze Okonkwo (720) have the strongest repayment records. Funmi has paid in full on 3 out of 3 transactions.',
        references: [
          { label: 'Funmi Adeyemi', detail: 'Score 750 · 3/3 on-time payments' },
          { label: 'Adaeze Okonkwo', detail: 'Score 720 · improving trend' },
        ],
        followUps: ['What credit limits do you recommend for them?'],
      };
    }
    return {
      answer: 'I can help with questions about your customers, suppliers, debts and cash position. Try asking about overdue payments or what you owe suppliers.',
      references: [],
      followUps: [
        'How much do I owe my suppliers?',
        'Which customers have overdue payments?',
      ],
    };
  },
};