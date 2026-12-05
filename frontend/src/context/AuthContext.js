'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { authApi } from '@/lib/api';

const AuthContext = createContext({});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authed, setAuthed] = useState(false);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  // Bootstrap the session from the httpOnly cookie (no tokens in JS/localStorage).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await authApi.me();
        if (!cancelled) {
          setUser(res.data);
          setAuthed(true);
        }
      } catch {
        // request() already attempts a silent refresh on 401; if we're here the
        // session is genuinely gone.
        if (!cancelled) {
          setUser(null);
          setAuthed(false);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Called by the login/register pages after the API has set the auth cookies.
  const login = useCallback(
    (userData) => {
      setUser(userData || null);
      setAuthed(true);
      // Hydrate full profile (including role) if login returned only { userId }.
      if (!userData?.role) {
        authApi
          .me()
          .then((res) => setUser(res.data))
          .catch(() => {});
      }
      router.push('/dashboard');
    },
    [router]
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // best-effort
    }
    setUser(null);
    setAuthed(false);
    router.push('/login');
  }, [router]);

  // `token` is a sentinel kept for backward compatibility: pages use it only as
  // an "is authenticated" flag. The real credential lives in an httpOnly cookie.
  const token = authed ? 'cookie' : null;

  const value = useMemo(
    () => ({ user, token, loading, login, logout }),
    [user, token, loading, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
