// src/components/ui/index.jsx
export { Button } from './Button';
export { Field, Input, Textarea, Select } from './Field';
export { Modal } from './Modal';
export { Status } from './Status';
export { ConfirmDialog } from './ConfirmDialog';
export { Dropdown } from './Dropdown';
export { SearchInput } from './SearchInput';
export { OtpInput } from './OtpInput';  
export { AnimatedCounter } from './AnimatedCounter';
export { Reveal, RevealList, RevealItem } from './Reveal';

import { cn } from '../../lib/utils';

export function PageHeader({ title, description, actions }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-display text-ink">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, hint, tone = 'default' }) {
  const toneClass = {
    default: 'text-ink',
    success: 'text-success',
    danger: 'text-danger',
    warning: 'text-warning',
  }[tone];
  return (
    <div className="rounded-lg border border-line bg-paper p-5">
      <p className="text-xs font-medium uppercase tracking-wider text-muted">
        {label}
      </p>
      <p className={cn('mt-2 text-2xl font-display tabular', toneClass)}>
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="rounded-lg border border-dashed border-line bg-surface/50 p-10 text-center">
      {Icon && <Icon className="mx-auto text-muted" size={32} strokeWidth={1.5} />}
      <p className="mt-3 font-medium text-ink">{title}</p>
      {description && (
        <p className="mt-1 text-sm text-muted max-w-sm mx-auto">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function LoadingState({ label = 'Loading…' }) {
  return (
    <div className="flex items-center justify-center py-12 text-muted text-sm">
      <div className="h-4 w-4 border-2 border-line border-t-accent rounded-full animate-spin mr-2" />
      {label}
    </div>
  );
}

export function ErrorState({
  title = 'Something went wrong',
  description,
  onRetry,
}) {
  return (
    <div className="rounded-lg border border-danger/30 bg-danger/5 p-6 text-center">
      <p className="font-medium text-danger">{title}</p>
      {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-4 text-sm text-accent hover:underline"
        >
          Try again
        </button>
      )}
    </div>
  );
}