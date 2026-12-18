// src/services/store.js
import {
  customers as initialCustomers,
  suppliers as initialSuppliers,
  transactions as initialTransactions,
  repayments as initialRepayments,
  repaymentPlans as initialPlans,
} from '../data/mock';

// In-memory store for the demo. Replace each service method with an
// Axios call to the real API when the backend is ready.
export const db = {
  customers: [...initialCustomers],
  suppliers: [...initialSuppliers],
  transactions: [...initialTransactions],
  repayments: [...initialRepayments],
  plans: [...initialPlans],
};

export const uid = (prefix) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;