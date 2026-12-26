import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../i18n/index.jsx';
import { api } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { setLanguage } = useLanguage();
  const [me, setMe] = useState(undefined);
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setMe(await api('GET', '/me'));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(() => document.visibilityState === 'visible' && refresh(), 20_000);
    return () => clearInterval(timer);
  }, [refresh]);

  // The saved language is used after logging in, on any device.
  const saved = me?.language;
  useEffect(() => {
    if (saved) setLanguage(saved);
  }, [saved, setLanguage]);

  const value = useMemo(() => ({ me, failed, refresh }), [me, failed, refresh]);
  return <AuthContext value={value}>{children}</AuthContext>;
}

export const useAuth = () => useContext(AuthContext);

/** The first page for each kind of account. */
export const startPage = (me) =>
  ({ elder: '/home', family: '/family', coordinator: '/ward' })[me.role] ?? '/requests';
