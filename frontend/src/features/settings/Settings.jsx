// src/features/settings/Settings.jsx
import { useState, useEffect } from 'react';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { Sun, Moon, Monitor } from 'lucide-react';
import { PageHeader, Field, Input, Select, Button, LoadingState } from '../../components/ui';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { usersService } from '../../services/users';
import { businessesService } from '../../services/businesses';
import { notificationsService } from '../../services/notifications';
import { cn } from '../../lib/utils';

/* --------------------------- Theme picker --------------------------- */

const THEME_OPTIONS = [
  { key: 'light', label: 'Light', description: 'Always use the light theme', icon: Sun },
  { key: 'dark', label: 'Dark', description: 'Always use the dark theme', icon: Moon },
  { key: 'system', label: 'System', description: 'Follow your device setting', icon: Monitor },
];

function ThemePicker() {
  const { theme, setTheme } = useTheme();
  return (
    <div className="space-y-3">
      {THEME_OPTIONS.map(({ key, label, description, icon: Icon }) => {
        const active = theme === key;
        return (
          <button
            key={key}
            type="button"
            onClick={() => setTheme(key)}
            className={cn(
              'w-full flex items-start gap-3 p-4 rounded-lg border text-left transition-colors min-h-[64px]',
              active
                ? 'border-accent bg-accent/5'
                : 'border-line bg-paper hover:bg-surface hover:border-muted'
            )}
            aria-pressed={active}
          >
            <span
              className={cn(
                'h-9 w-9 rounded-full flex items-center justify-center shrink-0',
                active ? 'bg-accent/10 text-accent' : 'bg-surface-2 text-muted'
              )}
              aria-hidden
            >
              <Icon size={16} strokeWidth={1.75} />
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-ink">{label}</p>
              <p className="text-xs text-muted mt-0.5">{description}</p>
            </div>
            <span
              className={cn(
                'h-4 w-4 rounded-full border-2 shrink-0 mt-0.5 transition-colors',
                active ? 'border-accent bg-accent' : 'border-line bg-paper'
              )}
              aria-hidden
            />
          </button>
        );
      })}
    </div>
  );
}

/* --------------------------- Notification preferences --------------------------- */

const CHANNEL_DEFS = [
  { key: 'inAppEnabled', label: 'In-app', description: 'Show notifications in the LManage app' },
  { key: 'emailEnabled', label: 'Email', description: 'Send notification emails to your account email' },
  { key: 'smsEnabled', label: 'SMS', description: 'Send text messages to your phone number' },
  { key: 'whatsAppEnabled', label: 'WhatsApp', description: 'Send messages via WhatsApp' },
];

const TYPE_DEFS = [
  { key: 'customerDueRemindersEnabled', label: 'Customer payment reminders', description: 'Notify when customer debts are due or overdue' },
  { key: 'supplierDueRemindersEnabled', label: 'Supplier payment reminders', description: 'Notify when supplier payments are due' },
  { key: 'creditLimitAlertsEnabled', label: 'Credit limit alerts', description: 'Notify when a customer approaches or exceeds their credit limit' },
  { key: 'dailySummaryEnabled', label: 'Daily summary', description: 'A once-per-day summary of your business activity' },
];

const DEFAULT_PREFS = {
  inAppEnabled: true,
  emailEnabled: false,
  smsEnabled: false,
  whatsAppEnabled: false,
  customerDueRemindersEnabled: true,
  supplierDueRemindersEnabled: true,
  creditLimitAlertsEnabled: true,
  dailySummaryEnabled: false,
};

function Toggle({ checked, onChange, disabled, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 transition-colors min-w-[44px] min-h-[44px] -m-2.5 p-2.5',
        checked
          ? 'bg-accent border-accent'
          : 'bg-surface-2 border-line',
        disabled && 'opacity-50 cursor-not-allowed'
      )}
    >
      <span
        className={cn(
          'h-4 w-4 rounded-full bg-paper shadow-sm transition-transform duration-200',
          checked ? 'translate-x-5' : 'translate-x-0'
        )}
      />
    </button>
  );
}

function NotificationPreferencesPanel() {
  const queryClient = useQueryClient();
  const prefsQ = useQuery({
    queryKey: ['notification-prefs'],
    queryFn: notificationsService.getPreferences,
  });

  const [form, setForm] = useState(DEFAULT_PREFS);
  const [dirty, setDirty] = useState(false);

  // Sync from server when it loads (or when the query refreshes)
  useEffect(() => {
    if (prefsQ.data) {
      setForm({ ...DEFAULT_PREFS, ...prefsQ.data });
      setDirty(false);
    }
  }, [prefsQ.data]);

  const mutation = useMutation({
    mutationFn: (prefs) => notificationsService.updatePreferences(prefs),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notification-prefs'] });
      setDirty(false);
    },
  });

  const toggle = (key) => (value) => {
    setForm((f) => ({ ...f, [key]: value }));
    setDirty(true);
  };

  const handleSave = () => {
    mutation.mutate(form);
  };

  const handleReset = () => {
    if (prefsQ.data) {
      setForm({ ...DEFAULT_PREFS, ...prefsQ.data });
      setDirty(false);
      mutation.reset();
    }
  };

  if (prefsQ.isLoading) return <LoadingState />;
  if (prefsQ.error) {
    return (
      <div role="alert" className="rounded-md border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">
        Could not load notification preferences: {prefsQ.error.message}
      </div>
    );
  }

  return (
    <div className="max-w-xl space-y-6">
      {/* Delivery channels */}
      <div className="rounded-lg border border-line bg-paper p-6">
        <h2 className="font-display text-lg text-ink">Delivery channels</h2>
        <p className="text-sm text-muted mt-1 mb-4">
          Where notifications are sent. At least one channel should be on.
        </p>
        <div className="space-y-1">
          {CHANNEL_DEFS.map(({ key, label, description }) => (
            <div
              key={key}
              className="flex items-start justify-between gap-4 py-3 border-b border-line last:border-0"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">{label}</p>
                <p className="text-xs text-muted mt-0.5">{description}</p>
              </div>
              <Toggle
                checked={Boolean(form[key])}
                onChange={toggle(key)}
                disabled={mutation.isPending}
                label={`${label} notifications`}
              />
            </div>
          ))}
        </div>
      </div>

      {/* What you're notified about */}
      <div className="rounded-lg border border-line bg-paper p-6">
        <h2 className="font-display text-lg text-ink">What you're notified about</h2>
        <p className="text-sm text-muted mt-1 mb-4">
          Choose which events trigger notifications.
        </p>
        <div className="space-y-1">
          {TYPE_DEFS.map(({ key, label, description }) => (
            <div
              key={key}
              className="flex items-start justify-between gap-4 py-3 border-b border-line last:border-0"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">{label}</p>
                <p className="text-xs text-muted mt-0.5">{description}</p>
              </div>
              <Toggle
                checked={Boolean(form[key])}
                onChange={toggle(key)}
                disabled={mutation.isPending}
                label={`${label} notifications`}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Save / reset */}
      {mutation.error && (
        <div role="alert" className="rounded-md border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">
          {mutation.error.message}
        </div>
      )}
      {mutation.isSuccess && !dirty && (
        <p className="text-sm text-success">Notification preferences saved.</p>
      )}

      <div className="flex items-center gap-2">
        <Button
          onClick={handleSave}
          disabled={!dirty || mutation.isPending}
        >
          {mutation.isPending ? 'Saving…' : 'Save preferences'}
        </Button>
        {dirty && (
          <Button variant="ghost" onClick={handleReset} disabled={mutation.isPending}>
            Reset
          </Button>
        )}
        {dirty && (
          <span className="text-xs text-muted ml-2">Unsaved changes</span>
        )}
      </div>
    </div>
  );
}

/* --------------------------- Settings --------------------------- */

export function Settings() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('profile');

  const userQ = useQuery({ queryKey: ['user-me'], queryFn: usersService.me, enabled: !!user });
  const businessQ = useQuery({ queryKey: ['business-current'], queryFn: businessesService.current, enabled: !!user });

  const [userForm, setUserForm] = useState({ fullName: '', phoneNumber: '', language: 'en' });
  const [businessForm, setBusinessForm] = useState({ name: '', currency: 'NGN', phoneNumber: '', address: '' });
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '' });

  useEffect(() => {
    if (userQ.data) {
      setUserForm({
        fullName: userQ.data.fullName ?? userQ.data.name ?? '',
        phoneNumber: userQ.data.phoneNumber ?? userQ.data.phone ?? '',
        language: userQ.data.language ?? 'en',
      });
    }
  }, [userQ.data]);

  useEffect(() => {
    if (businessQ.data) {
      setBusinessForm({
        name: businessQ.data.name ?? '',
        currency: businessQ.data.currency ?? 'NGN',
        phoneNumber: businessQ.data.phoneNumber ?? businessQ.data.phone ?? '',
        address: businessQ.data.address ?? '',
      });
    }
  }, [businessQ.data]);

  const userMutation = useMutation({
    mutationFn: usersService.update,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['user-me'] }),
  });
  const businessMutation = useMutation({
    mutationFn: businessesService.update,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['business-current'] }),
  });
  const passwordMutation = useMutation({
    mutationFn: usersService.changePassword,
    onSuccess: () => setPasswordForm({ currentPassword: '', newPassword: '' }),
  });

  const tabs = [
    { key: 'profile', label: 'Your profile' },
    { key: 'business', label: 'Business' },
    { key: 'notifications', label: 'Notifications' },
    { key: 'appearance', label: 'Appearance' },
    { key: 'security', label: 'Security' },
  ];

  return (
    <>
      <PageHeader title="Settings" description="Your account, business and preferences." />

      <div className="flex flex-wrap gap-1 bg-surface-2 rounded-md p-1 mb-6 w-fit">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              'px-4 py-2 text-sm rounded min-h-[44px] transition-colors',
              tab === t.key ? 'bg-paper text-ink font-medium' : 'text-muted hover:text-ink'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ---------- Your profile ---------- */}
      {tab === 'profile' && (
        <div className="rounded-lg border border-line bg-paper p-6 max-w-xl space-y-4">
          {userQ.isLoading ? <LoadingState /> : (
            <>
              <Field label="Full name" id="fullName">
                <Input
                  id="fullName"
                  value={userForm.fullName}
                  onChange={(e) => setUserForm({ ...userForm, fullName: e.target.value })}
                />
              </Field>
              <Field label="Email" id="email" hint="Email cannot be changed here.">
                <Input id="email" type="email" value={user?.email || ''} readOnly disabled />
              </Field>
              <Field label="Phone number" id="phoneNumber">
                <Input
                  id="phoneNumber"
                  type="tel"
                  value={userForm.phoneNumber}
                  onChange={(e) => setUserForm({ ...userForm, phoneNumber: e.target.value })}
                />
              </Field>
              <Field label="Language" id="language">
                <Select
                  id="language"
                  value={userForm.language}
                  onChange={(e) => setUserForm({ ...userForm, language: e.target.value })}
                >
                  <option value="en">English</option>
                </Select>
              </Field>
              {userMutation.error && (
                <p className="text-sm text-danger">{userMutation.error.message}</p>
              )}
              {userMutation.isSuccess && (
                <p className="text-sm text-success">Saved.</p>
              )}
              <div className="pt-2">
                <Button
                  onClick={() => userMutation.mutate(userForm)}
                  disabled={userMutation.isPending}
                >
                  {userMutation.isPending ? 'Saving…' : 'Save profile'}
                </Button>
              </div>
            </>
          )}
        </div>
      )}

      {/* ---------- Business ---------- */}
      {tab === 'business' && (
        <div className="rounded-lg border border-line bg-paper p-6 max-w-xl space-y-4">
          {businessQ.isLoading ? <LoadingState /> : (
            <>
              <Field label="Business name" id="bizName">
                <Input
                  id="bizName"
                  value={businessForm.name}
                  onChange={(e) => setBusinessForm({ ...businessForm, name: e.target.value })}
                />
              </Field>
              <Field label="Currency" id="currency">
                <Select
                  id="currency"
                  value={businessForm.currency}
                  onChange={(e) => setBusinessForm({ ...businessForm, currency: e.target.value })}
                >
                  <option value="NGN">Nigerian Naira (₦)</option>
                </Select>
              </Field>
              <Field label="Phone number" id="bizPhone">
                <Input
                  id="bizPhone"
                  type="tel"
                  value={businessForm.phoneNumber}
                  onChange={(e) => setBusinessForm({ ...businessForm, phoneNumber: e.target.value })}
                />
              </Field>
              <Field label="Address" id="bizAddress">
                <Input
                  id="bizAddress"
                  value={businessForm.address}
                  onChange={(e) => setBusinessForm({ ...businessForm, address: e.target.value })}
                />
              </Field>
              {businessMutation.error && (
                <p className="text-sm text-danger">{businessMutation.error.message}</p>
              )}
              {businessMutation.isSuccess && (
                <p className="text-sm text-success">Saved.</p>
              )}
              <div className="pt-2">
                <Button
                  onClick={() => businessMutation.mutate(businessForm)}
                  disabled={businessMutation.isPending}
                >
                  {businessMutation.isPending ? 'Saving…' : 'Save business'}
                </Button>
              </div>
            </>
          )}
        </div>
      )}

      {/* ---------- Notifications ---------- */}
      {tab === 'notifications' && <NotificationPreferencesPanel />}

      {/* ---------- Appearance ---------- */}
      {tab === 'appearance' && (
        <div className="rounded-lg border border-line bg-paper p-6 max-w-xl space-y-5">
          <div>
            <h2 className="font-display text-lg text-ink">Theme</h2>
            <p className="text-sm text-muted mt-1">
              Choose how LManage looks. Your preference is stored on this device.
            </p>
          </div>

          <ThemePicker />

          <div className="rounded-md border border-line bg-surface p-4 text-xs text-muted">
            <strong className="text-ink font-medium">Tip.</strong> System follows your device's
            theme and updates automatically when you change it. Choosing Light or Dark overrides
            the system setting.
          </div>
        </div>
      )}

      {/* ---------- Security ---------- */}
      {tab === 'security' && (
        <div className="rounded-lg border border-line bg-paper p-6 max-w-xl space-y-4">
          <p className="text-sm text-muted">
            Changing your password will sign you out of every device.
          </p>
          <Field label="Current password" id="curPass" required>
            <Input
              id="curPass"
              type="password"
              autoComplete="current-password"
              value={passwordForm.currentPassword}
              onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
            />
          </Field>
          <Field label="New password" id="newPass" required hint="At least 10 characters">
            <Input
              id="newPass"
              type="password"
              autoComplete="new-password"
              value={passwordForm.newPassword}
              onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
            />
          </Field>
          {passwordMutation.error && (
            <p className="text-sm text-danger">{passwordMutation.error.message}</p>
          )}
          {passwordMutation.isSuccess && (
            <p className="text-sm text-success">Password updated.</p>
          )}
          <div className="pt-2">
            <Button
              onClick={() => passwordMutation.mutate(passwordForm)}
              disabled={
                passwordMutation.isPending ||
                !passwordForm.currentPassword ||
                !passwordForm.newPassword
              }
            >
              {passwordMutation.isPending ? 'Updating…' : 'Update password'}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}