import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Toast } from '../components/ui/feedback';
import { api } from '../services/api';
import { plansApi, USED, type PlanInfo } from '../services/plans';
import type { Health, Lang } from '../types/api';
import { load, save } from '../utils/storage';

type Theme = 'dark' | 'light';

interface AppState {
  theme: Theme;
  toggleTheme: () => void;
  lang: Lang;
  setLang: (lang: Lang) => void;
  historyEnabled: boolean;
  setHistoryEnabled: (on: boolean) => void;
  health: Health | null;
  toast: (message: string) => void;
  /** Null until the server has answered. */
  plan: PlanInfo | null;
  planFailed: boolean;
  setPlan: (plan: PlanInfo) => void;
  refreshPlan: () => void;
}

const Context = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const { i18n } = useTranslation();
  const [theme, setTheme] = useState<Theme>(() => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'));
  const [historyEnabled, setHistory] = useState(() => load('cs.historyOn', false));
  const [health, setHealth] = useState<Health | null>(null);
  const [plan, setPlan] = useState<PlanInfo | null>(null);
  const [planFailed, setPlanFailed] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<number>(undefined);
  const lang: Lang = i18n.language === 'ne' ? 'ne' : 'en';

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#03090c' : '#f5f9f9');
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
    save('cs.lang', lang);
  }, [lang]);

  useEffect(() => {
    api.health().then(setHealth).catch(() => setHealth(null));
  }, []);

  const refreshPlan = useCallback(() => {
    setPlanFailed(false);
    plansApi.me().then(setPlan, () => setPlanFailed(true));
  }, []);
  useEffect(() => {
    refreshPlan();
    window.addEventListener(USED, refreshPlan);
    return () => window.removeEventListener(USED, refreshPlan);
  }, [refreshPlan]);

  const toast = useCallback((text: string) => {
    setMessage(text);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMessage(null), 3500);
  }, []);

  const value = useMemo<AppState>(
    () => ({
      theme,
      toggleTheme: () =>
        setTheme((current) => {
          const next = current === 'dark' ? 'light' : 'dark';
          try {
            localStorage.setItem('cs.look', next);
          } catch {
            /* ignore */
          }
          return next;
        }),
      lang,
      setLang: (next) => void i18n.changeLanguage(next),
      historyEnabled,
      setHistoryEnabled: (on) => {
        setHistory(on);
        save('cs.historyOn', on);
      },
      health,
      toast,
      plan,
      planFailed,
      setPlan,
      refreshPlan,
    }),
    [theme, lang, i18n, historyEnabled, health, toast, plan, planFailed, refreshPlan],
  );

  return (
    <Context.Provider value={value}>
      {children}
      <Toast message={message} />
    </Context.Provider>
  );
}

export function useApp() {
  const state = useContext(Context);
  if (!state) throw new Error('useApp must be used inside AppProvider');
  return state;
}
