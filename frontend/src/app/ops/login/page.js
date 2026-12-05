'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShieldAlert, Sun, Moon, ArrowLeft } from 'lucide-react';

import { opsApi } from '@/lib/api';
import { useTheme } from '@/context/ThemeContext';
import Card from '@/components/ui/Card';
import Input from '@/components/ui/Input';
import PasswordInput from '@/components/ui/PasswordInput';
import Button from '@/components/ui/Button';
import Alert from '@/components/ui/Alert';

export default function OpsLoginPage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notConfigured, setNotConfigured] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setNotConfigured(false);
    setSubmitting(true);
    try {
      await opsApi.login(username.trim(), password);
      router.replace('/ops');
    } catch (err) {
      if (err.code === 'OPS_NOT_CONFIGURED' || err.status === 503) {
        setNotConfigured(true);
      }
      setError(err.message || 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="flex items-center justify-between px-4 sm:px-6 h-14 border-b border-border bg-card">
        <div className="flex items-center gap-2.5 text-sm font-semibold text-foreground">
          <span className="w-7 h-7 rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center justify-center">
            <ShieldAlert size={15} />
          </span>
          InvoiceForge Ops Portal
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/"
            className="text-xs font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1 px-2 py-1"
          >
            <ArrowLeft size={13} /> Main Site
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="w-8 h-8 flex items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>
      </header>

      <main id="ops-main-content" tabIndex={-1} className="flex-1 flex items-center justify-center px-4 py-12">
        <Card className="w-full max-w-md space-y-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Server-Side Console
            </p>
            <h1 className="mt-1 text-xl font-semibold tracking-tight text-foreground">
              Operator Sign In
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Isolated operations portal for runtime health, queue status, user roles, and platform audits.
            </p>
          </div>

          {error && <Alert variant="danger">{error}</Alert>}

          {notConfigured && (
            <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/80 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200 space-y-1.5">
              <p className="font-semibold">Server-side credentials are not set yet.</p>
              <p>
                Set <code className="font-mono">OPS_ADMIN_USERNAME</code> and{' '}
                <code className="font-mono">OPS_ADMIN_PASSWORD_HASH</code> (or{' '}
                <code className="font-mono">OPS_ADMIN_PASSWORD</code>) in{' '}
                <code className="font-mono">backend/.env</code> and restart the backend.
              </p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Operator Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="ops-admin"
              autoComplete="username"
              required
            />
            <PasswordInput
              label="Operator Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Verifying…' : 'Open Operations Monitor'}
            </Button>
          </form>
        </Card>
      </main>
    </div>
  );
}
