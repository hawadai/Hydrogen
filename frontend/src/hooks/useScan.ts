import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';
import { errorMessage } from '../services/api';
import type { ScanResult } from '../types/api';
import { addHistory } from '../utils/storage';

/** Runs one scan at a time, keeps the last request for retry, and records history if opted in. */
export function useScan({ record = true }: { record?: boolean } = {}) {
  const { historyEnabled } = useApp();
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const busy = useRef(false);
  const last = useRef<(() => Promise<ScanResult>) | null>(null);
  const generation = useRef(0);
  const opted = useRef(historyEnabled && record);
  useEffect(() => void (opted.current = historyEnabled && record), [historyEnabled, record]);

  const run = useCallback(async (request: () => Promise<ScanResult>) => {
    if (busy.current) return;
    busy.current = true;
    last.current = request;
    const mine = ++generation.current;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const data = await request();
      if (mine !== generation.current) return;
      setResult(data);
      if (opted.current) addHistory(data);
    } catch (e) {
      if (mine === generation.current) setError(errorMessage(e));
    } finally {
      if (mine === generation.current) {
        busy.current = false;
        setLoading(false);
      }
    }
  }, []);

  const reset = useCallback(() => {
    generation.current++;
    busy.current = false;
    setLoading(false);
    setResult(null);
    setError(null);
  }, []);

  const retry = useCallback(() => {
    if (last.current) void run(last.current);
  }, [run]);

  return { result, error, loading, run, reset, retry, setError };
}
