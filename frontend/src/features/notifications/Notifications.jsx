import { useQuery } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { PageHeader, LoadingState, EmptyState } from '../../components/ui';
import { NotificationItem } from '../../components/NotificationItem';
import { notificationsService } from '../../services/notifications';

export function Notifications() {
  const { data, isLoading } = useQuery({
    queryKey: ['notifications'],
    queryFn: notificationsService.list,
  });
  if (isLoading) return <LoadingState />;
  const items = data || [];
  return (
    <>
      <PageHeader title="Notifications" description="What needs your attention today." />
      {items.length === 0 ? (
        <EmptyState icon={Bell} title="Nothing needs your attention" description="You are all caught up." />
      ) : (
        <div className="rounded-lg border border-line bg-paper divide-y divide-line">
          {items.map((n) => <NotificationItem key={n.id} notification={n} />)}
        </div>
      )}
    </>
  );
}