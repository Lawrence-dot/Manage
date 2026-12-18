// src/lib/utils.js
import clsx from 'clsx';

export const cn = (...a) => clsx(a);

export const formatNaira = (value, { compact = false } = {}) => {
  const n = Number(value) || 0;
  const abs = Math.abs(n);
  if (compact && abs >= 1_000_000) return `₦${(n / 1_000_000).toFixed(1)}M`;
  if (compact && abs >= 1_000) return `₦${Math.round(n / 1_000)}k`;
  return `₦${n.toLocaleString('en-NG', { maximumFractionDigits: 0 })}`;
};

export const formatDate = (d) => {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const formatDateShort = (d) => {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });
};

export const daysUntil = (d) => {
  if (!d) return null;
  return Math.ceil((new Date(d) - new Date()) / 86_400_000);
};

export const relativeDue = (d) => {
  const days = daysUntil(d);
  if (days === null) return '';
  if (days < -1) return `${Math.abs(days)}d overdue`;
  if (days === -1) return '1d overdue';
  if (days === 0) return 'Due today';
  if (days === 1) return 'Due tomorrow';
  return `Due in ${days}d`;
};

export const offsetDate = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};
