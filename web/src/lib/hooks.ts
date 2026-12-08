import { useCallback, useEffect, useRef, useState } from 'react';
import { errMsg } from './api';

/** Load data when deps change. `reload` refetches without flashing the spinner. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(async () => {
    const n = ++seq.current;
    try {
      const d = await fn();
      if (n === seq.current) {
        setData(d);
        setErr('');
      }
    } catch (e) {
      if (n === seq.current) setErr(errMsg(e));
    } finally {
      if (n === seq.current) setLoading(false);
    }
  }, deps);
  useEffect(() => {
    setLoading(true);
    run();
  }, [run]);
  return { data, err, loading, reload: run, setData };
}
