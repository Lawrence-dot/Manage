// src/features/dashboard/dashboardHelpers.js

export const COLORS = {
  mint: '#21D19F',
  ocean: '#45B69C',
  accent: '#0E8F6E',
  blue: '#7293A0',
  lavender: '#A0A4B8',
  lavenderLight: '#D8DDEF',
  warning: '#B45309',
  danger: '#C73838',
};

export const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export const AGGREGATE_KEYS = [
  'totalAmount', 'totalReceivable', 'totalReceivables',
  'totalPayable', 'totalPayables', 'total', 'amount', 'sum', 'totalValue',
  'grandTotal', 'overallTotal', 'sumAmount', 'totalSum',
];

export const pick = (obj, ...keys) => {
  if (!obj || typeof obj !== 'object') return null;
  for (const k of keys) if (obj[k] != null) return obj[k];
  const lower = {};
  for (const [k, v] of Object.entries(obj)) lower[k.toLowerCase()] = v;
  for (const k of keys) {
    const v = lower[k.toLowerCase()];
    if (v != null) return v;
  }
  return null;
};

export function unwrap(data, depth = 0) {
  if (!data || depth > 3) return [];
  if (Array.isArray(data)) return data;
  if (typeof data !== 'object') return [];
  const keys = [
    'items', 'rows', 'entries', 'records', 'transactions',
    'months', 'periods', 'cashFlow', 'monthly', 'monthlyData',
    'monthlyActivity', 'monthlyCashFlow', 'activity', 'results',
    'list', 'series', 'data', 'values',
  ];
  for (const k of keys) {
    const v = data[k];
    if (v != null) {
      if (Array.isArray(v)) return v;
      if (typeof v === 'object') {
        const nested = unwrap(v, depth + 1);
        if (nested.length > 0) return nested;
      }
    }
  }
  return [];
}

export function getAmount(item) {
  if (!item || typeof item !== 'object') return null;
  const aliases = [
    'amount', 'originalAmount', 'principal', 'originalPrincipal',
    'totalAmount', 'debtAmount', 'transactionAmount', 'value',
    'creditAmount', 'principalAmount', 'debtValue', 'saleAmount',
    'receivableAmount', 'payableAmount', 'amountOwed',
  ];
  for (const key of aliases) {
    const v = item[key];
    if (v != null) {
      const n = Number(v);
      if (!Number.isNaN(n) && n > 0) return n;
    }
  }
  const lower = {};
  for (const [k, v] of Object.entries(item)) lower[k.toLowerCase()] = v;
  for (const key of aliases) {
    const v = lower[key.toLowerCase()];
    if (v != null) {
      const n = Number(v);
      if (!Number.isNaN(n) && n > 0) return n;
    }
  }
  const nested = item.transaction || item.debt || item.debtTransaction ||
    item.details || item.original || item.amounts;
  if (nested && typeof nested === 'object' && nested !== item) {
    const fromNested = getAmount(nested);
    if (fromNested != null) return fromNested;
  }
  const keyPattern = /(amount|principal|value|total|debt|price|sum)/i;
  let best = null;
  for (const [key, value] of Object.entries(item)) {
    const n = Number(value);
    if (!Number.isNaN(n) && n > 0 && keyPattern.test(key)) {
      if (best == null || n > best) best = n;
    }
  }
  return best;
}

export function pullAggregate(obj) {
  if (!obj || typeof obj !== 'object') return null;
  const top = pick(obj, ...AGGREGATE_KEYS);
  if (top != null && Number(top) > 0) return Number(top);
  for (const nestedKey of ['summary', 'totals', 'aggregates']) {
    const nested = obj[nestedKey];
    if (nested && typeof nested === 'object') {
      const v = pick(nested, ...AGGREGATE_KEYS);
      if (v != null && Number(v) > 0) return Number(v);
    }
  }
  return null;
}

export function sumAmounts(data) {
  if (!data) return { total: 0, count: 0 };
  if (Array.isArray(data)) {
    const total = data.reduce((s, r) => s + (getAmount(r) ?? 0), 0);
    return { total, count: data.length };
  }
  const arrayKeys = [
    'items', 'rows', 'entries', 'records', 'transactions',
    'receivables', 'payables', 'collections', 'payments', 'data',
  ];
  for (const key of arrayKeys) {
    if (Array.isArray(data[key])) {
      const items = data[key];
      const agg = pullAggregate(data);
      if (agg != null) {
        return {
          total: agg,
          count: items.length || pick(data, 'count', 'totalCount') || 0,
        };
      }
      if (items.length > 0) {
        const amounts = items.map(getAmount);
        const known = amounts.filter((a) => a != null);
        const total = known.reduce((s, a) => s + a, 0);
        return { total, count: items.length };
      }
    }
  }
  const agg = pullAggregate(data);
  const count = pick(data, 'count', 'totalCount', 'rowCount', 'itemCount') ?? 0;
  return { total: agg ?? 0, count: Number(count) || 0 };
}

export function mapCashFlowMonth(m) {
  if (!m || typeof m !== 'object') {
    return {
      month: '',
      newReceivables: 0, customerCollections: 0,
      newPayables: 0, supplierPayments: 0,
    };
  }
  const year = m.year;
  const monthNum = m.month;
  let label = '';
  if (year && monthNum) {
    label = `${MONTH_NAMES[monthNum - 1] ?? monthNum} '${String(year).slice(-2)}`;
  } else if (monthNum) {
    label = MONTH_NAMES[monthNum - 1] ?? String(monthNum);
  } else if (m.label || m.monthName || m.period) {
    label = m.label ?? m.monthName ?? m.period;
  }
  return {
    month: label,
    newReceivables: Number(m.newReceivables) || 0,
    customerCollections: Number(m.customerCollections) || 0,
    newPayables: Number(m.newPayables) || 0,
    supplierPayments: Number(m.supplierPayments) || 0,
  };
}