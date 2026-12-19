// src/features/auth/Auth.jsx
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff, Check } from 'lucide-react';
import { Button, Field, Input, Select, LoadingState, OtpInput } from '../../components/ui';
import { useAuth } from '../../contexts/AuthContext';
import { cn } from '../../lib/utils';

/* --------------------------- Schemas --------------------------- */

const signInSchema = z.object({
  email: z.string().min(1, 'Enter your email').email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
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

/* --------------------------- Brand panel --------------------------- */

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
        <p className="mt-4 text-xs text-muted">An example of a day in LManage.</p>
      </div>
    </aside>
  );
}

/* --------------------------- Step indicator --------------------------- */

function StepIndicator({ current }) {
  const steps = ['Verify email', 'Confirm code', 'Complete'];
  return (
    <ol className="flex items-start gap-2 my-8" aria-label="Registration progress">
      {steps.map((label, i) => {
        const n = i + 1;
        const done = n < current;
        const active = n === current;
        return (
          <li key={n} className="flex-1 flex items-start gap-2 min-w-0">
            <span
              className={cn(
                'flex items-center justify-center h-7 w-7 rounded-full text-xs font-medium tabular shrink-0',
                done || active ? 'bg-accent text-white' : 'bg-surface-2 text-muted'
              )}
              aria-current={active ? 'step' : undefined}
            >
              {done ? <Check size={14} /> : n}
            </span>
            <div className="flex-1 min-w-0">
              <span
                className={cn(
                  'block text-xs font-medium truncate',
                  active ? 'text-ink' : 'text-muted'
                )}
              >
                {label}
              </span>
              {i < steps.length - 1 && (
                <span
                  className={cn(
                    'block mt-2 h-px',
                    done ? 'bg-accent' : 'bg-line'
                  )}
                />
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/* --------------------------- SignIn --------------------------- */

export function SignIn() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, isAuthenticated, isLoading } = useAuth();
  const [serverError, setServerError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const from = location.state?.from?.pathname || '/app';

  useEffect(() => {
    if (!isLoading && isAuthenticated) navigate(from, { replace: true });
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
      if (!applied) {
        const isNetwork = err.message === 'Network Error' || err.code === 'ERR_NETWORK' || err.code === 'ERR_CONNECTION_RESET';
        setServerError(isNetwork
          ? 'Cannot reach the server right now. Try again in a moment.'
          : (err.message || 'Could not sign in. Please try again.'));
      }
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
      <div className="flex flex-col px-6 sm:px-10 lg:px-16 py-12">
        <div className="flex-1 flex flex-col justify-center max-w-md w-full">
          <h1 className="font-display text-4xl text-ink leading-tight">Welcome back</h1>
          <p className="mt-3 text-muted">Sign in to continue to your records.</p>

          <form onSubmit={handleSubmit(onSubmit)} className="mt-10 space-y-5" noValidate>
            {serverError && (
              <div role="alert" className="rounded-md border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">
                {serverError}
              </div>
            )}
            <Field label="Email" id="email" required error={errors.email?.message}>
              <Input
                id="email" type="email" autoComplete="email" autoFocus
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
                  className="absolute right-0 top-1/2 -translate-y-1/2 h-11 w-11 flex items-center justify-center text-muted hover:text-ink"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </Field>
            <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>

          <p className="mt-8 text-sm text-muted">
            New to LManage?{' '}
            <Link to="/signup" className="text-accent hover:underline font-medium">Create an account</Link>
          </p>
        </div>
      </div>
      <BrandPanel />
    </div>
  );
}

/* --------------------------- SignUp (3 steps) --------------------------- */

const PASSWORD_HINT =
  'At least 10 characters, with one uppercase letter, one lowercase letter, and one digit.';

function validatePassword(pw) {
  if (!pw || pw.length < 10) return 'Password must be at least 10 characters.';
  if (!/[A-Z]/.test(pw)) return 'Password must include an uppercase letter.';
  if (!/[a-z]/.test(pw)) return 'Password must include a lowercase letter.';
  if (!/\d/.test(pw)) return 'Password must include a digit.';
  return null;
}

export function SignUp() {
  const navigate = useNavigate();
  const {
    register: registerUser, requestVerification, confirmEmail,
    isAuthenticated, isLoading,
  } = useAuth();

  const [step, setStep] = useState(1);
  const [form, setForm] = useState({
    email: '',
    businessName: '',
    fullName: '',
    password: '',
    confirmPassword: '',
    phoneNumber: '',
    preferredLanguage: 'en',
  });
  const [code1, setCode1] = useState(Array(6).fill(''));
  const [code2, setCode2] = useState(Array(6).fill(''));
  const [errors, setErrors] = useState({});
  const [info, setInfo] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  useEffect(() => {
    if (!isLoading && isAuthenticated) navigate('/app', { replace: true });
  }, [isLoading, isAuthenticated, navigate]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const setField = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const handleStep1Submit = async (e) => {
    e.preventDefault();
    setError(''); setErrors({});
    if (!/^\S+@\S+\.\S+$/.test(form.email)) {
      setErrors({ email: 'Enter a valid email address.' });
      return;
    }
    setLoading(true);
    try {
      const resp = await requestVerification(form.email);
      if (resp?.succeeded === false) {
        setError(resp.message || 'Could not send verification code.');
        return;
      }
      setInfo(resp?.message || 'If the email can be used for registration, a verification code will be sent.');
      setStep(2);
      setCooldown(60);
    } catch (err) {
      if (err.fieldErrors?.email) {
        setErrors({ email: Array.isArray(err.fieldErrors.email) ? err.fieldErrors.email[0] : String(err.fieldErrors.email) });
      } else if (err.fieldErrors?.Email) {
        setErrors({ email: Array.isArray(err.fieldErrors.Email) ? err.fieldErrors.Email[0] : String(err.fieldErrors.Email) });
      } else {
        setError(err.message || 'Could not send verification code.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleStep2Submit = async (e) => {
    e.preventDefault();
    setError('');
    const codeStr = code1.join('');
    if (!/^\d{6}$/.test(codeStr)) {
      setError('Enter the 6-digit code from your email.');
      return;
    }
    setLoading(true);
    try {
      const resp = await confirmEmail(form.email, codeStr);
      if (resp?.succeeded === false) {
        setError(resp.message || 'Invalid or expired code.');
        return;
      }
      setInfo(resp?.message || 'Email verified. A registration code has been sent.');
      setStep(3);
      setCooldown(60);
    } catch (err) {
      setError(err.message || 'Could not verify code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0) return;
    setError('');
    try {
      const resp = await requestVerification(form.email);
      if (resp?.succeeded === false) {
        setError(resp.message || 'Could not resend code.');
        return;
      }
      setInfo(resp?.message || 'A new code has been sent.');
      setCooldown(60);
      setCode1(Array(6).fill(''));
    } catch (err) {
      setError(err.message || 'Could not resend code.');
    }
  };

  const handleStep3Submit = async (e) => {
    e.preventDefault();
    setError(''); setErrors({});

    const localErrors = {};
    const codeStr = code2.join('');
    if (!/^\d{6}$/.test(codeStr)) localErrors.code2 = 'Enter the 6-digit registration code.';
    if (!form.businessName.trim()) localErrors.businessName = 'Enter your business name.';
    if (!form.fullName.trim()) localErrors.fullName = 'Enter your full name.';
    const pwErr = validatePassword(form.password);
    if (pwErr) localErrors.password = pwErr;
    if (form.password !== form.confirmPassword) localErrors.confirmPassword = 'Passwords do not match.';

    if (Object.keys(localErrors).length > 0) {
      setErrors(localErrors);
      return;
    }

    setLoading(true);
    try {
      await registerUser({
        email: form.email,
        registrationCode: codeStr,
        businessName: form.businessName.trim(),
        fullName: form.fullName.trim(),
        password: form.password,
        confirmPassword: form.confirmPassword,
        phoneNumber: form.phoneNumber || undefined,
        preferredLanguage: form.preferredLanguage,
      });
      navigate('/app', { replace: true });
    } catch (err) {
      if (err.fieldErrors) {
        const mapped = {};
        for (const [k, v] of Object.entries(err.fieldErrors)) {
          const key = k.charAt(0).toLowerCase() + k.slice(1);
          const target = key === 'registrationCode' ? 'code2' : key;
          if (['code2', 'businessName', 'fullName', 'password', 'confirmPassword', 'phoneNumber'].includes(target)) {
            mapped[target] = Array.isArray(v) ? v[0] : String(v);
          }
        }
        if (Object.keys(mapped).length) { setErrors(mapped); return; }
      }
      setError(err.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const resetToStep1 = () => {
    setStep(1);
    setError('');
    setInfo('');
    setCode1(Array(6).fill(''));
    setCode2(Array(6).fill(''));
  };

  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <LoadingState label="Checking your session…" />
      </div>
    );
  }

  const stepTitle =
    step === 1 ? 'Create your account'
    : step === 2 ? 'Enter your verification code'
    : 'Complete your registration';

  const stepSubtitle =
    step === 1 ? 'Start by verifying your email address.'
    : step === 2 ? `We sent a 6-digit code to ${form.email}. Enter it below.`
    : 'A registration code was sent to your email. Enter it along with your details.';

  return (
    <div className="min-h-[calc(100vh-64px)] grid lg:grid-cols-2">
      <div className="flex flex-col px-6 sm:px-10 lg:px-16 py-12">
        <div className="flex-1 flex flex-col justify-center max-w-md w-full">
          <h1 className="font-display text-4xl text-ink leading-tight">{stepTitle}</h1>
          <p className="mt-3 text-muted">{stepSubtitle}</p>

          <StepIndicator current={step} />

          {info && !error && (
            <div className="mb-4 rounded-md border border-line bg-surface px-4 py-3 text-sm text-muted">
              {info}
            </div>
          )}
          {error && (
            <div role="alert" className="mb-4 rounded-md border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">
              {error}
            </div>
          )}

          {step === 1 && (
            <form onSubmit={handleStep1Submit} className="space-y-5" noValidate>
              <Field label="Email" id="email" required error={errors.email}>
                <Input
                  id="email" type="email" autoComplete="email" autoFocus
                  value={form.email}
                  onChange={(e) => setField('email', e.target.value)}
                  aria-invalid={Boolean(errors.email)}
                />
              </Field>
              <Button type="submit" size="lg" className="w-full" disabled={loading}>
                {loading ? 'Sending code…' : 'Send verification code'}
              </Button>
            </form>
          )}

          {step === 2 && (
            <form onSubmit={handleStep2Submit} className="space-y-5" noValidate>
              <Field label="Verification code" id="code1" required>
                <OtpInput length={6} value={code1} onChange={setCode1} disabled={loading} />
              </Field>
              <Button type="submit" size="lg" className="w-full"
                disabled={loading || code1.join('').length !== 6}>
                {loading ? 'Verifying…' : 'Verify code'}
              </Button>
              <div className="flex items-center justify-between text-sm">
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={cooldown > 0 || loading}
                  className="text-accent hover:underline disabled:text-muted disabled:no-underline disabled:cursor-not-allowed"
                >
                  {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
                </button>
                <button type="button" onClick={resetToStep1} className="text-muted hover:text-ink">
                  Change email
                </button>
              </div>
            </form>
          )}

          {step === 3 && (
            <form onSubmit={handleStep3Submit} className="space-y-5" noValidate>
              <Field label="Registration code" id="code2" required error={errors.code2}>
                <OtpInput length={6} value={code2} onChange={setCode2} disabled={loading} />
              </Field>

              <Field label="Email" id="email-display" hint="From the previous step.">
                <Input id="email-display" type="email" value={form.email} readOnly disabled />
              </Field>

              <Field label="Business name" id="businessName" required error={errors.businessName}>
                <Input
                  id="businessName" autoComplete="organization"
                  placeholder="e.g. Adeola Stores"
                  value={form.businessName}
                  onChange={(e) => setField('businessName', e.target.value)}
                  aria-invalid={Boolean(errors.businessName)}
                />
              </Field>

              <Field label="Full name" id="fullName" required error={errors.fullName}>
                <Input
                  id="fullName" autoComplete="name"
                  placeholder="e.g. Adeola Adebayo"
                  value={form.fullName}
                  onChange={(e) => setField('fullName', e.target.value)}
                  aria-invalid={Boolean(errors.fullName)}
                />
              </Field>

              <Field label="Password" id="password" required hint={PASSWORD_HINT} error={errors.password}>
                <div className="relative">
                  <Input
                    id="password" type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={form.password}
                    onChange={(e) => setField('password', e.target.value)}
                    className="pr-12"
                    aria-invalid={Boolean(errors.password)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-0 top-1/2 -translate-y-1/2 h-11 w-11 flex items-center justify-center text-muted hover:text-ink"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </Field>

              <Field label="Confirm password" id="confirmPassword" required error={errors.confirmPassword}>
                <div className="relative">
                  <Input
                    id="confirmPassword" type={showConfirm ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={form.confirmPassword}
                    onChange={(e) => setField('confirmPassword', e.target.value)}
                    className="pr-12"
                    aria-invalid={Boolean(errors.confirmPassword)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((s) => !s)}
                    className="absolute right-0 top-1/2 -translate-y-1/2 h-11 w-11 flex items-center justify-center text-muted hover:text-ink"
                    aria-label={showConfirm ? 'Hide password' : 'Show password'}
                  >
                    {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </Field>

              <Field label="Phone number (optional)" id="phoneNumber" error={errors.phoneNumber}>
                <Input
                  id="phoneNumber" type="tel" autoComplete="tel"
                  placeholder="+234 800 000 0000"
                  value={form.phoneNumber}
                  onChange={(e) => setField('phoneNumber', e.target.value)}
                />
              </Field>

              <Field label="Preferred language" id="preferredLanguage">
                <Select
                  id="preferredLanguage"
                  value={form.preferredLanguage}
                  onChange={(e) => setField('preferredLanguage', e.target.value)}
                >
                  <option value="en">English</option>
                </Select>
              </Field>

              <Button type="submit" size="lg" className="w-full" disabled={loading}>
                {loading ? 'Creating account…' : 'Complete registration'}
              </Button>

              <div className="flex justify-center">
                <button type="button" onClick={resetToStep1} className="text-sm text-muted hover:text-ink">
                  Use a different email
                </button>
              </div>
            </form>
          )}

          <p className="mt-8 text-sm text-muted">
            Already have an account?{' '}
            <Link to="/signin" className="text-accent hover:underline font-medium">Sign in</Link>
          </p>
        </div>
      </div>
      <BrandPanel />
    </div>
  );
}