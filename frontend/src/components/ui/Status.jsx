// src/components/ui/Status.jsx
import { cn } from '../../lib/utils';

const styles = {
  paid: 'text-success bg-success/10',
  partial: 'text-warning bg-warning/10',
  overdue: 'text-danger bg-danger/10',
  upcoming: 'text-muted bg-surface-2',
  active: 'text-accent bg-accent/10',
};

export function Status({ tone = 'upcoming', children }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs font-medium', styles[tone])}>
      {children}
    </span>
  );
}