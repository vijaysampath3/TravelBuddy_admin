import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ApiError, errorMessage } from '@/lib/adminApi';

interface AsyncState<T> {
  data: T | null;
  loading: boolean;
  error: string;
}

/** Runs `load` whenever `key` changes. Earlier data stays visible while reloading. */
export function useAsync<T>(key: string, load: () => Promise<T>) {
  const [state, setState] = useState<AsyncState<T>>({ data: null, loading: true, error: '' });
  const latestLoad = useRef(load);
  latestLoad.current = load;
  const run = useRef(0);

  const reload = useCallback(async () => {
    const id = ++run.current;
    setState((current) => ({ ...current, loading: true }));
    try {
      const data = await latestLoad.current();
      if (id === run.current) setState({ data, loading: false, error: '' });
    } catch (error) {
      if (id === run.current) setState((current) => ({ ...current, loading: false, error: errorMessage(error) }));
    }
  }, []);

  useEffect(() => {
    void reload();
    return () => {
      run.current += 1;
    };
  }, [key, reload]);

  return { ...state, reload };
}

/**
 * Calls `refresh` every `intervalMs` while the tab is visible, and when it becomes visible again.
 * With `inBackground` it also runs while the tab is hidden, though browsers may slow it down.
 */
export function useAutoRefresh(refresh: () => unknown, intervalMs = 30000, inBackground = false) {
  useEffect(() => {
    const run = () => {
      if (inBackground || document.visibilityState === 'visible') refresh();
    };
    const timer = window.setInterval(run, intervalMs);
    document.addEventListener('visibilitychange', run);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', run);
    };
  }, [refresh, intervalMs, inBackground]);
}

export function useDebounced<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

/** Tracks one save at a time and keeps the server's per-field errors for the form. */
export function useSubmit() {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});

  const submit = async (action: () => Promise<void>) => {
    if (saving) return;
    setSaving(true);
    setError('');
    setFields({});
    try {
      await action();
    } catch (caught) {
      setError(errorMessage(caught));
      if (caught instanceof ApiError) setFields(caught.fields);
    } finally {
      setSaving(false);
    }
  };

  return { saving, error, fields, submit };
}

export const ToastContext = createContext<(message: string) => void>(() => undefined);
export const useToast = () => useContext(ToastContext);
