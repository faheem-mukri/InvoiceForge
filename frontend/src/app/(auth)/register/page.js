'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Sparkles } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { authApi } from '@/lib/api';

import Card from '@/components/ui/Card';
import Input from '@/components/ui/Input';
import PasswordInput from '@/components/ui/PasswordInput';
import Checkbox from '@/components/ui/Checkbox';
import Button from '@/components/ui/Button';
import Alert from '@/components/ui/Alert';
import Spinner from '@/components/ui/Spinner';
import AuthBrand from '@/components/auth/AuthBrand';
import GoogleSignIn from '@/components/auth/GoogleSignIn';
import PasswordStrengthMeter, {
  evaluatePasswordStrength,
  generateStrongPassword,
} from '@/components/auth/PasswordStrengthMeter';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

export default function RegisterPage() {
  const { login } = useAuth();
  const toast = useToast();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [emailTouched, setEmailTouched] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const trimmedEmail = email.trim();
  const emailInvalid =
    (emailTouched || submitted) && trimmedEmail.length > 0 && !EMAIL_PATTERN.test(trimmedEmail);

  const strength = evaluatePasswordStrength(password);
  const passwordsMatch = confirm.length > 0 && password === confirm;
  const confirmMismatch = confirm.length > 0 && password !== confirm;
  const consentsAccepted = acceptedTerms && acceptedPrivacy;

  function validateForm() {
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      return 'Please enter a valid email address.';
    }
    if (password.length < 8) {
      return 'Password must be at least 8 characters.';
    }
    if (/^\d+$/.test(password)) {
      return 'Password cannot be only numbers.';
    }
    if (/^[a-z]+$/i.test(password)) {
      return 'Password must include a number or special character.';
    }
    if (password !== confirm) {
      return 'Passwords do not match.';
    }
    if (!acceptedTerms || !acceptedPrivacy) {
      return 'Please accept both the Terms of Service and Privacy Policy to create an account.';
    }
    return null;
  }

  function handleSuggestPassword() {
    const generated = generateStrongPassword();
    setPassword(generated);
    setConfirm(generated);
    setError('');
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(generated).catch(() => {});
      toast.success('Strong password generated and copied to clipboard.');
    } else {
      toast.success('Strong password generated.');
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitted(true);
    setError('');

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);
    try {
      await authApi.register(trimmedEmail, password, firstName.trim(), lastName.trim(), true);
      try {
        const me = await authApi.me();
        login(me.data);
      } catch {
        login({ firstName: firstName.trim(), lastName: lastName.trim(), email: trimmedEmail });
      }
    } catch (err) {
      if (err.code === 'EMAIL_ALREADY_EXISTS') {
        setError('An account with this email already exists. Try signing in instead.');
      } else {
        setError(err.message || 'Something went wrong. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle(credential) {
    if (!consentsAccepted) {
      setSubmitted(true);
      setError('Please accept the Terms of Service and Privacy Policy before continuing.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await authApi.google(credential);
      const me = await authApi.me();
      login(me.data);
    } catch (err) {
      setError(err.message || 'Google sign-in failed.');
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-md">
      <AuthBrand subtitle="Create your free account" />

      <Card>
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="First Name"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="Ada"
              autoComplete="given-name"
              autoFocus
            />
            <Input
              label="Last Name"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="Lovelace"
              autoComplete="family-name"
            />
          </div>

          <Input
            label="Work or Personal Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onBlur={() => setEmailTouched(true)}
            placeholder="you@company.com"
            autoComplete="email"
            error={emailInvalid ? 'Enter a valid email address.' : undefined}
            required
          />

          <div className="space-y-2.5">
            <PasswordInput
              label="Password"
              labelRight={
                <button
                  type="button"
                  onClick={handleSuggestPassword}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                >
                  <Sparkles size={12} /> Suggest strong
                </button>
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters with a number or symbol"
              autoComplete="new-password"
              error={
                submitted && password.length > 0 && !strength.passesPolicy
                  ? 'Use 8+ characters including a number or symbol.'
                  : undefined
              }
              required
            />

            <PasswordStrengthMeter password={password} />
          </div>

          <div className="space-y-1.5">
            <PasswordInput
              label="Confirm Password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Re-enter your password"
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

          {/* Required Legal Consent Checkboxes */}
          <div className="rounded-lg border border-border bg-muted/20 p-3.5 space-y-2.5">
            <div className="flex items-start gap-2.5">
              <Checkbox
                id="accept-terms"
                checked={acceptedTerms}
                onCheckedChange={(v) => {
                  setAcceptedTerms(Boolean(v));
                  if (error) setError('');
                }}
                aria-invalid={submitted && !acceptedTerms ? 'true' : undefined}
                className="mt-0.5"
              />
              <label htmlFor="accept-terms" className="text-xs leading-relaxed text-muted-foreground cursor-pointer select-none">
                I agree to the{' '}
                <Link
                  href="/terms"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-foreground underline hover:text-primary transition-colors"
                >
                  Terms of Service
                </Link>
                .
              </label>
            </div>

            <div className="flex items-start gap-2.5">
              <Checkbox
                id="accept-privacy"
                checked={acceptedPrivacy}
                onCheckedChange={(v) => {
                  setAcceptedPrivacy(Boolean(v));
                  if (error) setError('');
                }}
                aria-invalid={submitted && !acceptedPrivacy ? 'true' : undefined}
                className="mt-0.5"
              />
              <label htmlFor="accept-privacy" className="text-xs leading-relaxed text-muted-foreground cursor-pointer select-none">
                I have read and accept the{' '}
                <Link
                  href="/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-foreground underline hover:text-primary transition-colors"
                >
                  Privacy Policy
                </Link>
                .
              </label>
            </div>
          </div>

          {error && <Alert variant="error">{error}</Alert>}

          <Button type="submit" disabled={loading} className="w-full">
            {loading ? (
              <span className="flex items-center gap-2">
                <Spinner size={16} />
                Creating account…
              </span>
            ) : (
              'Create Account'
            )}
          </Button>
        </form>

        {process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID && (
          <div className="mt-4 space-y-1.5">
            {!consentsAccepted && (
              <p className="text-[11px] text-center text-muted-foreground">
                Accept the Terms &amp; Privacy checkboxes above to continue with Google
              </p>
            )}
            <div className={consentsAccepted ? '' : 'opacity-50 pointer-events-none'}>
              <GoogleSignIn onCredential={handleGoogle} text="signup_with" />
            </div>
          </div>
        )}

        <div className="relative my-5">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-border" />
          </div>
          <div className="relative flex justify-center">
            <span className="px-3 bg-card text-xs text-muted-foreground">
              Already have an account?
            </span>
          </div>
        </div>

        <Button asChild variant="secondary" className="w-full">
          <Link href="/login">Sign In</Link>
        </Button>
      </Card>
    </div>
  );
}
