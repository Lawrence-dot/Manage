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
                : 'border-line bg-white hover:bg-surface hover:border-muted'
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
              <p className={cn(
                'text-sm font-medium',
                active ? 'text-ink' : 'text-ink'
              )}>
                {label}
              </p>
              <p className="text-xs text-muted mt-0.5">{description}</p>
            </div>
            <span
              className={cn(
                'h-4 w-4 rounded-full border-2 shrink-0 mt-0.5 transition-colors',
                active
                  ? 'border-accent bg-accent'
                  : 'border-line bg-white'
              )}
              aria-hidden
            >
              {active && <span className="sr-only">Selected</span>}
            </span>
          </button>
        );
      })}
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
  const prefsQ = useQuery({
    queryKey: ['notification-prefs'],
    queryFn: notificationsService.getPreferences,
    enabled: tab === 'notifications',
  });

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
        <div className="rounded-lg border border-line bg-white p-6 max-w-xl space-y-4">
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
        <div className="rounded-lg border border-line bg-white p-6 max-w-xl space-y-4">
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
      {tab === 'notifications' && (
        <div className="rounded-lg border border-line bg-white p-6 max-w-xl space-y-3">
          <p className="text-sm text-muted">
            Notification preferences are managed per-channel and per-type.
          </p>
          {prefsQ.isLoading ? (
            <LoadingState />
          ) : (
            <pre className="text-xs bg-surface-2 p-3 rounded overflow-x-auto">
              {JSON.stringify(prefsQ.data ?? {}, null, 2)}
            </pre>
          )}
          <p className="text-xs text-muted">
            Editing these requires knowing the exact preference schema. Open the response above
            in the browser console once and I can wire the checkboxes to it.
          </p>
        </div>
      )}

      {/* ---------- Appearance ---------- */}
      {tab === 'appearance' && (
        <div className="rounded-lg border border-line bg-white p-6 max-w-xl space-y-5">
          <div>
            <h2 className="font-display text-lg text-ink">Theme</h2>
            <p className="text-sm text-muted mt-1">
              Choose how LManage looks. Your preference is stored on this device.
            </p>
          </div>

          <ThemePicker />

          <div className="rounded-md border border-line bg-surface p-4 text-xs text-muted">
            <strong className="text-ink font-medium">Tip.</strong> System follows your device's
            theme (macOS / Windows / iOS / Android) and updates automatically when you change it.
            Choosing Light or Dark overrides the system setting.
          </div>
        </div>
      )}

      {/* ---------- Security ---------- */}
      {tab === 'security' && (
        <div className="rounded-lg border border-line bg-white p-6 max-w-xl space-y-4">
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