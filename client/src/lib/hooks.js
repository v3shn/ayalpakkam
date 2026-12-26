import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

const REFRESH_MS = 20_000;

/** Loads a path and keeps it fresh while the page is visible. */
export function useData(path, { refresh = false } = {}) {
  const [state, setState] = useState({ path, data: null, error: null });

  const reload = useCallback(async () => {
    try {
      const data = await api('GET', path);
      setState({ path, data, error: null });
    } catch (error) {
      // Old data stays on screen if a refresh fails.
      setState((old) => ({ path, data: old.path === path ? old.data : null, error }));
    }
  }, [path]);

  useEffect(() => {
    reload();
    if (!refresh) return undefined;
    const timer = setInterval(() => document.visibilityState === 'visible' && reload(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [reload, refresh]);

  const current = state.path === path ? state : { data: null, error: null };
  return { data: current.data, error: current.error, reload };
}

/** Runs an action once at a time and keeps its error for the form. */
export function useAction(action) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const latest = useRef(action);
  latest.current = action;

  const run = useCallback(async (...args) => {
    setBusy(true);
    setError(null);
    try {
      await latest.current(...args);
      return true;
    } catch (problem) {
      if (!problem.code) console.error(problem);
      setError(problem.code ? problem : { code: 'server_error', fields: {} });
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  return { run, busy, error };
}
