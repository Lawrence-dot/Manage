// src/features/auth/Auth.jsx
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff } from 'lucide-react';
import { Button, Field, Input, LoadingState } from '../../components/ui';
import { useAuth } from '../../contexts/AuthContext';

const signInSchema = z.object({
  email: z.string().min(1, 'Enter your email').email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
});

const signUpSchema = z.object({
  businessName: z.string().trim().min(2, 'Enter your business name'),
  fullName: z.string().trim().min(2, 'Enter your full name'),
  email: z.string().min(1, 'Enter your email').email('Enter a valid email address'),
  password: z.string().min(10, 'Password must be at least 10 characters'),
  phoneNumber: z.string().optional().or(z.literal('')),
});

function applyBackendFieldErrors(err, setError, knownFields) {
  if (!err?.fieldErrors) return false;
  let applied = false;
  for (const [rawKey, rawValue] of Object.entries(err.fieldErrors)) {
    const key = rawKey.charAt(0).toLowerCase() + rawKey.slice(1);
    if (!knownFields.includes(key)) continue;
    const message = Array.isArray(rawValue) ? rawValue[0] : String(rawValue);
    setError(key, { type: 'server', message });
    applied = true;
  }
  return applied;
}

function BrandPanel() {
  return (
    <aside className="hidden lg:flex bg-surface border-l border-line items-center justify-center p-12">
      <div className="w-full max-w-sm">
        <h2 className="font-display text-3xl text-ink leading-tight">
          Your books,<br />in one place.
        </h2>

        <div className="mt-8 rounded-lg border border-line bg-paper p-5">
          <div className="space-y-2.5 text-sm">
            <div className="flex justify-between items-baseline">
              <span className="text-ink">Adaeze Okonkwo</span>
              <span className="tabular text-ink">₦20,000</span>
            </div>
            <div className="flex justify-between items-baseline">
              <span className="text-ink">Tunde Bakare</span>
              <span className="tabular text-ink">₦30,000</span>
            </div>
            <div className="flex justify-between items-baseline">
              <span className="text-ink">Aisha Mohammed</span>
              <span className="tabular text-ink">₦40,000</span>
            </div>
          </div>
          <div className="mt-3 pt-3 border-t border-line flex justify-between items-baseline text-sm font-medium">
            <span className="text-ink">Received today</span>
            <span className="tabular text-ink">₦90,000</span>
          </div>
        </div>

        <p className="mt-4 text-xs text-muted">
          An example of a day in LManage.
        </p>
      </div>
    </aside>
  );
}

export function SignIn() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, isAuthenticated, isLoading } = useAuth();
  const [serverError, setServerError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const from = location.state?.from?.pathname || '/app';

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      navigate(from, { replace: true });
    }
  }, [isLoading, isAuthenticated, from, navigate]);

  const {
    register, handleSubmit, setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(signInSchema) });

  const onSubmit = async (values) => {
    setServerError('');
    try {
      await login({ email: values.email, password: values.password });
    } catch (err) {
      const applied = applyBackendFieldErrors(err, setError, ['email', 'password']);
      if (!applied) setServerError(err.message || 'Could not sign in. Please try again.');
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <LoadingState label="Checking your session…" />
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-64px)] grid lg:grid-cols-2">
      {/* Form side */}
      <div className="flex flex-col px-6 sm:px-10 lg:px-16 py-12">
        <div className="flex-1 flex flex-col justify-center max-w-md w-full">
          <h1 className="font-display text-4xl text-ink leading-tight">
            Welcome back
          </h1>
          <p className="mt-3 text-muted">
            Sign in to continue to your records.
          </p>

          <form onSubmit={handleSubmit(onSubmit)} className="mt-10 space-y-5" noValidate>
            {serverError && (
              <div
                role="alert"
                className="rounded-md border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger"
              >
                {serverError}
              </div>
            )}

            <Field label="Email" id="email" required error={errors.email?.message}>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                autoFocus
                aria-invalid={Boolean(errors.email)}
                {...register('email')}
              />
            </Field>

            <Field label="Password" id="password" required error={errors.password?.message}>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  aria-invalid={Boolean(errors.password)}
                  className="pr-12"
                  {...register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-0 top-1/2 -translate-y-1/2 h-11 w-11 flex items-center justify-center text-muted hover:text-ink rounded-r-md"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </Field>

            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>

          <p className="mt-8 text-sm text-muted">
            New to LManage?{' '}
            <Link to="/signup" className="text-accent hover:underline font-medium">
              Create an account
            </Link>
          </p>
        </div>
      </div>

      <BrandPanel />
    </div>
  );
}

export function SignUp() {
  const navigate = useNavigate();
  const { register: registerUser, isAuthenticated, isLoading } = useAuth();
  const [serverError, setServerError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      navigate('/app', { replace: true });
    }
  }, [isLoading, isAuthenticated, navigate]);

  const {
    register, handleSubmit, setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(signUpSchema) });

  const onSubmit = async (values) => {
    setServerError('');
    try {
      await registerUser({
        businessName: values.businessName,
        fullName: values.fullName,
        email: values.email,
        password: values.password,
        phoneNumber: values.phoneNumber || undefined,
      });
    } catch (err) {
      const applied = applyBackendFieldErrors(
        err, setError,
        ['businessName', 'fullName', 'email', 'password', 'phoneNumber']
      );
      if (!applied) setServerError(err.message || 'Could not create your account. Please try again.');
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <LoadingState label="Checking your session…" />
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-64px)] grid lg:grid-cols-2">
      {/* Form side */}
      <div className="flex flex-col px-6 sm:px-10 lg:px-16 py-12">
        <div className="flex-1 flex flex-col justify-center max-w-md w-full">
          <h1 className="font-display text-4xl text-ink leading-tight">
            Create your account
          </h1>
          <p className="mt-3 text-muted">
            One form sets up your business and your user account.
          </p>

          <form onSubmit={handleSubmit(onSubmit)} className="mt-10 space-y-5" noValidate>
            {serverError && (
              <div
                role="alert"
                className="rounded-md border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger"
              >
                {serverError}
              </div>
            )}

            <Field label="Business name" id="businessName" required error={errors.businessName?.message}>
              <Input
                id="businessName"
                autoComplete="organization"
                placeholder="e.g. Adeola Stores"
                aria-invalid={Boolean(errors.businessName)}
                {...register('businessName')}
              />
            </Field>

            <Field label="Full name" id="fullName" required error={errors.fullName?.message}>
              <Input
                id="fullName"
                autoComplete="name"
                placeholder="e.g. Adeola Adebayo"
                aria-invalid={Boolean(errors.fullName)}
                {...register('fullName')}
              />
            </Field>

            <Field label="Email" id="email" required error={errors.email?.message}>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                aria-invalid={Boolean(errors.email)}
                {...register('email')}
              />
            </Field>

            <Field label="Password" id="password" required hint="At least 10 characters" error={errors.password?.message}>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  aria-invalid={Boolean(errors.password)}
                  className="pr-12"
                  {...register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-0 top-1/2 -translate-y-1/2 h-11 w-11 flex items-center justify-center text-muted hover:text-ink rounded-r-md"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </Field>

            <Field label="Phone number (optional)" id="phoneNumber" error={errors.phoneNumber?.message}>
              <Input
                id="phoneNumber"
                type="tel"
                autoComplete="tel"
                placeholder="+234 800 000 0000"
                aria-invalid={Boolean(errors.phoneNumber)}
                {...register('phoneNumber')}
              />
            </Field>

            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Creating account…' : 'Create account'}
            </Button>
          </form>

          <p className="mt-8 text-sm text-muted">
            Already have an account?{' '}
            <Link to="/signin" className="text-accent hover:underline font-medium">
              Sign in
            </Link>
          </p>
        </div>
      </div>

      <BrandPanel />
    </div>
  );
}