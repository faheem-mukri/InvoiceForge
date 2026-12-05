'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search, Plus, Sun, Moon, ChevronDown } from 'lucide-react';

import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import Avatar from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import Dropdown from '@/components/ui/Dropdown';
import Tooltip from '@/components/ui/Tooltip';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/Dialog';
import MobileNav from '@/components/layout/MobileNav';
import { cn } from '@/lib/utils';

export default function Topbar() {
  const { theme, toggleTheme } = useTheme();
  const { user, logout } = useAuth();
  const router = useRouter();

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef(null);

  const displayName = user?.email || user?.name || null;

  const commands = useMemo(() => {
    const base = [
      { id: 'new-inv', label: 'Create New Invoice', group: 'Actions', action: () => router.push('/invoices/new') },
      { id: 'dashboard', label: 'Go to Dashboard', group: 'Pages', action: () => router.push('/dashboard') },
      { id: 'invoices', label: 'Go to Invoices', group: 'Pages', action: () => router.push('/invoices') },
      { id: 'clients', label: 'Go to Clients', group: 'Pages', action: () => router.push('/clients') },
      { id: 'products', label: 'Go to Products & Services', group: 'Pages', action: () => router.push('/products') },
      { id: 'payments', label: 'Go to Payments', group: 'Pages', action: () => router.push('/payments') },
      { id: 'analytics', label: 'Analytics & Excel Reports', group: 'Pages', action: () => router.push('/analytics') },
      { id: 'set-biz', label: 'Settings: Business Profile & Logo', group: 'Settings', action: () => router.push('/settings?tab=business') },
      { id: 'set-pay', label: 'Settings: Payment Methods', group: 'Settings', action: () => router.push('/settings?tab=payments') },
      { id: 'set-def', label: 'Settings: Invoice Defaults', group: 'Settings', action: () => router.push('/settings?tab=defaults') },
      { id: 'set-sec', label: 'Settings: Security & 2FA', group: 'Settings', action: () => router.push('/settings?tab=security') },
      { id: 'theme', label: `Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`, group: 'Preferences', action: () => toggleTheme() },
    ];
    return base;
  }, [router, theme, toggleTheme]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter((c) => c.label.toLowerCase().includes(q) || c.group.toLowerCase().includes(q));
  }, [commands, query]);

  useEffect(() => {
    function onKeyDown(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!paletteOpen) {
      setQuery('');
      setSelectedIndex(0);
      return;
    }
    const t = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(t);
  }, [paletteOpen]);

  function runCommand(cmd) {
    setPaletteOpen(false);
    cmd.action();
  }

  function handlePaletteKey(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && filtered[selectedIndex]) {
      e.preventDefault();
      runCommand(filtered[selectedIndex]);
    }
  }

  return (
    <>
      <header className="relative z-30 h-14 shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 bg-card border-b border-border">
        <div className="flex items-center gap-3">
          <MobileNav />

          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="hidden sm:flex items-center gap-2.5 px-3 h-8 w-64 rounded-md border border-input bg-background text-xs text-muted-foreground hover:border-ring/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Search size={13} />
            <span className="flex-1 text-left">Quick jump or action…</span>
            <kbd className="px-1.5 py-0.5 rounded bg-card border border-border text-[10px] font-mono text-muted-foreground">
              Ctrl K
            </kbd>
          </button>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="sm:hidden w-8 h-8 flex items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label="Quick command menu"
          >
            <Search size={16} />
          </button>

          <Button asChild size="sm" className="hidden sm:inline-flex">
            <Link href="/invoices/new">
              <Plus size={14} />
              New Invoice
            </Link>
          </Button>

          <Tooltip content={theme === 'dark' ? 'Light mode' : 'Dark mode'} side="bottom">
            <button
              type="button"
              onClick={toggleTheme}
              className="w-8 h-8 flex items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </Tooltip>

          <div className="w-px h-5 bg-border mx-0.5" />

          <Dropdown
            trigger={
              <span className="flex items-center gap-1.5 rounded-md px-1.5 py-1 hover:bg-accent transition-colors">
                <Avatar name={displayName} size="sm" />
                <ChevronDown size={14} className="text-muted-foreground" />
              </span>
            }
          >
            <Dropdown.Label>{displayName || 'Signed in'}</Dropdown.Label>
            <Dropdown.Divider />
            <Dropdown.Item onClick={() => router.push('/settings?tab=business')}>
              Business Profile
            </Dropdown.Item>
            <Dropdown.Item onClick={() => router.push('/settings?tab=payments')}>
              Payment Settings
            </Dropdown.Item>
            <Dropdown.Item onClick={() => router.push('/analytics')}>
              Analytics &amp; Reports
            </Dropdown.Item>
            <Dropdown.Item onClick={() => router.push('/settings')}>
              All Settings
            </Dropdown.Item>
            <Dropdown.Divider />
            <Dropdown.Item variant="danger" onClick={logout}>
              Sign out
            </Dropdown.Item>
          </Dropdown>
        </div>
      </header>

      <Dialog open={paletteOpen} onOpenChange={setPaletteOpen}>
        <DialogContent hideClose className="p-0 gap-0 max-w-lg top-[18%] translate-y-0 overflow-hidden">
          <DialogTitle className="sr-only">Quick navigation</DialogTitle>
          <div className="flex items-center gap-2.5 px-3.5 py-2.5 border-b border-border">
            <Search size={15} className="text-muted-foreground shrink-0" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSelectedIndex(0);
              }}
              onKeyDown={handlePaletteKey}
              placeholder="Type a page, settings tab, or action…"
              className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setPaletteOpen(false)}
              className="text-[11px] font-mono text-muted-foreground hover:text-foreground px-1.5 py-0.5 rounded border border-border"
            >
              Esc
            </button>
          </div>
          <div className="max-h-72 overflow-y-auto p-1.5">
            {filtered.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-6">No matching commands.</p>
            ) : (
              filtered.map((cmd, idx) => (
                <button
                  key={cmd.id}
                  type="button"
                  onClick={() => runCommand(cmd)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={cn(
                    'w-full flex items-center justify-between px-3 py-2 rounded-md text-left text-sm transition-colors',
                    idx === selectedIndex
                      ? 'bg-primary/10 text-primary'
                      : 'text-foreground hover:bg-accent'
                  )}
                >
                  <span>{cmd.label}</span>
                  <span className="text-[11px] text-muted-foreground">{cmd.group}</span>
                </button>
              ))
            )}
          </div>
          <div className="px-3.5 py-2 border-t border-border bg-muted/40 flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Use ↑ ↓ to navigate · Enter to open</span>
            <span>Ctrl+K / ⌘K</span>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
