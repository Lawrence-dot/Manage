import { Bell, AlertTriangle, Clock, CreditCard } from 'lucide-react';
import { formatDate } from '../lib/utils';

const iconMap = {
  'overdue-customer': AlertTriangle,
  'upcoming-supplier': Clock,
  'missed-installment': AlertTriangle,
  'credit-limit': CreditCard,
};

export function NotificationItem({ notification }) {
  const Icon = iconMap[notification.type] || Bell;
  const tone = notification.severity === 'danger' ? 'bg-danger/10 text-danger' : 'bg-warning/10 text-warning';
  return (
    <div className="p-4 flex items-start gap-3">
      <div className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 ${tone}`} aria-hidden>
        <Icon size={16} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-medium text-ink">{notification.title}</p>
          <span className="text-xs text-muted shrink-0">{formatDate(notification.date)}</span>
        </div>
        <p className="text-sm text-muted mt-0.5">{notification.description}</p>
      </div>
    </div>
  );
}