/** Staff session and requests for the admin area. The session lives in this browser tab only and ends after 8 hours. */
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { useApp } from '../context/AppContext';
import { errorMessage } from './api';
import { scamClient } from './scam';

const TOKEN = 'cs.admin';
const CHANGED = 'cs:admin';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;

const token = () => sessionStorage.getItem(TOKEN);
export function setToken(value: string | null) {
  if (value) sessionStorage.setItem(TOKEN, value);
  else sessionStorage.removeItem(TOKEN);
  window.dispatchEvent(new Event(CHANGED));
}
const subscribe = (tell: () => void) => {
  window.addEventListener(CHANGED, tell);
  return () => window.removeEventListener(CHANGED, tell);
};
/** Whether someone is signed in as staff in this tab. The server checks every request itself. */
export const useStaff = () => useSyncExternalStore(subscribe, () => Boolean(token()));

const headers = () => ({ Authorization: `Bearer ${token() ?? ''}` });

export async function call<T = Row>(method: string, path: string, data?: unknown): Promise<T> {
  const response = await scamClient.request<T>({ method, url: `/admin/${path}`, data: data ?? (method === 'get' ? undefined : {}), headers: headers() });
  return response.data;
}

export const file = (path: string) => scamClient.get<Blob>(`/admin/${path}`, { responseType: 'blob', headers: headers() }).then((r) => r.data);

/** Loads a list and gives back a way to change something and load it again. */
export function useRows(path: string) {
  const [data, setData] = useState<Row | null>(null);
  const { toast } = useApp();
  const reload = useCallback(() => call('get', path).then(setData).catch((e) => toast(errorMessage(e))), [path, toast]);
  useEffect(() => {
    let current = true;
    setData(null);
    call('get', path).then((rows) => current && setData(rows)).catch((e) => current && toast(errorMessage(e)));
    return () => {
      current = false;
    };
  }, [path, toast]);
  const act = async (method: string, url: string, body?: unknown, done = 'Saved') => {
    try {
      const result = await call(method, url, body);
      toast(done);
      await reload();
      return result;
    } catch (error) {
      toast(errorMessage(error));
      return null;
    }
  };
  return { data, reload, act };
}
export type Act = ReturnType<typeof useRows>['act'];
