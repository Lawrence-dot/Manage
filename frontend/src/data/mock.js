// src/data/mock.js
import { offsetDate } from '../lib/utils';

export const customers = [
  {
    id: 'cust-1', name: 'Adaeze Okonkwo', phone: '+234 803 123 4567',
    type: 'permanent', createdAt: '2024-06-15', creditLimit: 300000, creditScore: 720,
    scoreHistory: [
      { date: '2024-07-01', score: 680 }, { date: '2024-08-01', score: 700 },
      { date: '2024-09-01', score: 715 }, { date: '2024-10-01', score: 720 },
    ],
    limitHistory: [
      { date: '2024-06-15', limit: 200000, note: 'Initial limit' },
      { date: '2024-09-01', limit: 300000, note: 'Increased after 3 on-time payments' },
    ],
  },
  {
    id: 'cust-2', name: 'Tunde Bakare', phone: '+234 805 987 6543',
    type: 'permanent', createdAt: '2024-07-02', creditLimit: 200000, creditScore: 610,
    scoreHistory: [
      { date: '2024-08-01', score: 640 }, { date: '2024-09-01', score: 625 },
      { date: '2024-10-01', score: 610 },
    ],
    limitHistory: [{ date: '2024-07-02', limit: 200000, note: 'Initial limit' }],
  },
  {
    id: 'cust-3', name: 'Funmi Adeyemi', phone: '+234 810 222 3333',
    type: 'permanent', createdAt: '2024-05-20', creditLimit: 150000, creditScore: 750,
    scoreHistory: [
      { date: '2024-06-01', score: 720 }, { date: '2024-08-01', score: 740 },
      { date: '2024-10-01', score: 750 },
    ],
    limitHistory: [
      { date: '2024-05-20', limit: 100000, note: 'Initial limit' },
      { date: '2024-08-01', limit: 150000, note: 'Customer requested increase' },
    ],
  },
  {
    id: 'cust-4', name: 'Chinedu Okafor', phone: '+234 703 555 7788',
    type: 'permanent', createdAt: '2024-04-10', creditLimit: 400000, creditScore: 690,
    scoreHistory: [
      { date: '2024-05-01', score: 650 }, { date: '2024-07-01', score: 670 },
      { date: '2024-10-01', score: 690 },
    ],
    limitHistory: [{ date: '2024-04-10', limit: 400000, note: 'Initial limit' }],
  },
  {
    id: 'cust-5', name: 'Aisha Mohammed', phone: '+234 809 111 2244',
    type: 'permanent', createdAt: '2024-09-05', creditLimit: 250000, creditScore: 660,
    scoreHistory: [{ date: '2024-10-01', score: 660 }],
    limitHistory: [{ date: '2024-09-05', limit: 250000, note: 'Initial limit' }],
  },
  {
    id: 'cust-6', name: 'Baraka (walk-in)', phone: '',
    type: 'one-time', createdAt: offsetDate(-8), creditLimit: null, creditScore: null,
    scoreHistory: [], limitHistory: [],
  },
  {
    id: 'cust-7', name: 'Ngozi Eze', phone: '+234 803 444 5566',
    type: 'one-time', createdAt: offsetDate(-5), creditLimit: null, creditScore: null,
    scoreHistory: [], limitHistory: [],
  },
];

export const suppliers = [
  { id: 'supp-1', name: 'Lagos Wholesale Mart', phone: '+234 802 111 2233',
    type: 'permanent', createdAt: '2024-03-01', category: 'General goods' },
  { id: 'supp-2', name: 'Chief Emeka Supplies', phone: '+234 806 444 7788',
    type: 'permanent', createdAt: '2024-04-15', category: 'Provisions' },
  { id: 'supp-3', name: 'Balogun Textiles', phone: '+234 805 777 9900',
    type: 'permanent', createdAt: '2024-05-22', category: 'Fabric and clothing' },
  { id: 'supp-4', name: 'Iya Risi (walk-in)', phone: '',
    type: 'one-time', createdAt: offsetDate(-3) },
];

export const transactions = [
  { id: 'txn-1', kind: 'customer-credit', customerId: 'cust-1', amount: 200000,
    description: 'Fabric purchase', date: offsetDate(-20), dueDate: offsetDate(15), notes: '' },
  { id: 'txn-2', kind: 'customer-credit', customerId: 'cust-1', amount: 100000,
    description: 'Lace material', date: offsetDate(-60), dueDate: offsetDate(-40), notes: 'Paid in full' },
  { id: 'txn-3', kind: 'customer-credit', customerId: 'cust-2', amount: 150000,
    description: 'Bulk provisions', date: offsetDate(-45), dueDate: offsetDate(-15), notes: '' },
  { id: 'txn-4', kind: 'customer-credit', customerId: 'cust-3', amount: 80000,
    description: 'Ankara fabric (2 yards)', date: offsetDate(-70), dueDate: offsetDate(-50), notes: '' },
  { id: 'txn-5', kind: 'customer-credit', customerId: 'cust-4', amount: 250000,
    description: 'Wholesale rice bags', date: offsetDate(-15), dueDate: offsetDate(20), notes: '' },
  { id: 'txn-6', kind: 'customer-credit', customerId: 'cust-5', amount: 160000,
    description: 'Cosmetics stock', date: offsetDate(-12), dueDate: offsetDate(18), notes: '' },
  { id: 'txn-7', kind: 'customer-credit', customerId: 'cust-6', amount: 45000,
    description: 'Walk-in purchase', date: offsetDate(-8), dueDate: offsetDate(22), notes: 'One-time customer' },
  { id: 'txn-8', kind: 'customer-credit', customerId: 'cust-7', amount: 30000,
    description: 'Small goods', date: offsetDate(-5), dueDate: offsetDate(25), notes: 'One-time customer' },

  { id: 'stxn-1', kind: 'supplier-credit', supplierId: 'supp-1', amount: 250000,
    description: 'Wholesale goods', date: offsetDate(-22), dueDate: offsetDate(10), notes: '' },
  { id: 'stxn-2', kind: 'supplier-credit', supplierId: 'supp-2', amount: 180000,
    description: 'Provisions restock', date: offsetDate(-30), dueDate: offsetDate(3), notes: '' },
  { id: 'stxn-3', kind: 'supplier-credit', supplierId: 'supp-3', amount: 100000,
    description: 'Fabric bundle', date: offsetDate(-15), dueDate: offsetDate(20), notes: '' },
  { id: 'stxn-4', kind: 'supplier-credit', supplierId: 'supp-4', amount: 40000,
    description: 'One-time supplier purchase', date: offsetDate(-3), dueDate: offsetDate(27), notes: '' },
];

export const repayments = [
  { id: 'rep-1', transactionId: 'txn-1', amount: 20000, date: offsetDate(-8), note: 'Partial payment' },
  { id: 'rep-2', transactionId: 'txn-2', amount: 100000, date: offsetDate(-45), note: 'Paid in full' },
  { id: 'rep-3', transactionId: 'txn-3', amount: 30000, date: offsetDate(-20), note: 'Partial' },
  { id: 'rep-4', transactionId: 'txn-4', amount: 80000, date: offsetDate(-55), note: 'Paid in full' },
  { id: 'rep-5', transactionId: 'txn-5', amount: 20000, date: offsetDate(-3), note: 'Partial' },
  { id: 'rep-6', transactionId: 'txn-6', amount: 40000, date: offsetDate(-2), note: 'First installment' },
  { id: 'rep-7', transactionId: 'txn-7', amount: 45000, date: offsetDate(-4), note: 'Paid in full' },
  { id: 'rep-8', transactionId: 'txn-8', amount: 30000, date: offsetDate(-2), note: 'Paid in full' },
  { id: 'srep-1', transactionId: 'stxn-1', amount: 50000, date: offsetDate(-10), note: 'Partial' },
  { id: 'srep-2', transactionId: 'stxn-2', amount: 60000, date: offsetDate(-15), note: 'Partial' },
  { id: 'srep-3', transactionId: 'stxn-3', amount: 20000, date: offsetDate(-6), note: 'Partial' },
  { id: 'srep-4', transactionId: 'stxn-4', amount: 40000, date: offsetDate(-1), note: 'Paid in full' },
];

export const repaymentPlans = [
  {
    id: 'plan-1', name: 'Tunde Bakare — Bulk provisions', customerId: 'cust-2',
    transactionId: 'txn-3', totalAmount: 150000, frequency: 'monthly',
    installments: [
      { id: 'p1-i1', number: 1, amount: 30000, dueDate: offsetDate(-20), status: 'paid', paidDate: offsetDate(-20) },
      { id: 'p1-i2', number: 2, amount: 30000, dueDate: offsetDate(-5), status: 'missed' },
      { id: 'p1-i3', number: 3, amount: 30000, dueDate: offsetDate(10), status: 'upcoming' },
      { id: 'p1-i4', number: 4, amount: 30000, dueDate: offsetDate(25), status: 'upcoming' },
      { id: 'p1-i5', number: 5, amount: 30000, dueDate: offsetDate(40), status: 'upcoming' },
    ],
  },
  {
    id: 'plan-2', name: 'Aisha Mohammed — Cosmetics stock', customerId: 'cust-5',
    transactionId: 'txn-6', totalAmount: 160000, frequency: 'monthly',
    installments: [
      { id: 'p2-i1', number: 1, amount: 40000, dueDate: offsetDate(-2), status: 'paid', paidDate: offsetDate(-2) },
      { id: 'p2-i2', number: 2, amount: 40000, dueDate: offsetDate(28), status: 'upcoming' },
      { id: 'p2-i3', number: 3, amount: 40000, dueDate: offsetDate(58), status: 'upcoming' },
      { id: 'p2-i4', number: 4, amount: 40000, dueDate: offsetDate(88), status: 'upcoming' },
    ],
  },
];