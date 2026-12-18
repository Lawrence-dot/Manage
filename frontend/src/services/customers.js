// src/services/customers.js
import { db, uid } from './store';

export const customersService = {
  list: async () => [...db.customers],
  get: async (id) => db.customers.find((c) => c.id === id) || null,
  create: async ({ name, phone = '', permanent = true, creditLimit = null }) => {
    const customer = {
      id: uid('cust'),
      name: name.trim() || 'Unnamed customer',
      phone,
      type: permanent ? 'permanent' : 'one-time',
      createdAt: new Date().toISOString().slice(0, 10),
      creditLimit: permanent ? creditLimit : null,
      creditScore: null,
      scoreHistory: [],
      limitHistory: permanent
        ? [{ date: new Date().toISOString().slice(0, 10), limit: creditLimit || 0, note: 'Initial limit' }]
        : [],
    };
    db.customers.push(customer);
    return customer;
  },
  convertToPermanent: async (id, { creditLimit = 100000 } = {}) => {
    const customer = db.customers.find((c) => c.id === id);
    if (!customer) throw new Error('Customer not found');
    if (customer.type === 'permanent') return customer;
    customer.type = 'permanent';
    customer.creditLimit = creditLimit;
    customer.limitHistory = [{
      date: new Date().toISOString().slice(0, 10),
      limit: creditLimit,
      note: 'Converted from one-time customer',
    }];
    customer.scoreHistory = [];
    return customer;
  },
  updateCreditLimit: async (id, newLimit, note = 'Manual adjustment') => {
    const customer = db.customers.find((c) => c.id === id);
    if (!customer) throw new Error('Customer not found');
    customer.creditLimit = newLimit;
    customer.limitHistory = [
      ...(customer.limitHistory || []),
      { date: new Date().toISOString().slice(0, 10), limit: newLimit, note },
    ];
    return customer;
  },
};