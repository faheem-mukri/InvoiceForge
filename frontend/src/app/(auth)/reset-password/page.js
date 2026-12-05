'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { CheckCircle2, Sparkles } from 'lucide-react';
import { authApi } from '@/lib/api';

import Card from '@/components/ui/Card';
import PasswordInput from '@/components/ui/PasswordInput';
import Button from '@/components/ui/Button';
import Alert from '@/components/ui/Alert';
import Spinner from '@/components/ui/Spinner';
import AuthBrand from '@/components/auth/AuthBrand';
import PasswordStrengthMeter, {
  evaluatePasswordStrength,
  generateStrongPassword,
} from '@/components/auth/PasswordStrengthMeter';

function ResetForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get('token');

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const strength = evaluatePasswordStrength(password);
  const passwordsMatch = confirm.length > 0 && password === confirm;
  const confirmMismatch = confirm.length > 0 && password !== confirm;

  function handleSuggestPassword() {
    const generated = generateStrongPassword();
    setPassword(generated);
    setConfirm(generated);
    setError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!strength.passesPolicy) {
      return setError('Use at least 8 characters with a number or special character.');
    }
    if (password !== confirm) return setError('Passwords do not match.');

    setLoading(true);
    try {
      await authApi.resetPassword(token, password);
      setDone(true);
      setTimeout(() => router.push('/login'), 1800);
    } catch (err) {
      setError(err.message || 'This reset link is invalid or has expired.');
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <div className="space-y-4">
        <Alert variant="error">This reset link is missing its token. Please request a new one.</Alert>
        <Button asChild variant="secondary" className="w-full">
          <Link href="/forgot-password">Request New Link</Link>
        </Button>
      </div>
    );
  }

  if (done) {
    return (
      <div className="space-y-4">
        <Alert variant="success">Your password has been reset. Redirecting to sign in…</Alert>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2.5">
        <PasswordInput
          label="New Password"
          labelRight={
            <button
              type="button"
              onClick={handleSuggestPassword}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline rounded"
            >
              <Sparkles size={12} /> Suggest strong
            </button>
          }
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="At least 8 characters with a number or symbol"
          autoComplete="new-password"
          autoFocus
          required
        />
        <PasswordStrengthMeter password={password} />
      </div>

      <div className="space-y-1.5">
        <PasswordInput
          label="Confirm New Password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          placeholder="Re-enter your new password"
          autoComplete="new-password"
          error={confirmMismatch ? 'Passwords do not match.' : undefined}
          required
        />
        {passwordsMatch && (
          <p className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 size={13} /> Passwords match
          </p>
        )}
      </div>

      {error && <Alert variant="error">{error}</Alert>}

      <Button type="submit" disabled={loading} className="w-full">
        {loading ? (
          <span className="flex items-center gap-2">
            <Spinner size={16} /> Resetting…
          </span>
        ) : (
          'Reset Password'
        )}
      </Button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="w-full max-w-md">
      <AuthBrand subtitle="Choose a new password" />
      <Card>
        <Suspense fallback={<div className="flex justify-center py-6"><Spinner size={20} /></div>}>
          <ResetForm />
        </Suspense>
      </Card>
    </div>
  );
}
