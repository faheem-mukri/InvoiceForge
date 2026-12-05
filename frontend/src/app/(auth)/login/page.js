'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { authApi } from '@/lib/api';

import Card from '@/components/ui/Card';
import Input from '@/components/ui/Input';
import PasswordInput from '@/components/ui/PasswordInput';
import Button from '@/components/ui/Button';
import Alert from '@/components/ui/Alert';
import Spinner from '@/components/ui/Spinner';
import AuthBrand from '@/components/auth/AuthBrand';
import GoogleSignIn from '@/components/auth/GoogleSignIn';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

export default function LoginPage() {
  const { login } = useAuth();

  const [step, setStep] = useState('login'); // 'login' | '2fa'
  const [email, setEmail] = useState('');
  const [emailTouched, setEmailTouched] = useState(false);
  const [password, setPassword] = useState('');
  const [mfaToken, setMfaToken] = useState('');
  const [restored, setRestored] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const trimmedEmail = email.trim();
  const emailInvalid =
    emailTouched && trimmedEmail.length > 0 && !EMAIL_PATTERN.test(trimmedEmail);

  async function finishLogin(wasRestored) {
    if (wasRestored && typeof window !== 'undefined') {
      sessionStorage.setItem('accountRestored', '1');
    }
    try {
      const me = await authApi.me();
      login(me.data);
    } catch {
      login(null);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setEmailTouched(true);
    setError('');

    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setLoading(true);
    try {
      const res = await authApi.login(trimmedEmail, password);
      if (res.data?.twoFactorRequired) {
        setMfaToken(res.data.mfaToken);
        setRestored(!!res.data.restored);
        setStep('2fa');
      } else {
        await finishLogin(!!res.data?.restored);
      }
    } catch (err) {
      setError(err.message || 'Invalid email or password.');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify(e) {
    e.preventDefault();
    setError('');
    const sanitized = code.trim();
    if (sanitized.length < 6) {
      setError('Enter the 6-digit verification code from your authenticator app.');
      return;
    }

    setLoading(true);
    try {
      await authApi.twoFactorLogin(mfaToken, sanitized);
      await finishLogin(restored);
    } catch (err) {
      setError(err.message || 'Invalid authentication code.');
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle(credential) {
    setError('');
    setLoading(true);
    try {
      const res = await authApi.google(credential);
      await finishLogin(!!res.data?.restored);
    } catch (err) {
      setError(err.message || 'Google sign-in failed.');
      setLoading(false);
    }
  }

  if (step === '2fa') {
    return (
      <div className="w-full max-w-md">
        <AuthBrand subtitle="Two-factor verification" />
        <Card>
          <form onSubmit={handleVerify} className="space-y-5">
            <div className="flex items-start gap-3 rounded-lg border border-border bg-muted/30 p-3">
              <ShieldCheck size={18} className="text-primary shrink-0 mt-0.5" />
              <div className="text-xs text-muted-foreground leading-relaxed">
                <p className="font-medium text-foreground">Authenticator required</p>
                <p className="mt-0.5">
                  Enter the 6-digit code from your authenticator app for{' '}
                  <span className="font-medium text-foreground">{trimmedEmail}</span>.
                </p>
              </div>
            </div>

            <Input
              label="6-Digit Verification Code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              inputMode="numeric"
              autoComplete="one-time-code"
              className="text-center text-lg font-mono tracking-[0.35em]"
              autoFocus
              required
            />

            {error && <Alert variant="error">{error}</Alert>}

            <Button type="submit" disabled={loading || code.length < 6} className="w-full">
              {loading ? (
                <span className="flex items-center gap-2">
                  <Spinner size={16} /> Verifying…
                </span>
              ) : (
                'Verify & Sign In'
              )}
            </Button>

            <button
              type="button"
              onClick={() => {
                setStep('login');
                setCode('');
                setError('');
              }}
              className="inline-flex items-center justify-center gap-1.5 w-full text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              <ArrowLeft size={13} /> Use a different account
            </button>
          </form>
        </Card>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md">
      <AuthBrand subtitle="Sign in to manage your invoices" />

      <Card>
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Input
            label="Email Address"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onBlur={() => setEmailTouched(true)}
            placeholder="you@company.com"
            autoComplete="email"
            error={emailInvalid ? 'Enter a valid email address.' : undefined}
            autoFocus
            required
          />

          <PasswordInput
            id="login-password"
            label="Password"
            labelRight={
              <Link href="/forgot-password" className="text-xs font-medium text-primary hover:underline">
                Forgot password?
              </Link>
            }
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            autoComplete="current-password"
            required
          />

          {error && <Alert variant="error">{error}</Alert>}

          <Button type="submit" disabled={loading} className="w-full">
            {loading ? (
              <span className="flex items-center gap-2">
                <Spinner size={16} />
                Signing in…
              </span>
            ) : (
              'Sign In'
            )}
          </Button>
        </form>

        <div className="mt-4">
          <GoogleSignIn onCredential={handleGoogle} text="signin_with" />
        </div>

        <div className="relative my-5">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-border" />
          </div>
          <div className="relative flex justify-center">
            <span className="px-3 bg-card text-xs text-muted-foreground">
              New to InvoiceForge?
            </span>
          </div>
        </div>

        <Button asChild variant="secondary" className="w-full">
          <Link href="/register">Create Free Account</Link>
        </Button>

        <Link
          href="/guest"
          className="mt-4 block text-center text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          Or generate a quick invoice without an account →
        </Link>
      </Card>

      <p className="mt-5 text-center text-xs text-muted-foreground">
        Protected by HTTPS &amp; httpOnly sessions ·{' '}
        <Link href="/terms" className="underline hover:text-foreground transition-colors">
          Terms
        </Link>{' '}
        ·{' '}
        <Link href="/privacy" className="underline hover:text-foreground transition-colors">
          Privacy
        </Link>
      </p>
    </div>
  );
}
