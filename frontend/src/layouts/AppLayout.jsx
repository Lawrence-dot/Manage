import { useState, useEffect } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Users, Truck, ArrowLeftRight, CreditCard, CalendarClock,
  MessageSquareText, Bell, BarChart3, Settings, Menu, X, LogOut,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { notificationsService } from '../services/notifications';
import { useAuth } from '../contexts/AuthContext';
import { Logo } from '../components/Logo';
import { cn } from '../lib/utils';
import {
  LayoutDashboard, History, Users, Truck, ArrowLeftRight, CreditCard, CalendarClock,
  MessageSquareText, Bell, BarChart3, Settings, Menu, X, LogOut,
} from 'lucide-react';

const nav = [
  { to: '/app', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/app/history', label: 'History', icon: History },  
  { to: '/app/customers', label: 'Customers', icon: Users },
  { to: '/app/suppliers', label: 'Suppliers', icon: Truck },
  { to: '/app/debts', label: 'Debt management', icon: ArrowLeftRight },
  { to: '/app/credit', label: 'Credit management', icon: CreditCard },
  { to: '/app/repayments', label: 'Repayment plans', icon: CalendarClock },
  { to: '/app/advisor', label: 'AI Debt Advisor', icon: MessageSquareText },
  { to: '/app/notifications', label: 'Notifications', icon: Bell },
  { to: '/app/reports', label: 'Reports', icon: BarChart3 },
  { to: '/app/settings', label: 'Settings', icon: Settings },

];

function getInitials(name) {
  return (
    (name || '')
      .trim()
      .split(/\s+/)
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || '?'
  );
}

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => notificationsService.list(),
  });
  const unread = notifications.length;
  const initials = getInitials(user?.fullName);

  // Lock body scroll + Escape to close while the mobile drawer is open
  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') setMobileOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', onKey);
    };
  }, [mobileOpen]);

  const handleLogout = async () => {
    setMobileOpen(false);
    await logout();
    navigate('/signin', { replace: true });
  };

  return (
    <div className="min-h-screen bg-surface flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex w-64 flex-col bg-white border-r border-line fixed inset-y-0">
        <Link
          to="/app"
          className="h-16 flex items-center px-6 border-b border-line"
          aria-label="LManage dashboard"
        >
          <Logo variant="full" className="h-7 w-auto" />
        </Link>

        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-0.5" aria-label="Main">
          {nav.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 px-3 py-2.5 rounded-md text-sm transition-colors',
                  isActive
                    ? 'bg-surface-2 text-ink font-medium'
                    : 'text-muted hover:text-ink hover:bg-surface'
                )
              }
            >
              <Icon size={18} strokeWidth={1.75} />
              <span className="flex-1">{label}</span>
              {label === 'Notifications' && unread > 0 && (
                <span className="text-xs bg-accent text-white rounded px-1.5 py-0.5 tabular">
                  {unread}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-line p-3">
          <div className="flex items-center gap-3 px-3 py-2">
            <div
              className="h-9 w-9 rounded-full bg-accent/10 text-accent flex items-center justify-center text-sm font-medium shrink-0"
              aria-hidden
            >
              {initials}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-ink truncate">
                {user?.fullName || 'Signed in'}
              </p>
              <p className="text-xs text-muted truncate">
                {user?.businessName || ''}
              </p>
            </div>
            <button
              onClick={handleLogout}
              className="p-1.5 text-muted hover:text-ink rounded"
              aria-label="Sign out"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile sidebar — opaque background, backdrop below, body scroll locked */}
      {mobileOpen && (
        <>
          <div
            className="lg:hidden fixed inset-0 z-40"
            style={{ backgroundColor: 'rgba(20, 24, 31, 0.5)' }}
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside
            className="lg:hidden fixed inset-y-0 left-0 z-50 w-72 flex flex-col shadow-2xl bg-white"
            style={{ backgroundColor: '#ffffff' }}
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
          >
            <div className="h-16 flex items-center justify-between px-6 border-b border-line bg-white">
              <Link
                to="/app"
                onClick={() => setMobileOpen(false)}
                aria-label="LManage dashboard"
              >
                <Logo variant="full" className="h-7 w-auto" />
              </Link>
              <button
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
                className="p-1.5"
              >
                <X size={20} />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-0.5 bg-white">
              {nav.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 px-3 py-3 rounded-md text-sm min-h-[44px]',
                      isActive
                        ? 'bg-surface-2 text-ink font-medium'
                        : 'text-muted hover:text-ink hover:bg-surface'
                    )
                  }
                >
                  <Icon size={18} strokeWidth={1.75} />
                  <span className="flex-1">{label}</span>
                  {label === 'Notifications' && unread > 0 && (
                    <span className="text-xs bg-accent text-white rounded px-1.5 py-0.5 tabular">
                      {unread}
                    </span>
                  )}
                </NavLink>
              ))}
            </nav>

            <div className="border-t border-line p-3 bg-white">
              <div className="flex items-center gap-3 px-3 py-2">
                <div
                  className="h-9 w-9 rounded-full bg-accent/10 text-accent flex items-center justify-center text-sm font-medium shrink-0"
                  aria-hidden
                >
                  {initials}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-ink truncate">
                    {user?.fullName || 'Signed in'}
                  </p>
                  <p className="text-xs text-muted truncate">
                    {user?.businessName || ''}
                  </p>
                </div>
                <button
                  onClick={handleLogout}
                  className="p-1.5 text-muted hover:text-ink rounded min-h-[44px] min-w-[44px] flex items-center justify-center"
                  aria-label="Sign out"
                >
                  <LogOut size={16} />
                </button>
              </div>
            </div>
          </aside>
        </>
      )}

      {/* Main */}
      <div className="flex-1 lg:ml-64 min-w-0">
        <header className="lg:hidden sticky top-0 z-30 bg-white border-b border-line h-16 flex items-center justify-between px-4">
          <button
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
            className="p-2 -ml-2"
          >
            <Menu size={20} />
          </button>
          <Link to="/app" aria-label="LManage dashboard">
            <Logo variant="icon" className="h-7 w-7" />
          </Link>
          <Link
            to="/app/notifications"
            className="relative p-2 -mr-2"
            aria-label="Notifications"
          >
            <Bell size={20} />
            {unread > 0 && (
              <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-danger" />
            )}
          </Link>
        </header>

        <main className="px-4 sm:px-8 py-6 max-w-page mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}