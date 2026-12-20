import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useDailyReminder } from '../../../hooks/useDailyReminder';
import { useToast } from '../../../components/ToastProvider';
import { useAuth } from '../../../contexts/AuthContext';
import { dashboardService } from '../../../services/dashboard';
import { formatNaira } from '../../../lib/utils';

export function DailyReminders() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { push } = useToast();

  const attentionQ = useQuery({
    queryKey: ['dashboard', 'attention', 'for-reminders'],
    queryFn: () => dashboardService.attentionItems(7),
    staleTime: 60_000,
  });

  useDailyReminder({
    enabled: Boolean(user),
    onWelcome: () => {
      push({
        variant: 'info',
        title: `Welcome${user?.fullName ? ', ' + user.fullName.split(' ')[0] : ''}!`,
        message: 'LManage is ready. Record a credit sale to get started, or ask the AI advisor about your business.',
        action: {
          label: 'Ask the AI advisor',
          onClick: () => navigate('/app/advisor'),
        },
        autoDismissMs: 8000,
      });
    },
    onDailyReminder: () => {
      const fire = () => {
        const items = attentionQ.data || {};
        const overdue = items.overdueItems ?? items.overdue ?? [];
        const upcoming = items.upcomingItems ?? items.upcoming ?? [];

        if (overdue.length === 0 && upcoming.length === 0) {
          push({
            variant: 'success',
            title: 'No overdue payments',
            message: 'You are all caught up today. Nothing overdue, nothing due this week.',
            autoDismissMs: 5000,
          });
          return;
        }

        const overdueTotal = overdue.reduce((s, t) => s + (t.remainingAmount ?? t.remaining ?? t.amount ?? 0), 0);
        const overdueCount = overdue.length;
        const upcomingCount = upcoming.length;
        const upcomingTotal = upcoming.reduce((s, t) => s + (t.remainingAmount ?? t.remaining ?? t.amount ?? 0), 0);

        if (overdueCount > 0) {
          push({
            variant: 'danger',
            title: `${overdueCount} overdue payment${overdueCount === 1 ? '' : 's'}`,
            message: `${formatNaira(overdueTotal)} is past due across ${overdueCount} customer${overdueCount === 1 ? '' : 's'}.${
              upcomingCount > 0
                ? ` ${formatNaira(upcomingTotal)} more is due in the next 7 days.`
                : ''
            }`,
            action: {
              label: 'Review overdue debts',
              onClick: () => navigate('/app/debts'),
            },
            autoDismissMs: 10000,
          });
        } else if (upcomingCount > 0) {
          push({
            variant: 'warning',
            title: `${upcomingCount} payment${upcomingCount === 1 ? '' : 's'} due soon`,
            message: `${formatNaira(upcomingTotal)} is due in the next 7 days.`,
            action: {
              label: 'View debt management',
              onClick: () => navigate('/app/debts'),
            },
            autoDismissMs: 8000,
          });
        }
      };

      if (attentionQ.data) {
        fire();
      } else {
        let fired = false;
        const check = setInterval(() => {
          if (attentionQ.data) {
            fired = true;
            clearInterval(check);
            fire();
          }
        }, 150);
        setTimeout(() => {
          if (!fired) {
            clearInterval(check);
            push({
              variant: 'info',
              title: 'Daily reminder',
              message: 'Check your debt management page for overdue and upcoming payments.',
              action: {
                label: 'Open debt management',
                onClick: () => navigate('/app/debts'),
              },
              autoDismissMs: 7000,
            });
          }
        }, 1500);
      }
    },
  });

  return null;
}