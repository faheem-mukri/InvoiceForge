'use client';

import { Check, Circle } from 'lucide-react';
import { cn } from '@/lib/utils';

export function evaluatePasswordStrength(password = '') {
  const value = String(password || '');
  const hasMinLength = value.length >= 8;
  const hasLongLength = value.length >= 12;
  const hasLower = /[a-z]/.test(value);
  const hasUpper = /[A-Z]/.test(value);
  const hasDigit = /\d/.test(value);
  const hasSymbol = /[^a-zA-Z0-9\s]/.test(value);

  // Mirrors backend validatePassword() exact eligibility rules:
  // at least 8 chars, <= 200, not only digits, and not only letters.
  const passesPolicy =
    hasMinLength &&
    value.length <= 200 &&
    !/^\d+$/.test(value) &&
    !/^[a-z]+$/i.test(value);

  let score = 0;
  if (hasMinLength) score += 1;
  if (hasLower && hasUpper) score += 1;
  if (hasDigit) score += 1;
  if (hasSymbol || hasLongLength) score += 1;

  // Cap score at 1 if basic policy fails (e.g. "aaaaaaaa" or "12345678")
  if (!passesPolicy && value.length > 0) {
    score = 1;
  }

  const levels = [
    { label: 'Enter a password', tone: 'text-muted-foreground', bar: 'bg-muted' },
    { label: 'Weak', tone: 'text-destructive', bar: 'bg-destructive' },
    { label: 'Fair', tone: 'text-amber-600 dark:text-amber-400', bar: 'bg-amber-500' },
    { label: 'Good', tone: 'text-blue-600 dark:text-blue-400', bar: 'bg-blue-500' },
    { label: 'Strong', tone: 'text-emerald-600 dark:text-emerald-400', bar: 'bg-emerald-500' },
  ];

  return {
    score: value.length === 0 ? 0 : Math.max(1, score),
    ...levels[value.length === 0 ? 0 : Math.max(1, score)],
    passesPolicy,
    checks: {
      hasMinLength,
      hasMixedCase: hasLower && hasUpper,
      hasDigit,
      hasSymbol,
      hasNumberOrSymbol: hasDigit || hasSymbol,
    },
  };
}

/**
 * Generates a readable 16-character strong password using Web Crypto.
 */
export function generateStrongPassword() {
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const symbols = '!@#$%&*?-_';
  const all = lower + upper + digits + symbols;

  const pick = (charset) => {
    const buf = new Uint32Array(1);
    window.crypto.getRandomValues(buf);
    return charset[buf[0] % charset.length];
  };

  const chars = [
    pick(upper),
    pick(lower),
    pick(digits),
    pick(symbols),
  ];

  while (chars.length < 16) {
    chars.push(pick(all));
  }

  // Fisher-Yates shuffle with Web Crypto
  for (let i = chars.length - 1; i > 0; i--) {
    const buf = new Uint32Array(1);
    window.crypto.getRandomValues(buf);
    const j = buf[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join('');
}

export default function PasswordStrengthMeter({ password }) {
  const { score, label, tone, bar, checks } = evaluatePasswordStrength(password);
  if (!password) return null;

  const items = [
    { ok: checks.hasMinLength, text: '8+ characters' },
    { ok: checks.hasMixedCase, text: 'Upper & lowercase' },
    { ok: checks.hasDigit, text: 'At least one number' },
    { ok: checks.hasSymbol, text: 'Special character (!@#$)' },
  ];

  return (
    <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-2.5" aria-live="polite">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground font-medium">Password strength</span>
        <span className={cn('font-semibold', tone)}>{label}</span>
      </div>

      <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
        {[1, 2, 3, 4].map((segment) => (
          <div
            key={segment}
            className={cn(
              'h-1.5 rounded-full transition-colors',
              score >= segment ? bar : 'bg-muted'
            )}
          />
        ))}
      </div>

      <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
        {items.map((item) => (
          <li
            key={item.text}
            className={cn(
              'flex items-center gap-1.5 transition-colors',
              item.ok
                ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                : 'text-muted-foreground'
            )}
          >
            {item.ok ? <Check size={12} className="shrink-0" /> : <Circle size={10} className="shrink-0 opacity-60" />}
            <span>{item.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
