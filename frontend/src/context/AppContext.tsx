import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Toast } from '../components/ui/feedback';
import { fetchLanguage } from '../locales';
import { api } from '../services/api';
import { plansApi, USED, type PlanInfo } from '../services/plans';
import type { Health, Lang } from '../types/api';
import { load, save } from '../utils/storage';

type Theme = 'dark' | 'light';
export const COLOURS = ['green', 'blue'] as const;
export type Colour = (typeof COLOURS)[number];
/** What moves behind the pages: a soft glow, or light behind glass strips. */
export const BACKS = ['glow', 'ribs'] as const;
export type Back = (typeof BACKS)[number];
/** The browser's own bar around the page. The same four are in public/theme.js. */
const BAR = { green: { light: '#f7f9f9', dark: '#070909' }, blue: { light: '#f5f9f9', dark: '#03090c' } };

interface AppState {
  theme: Theme;
  toggleTheme: () => void;
  colour: Colour;
  setColour: (colour: Colour) => void;
  back: Back;
  setBack: (back: Back) => void;
  lang: Lang;
  /** Resolves when the page is in the new language. */
  setLang: (lang: Lang) => Promise<unknown>;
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
  const [colour, setColour] = useState<Colour>(() => (document.documentElement.dataset.colour === 'blue' ? 'blue' : 'green'));
  const [back, setBack] = useState<Back>(() => (document.documentElement.dataset.back === 'ribs' ? 'ribs' : 'glow'));
  const [historyEnabled, setHistory] = useState(() => load('cs.historyOn', false));
  const [health, setHealth] = useState<Health | null>(null);
  const [plan, setPlan] = useState<PlanInfo | null>(null);
  const [planFailed, setPlanFailed] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<number>(undefined);
  const lang: Lang = i18n.language === 'ne' ? 'ne' : 'en';

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.colour = colour;
    document.documentElement.dataset.back = back;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[colour][theme]);
    document.querySelector('link[rel="icon"]')?.setAttribute('href', colour === 'blue' ? '/favicon.svg' : '/favicon-green.svg');
  }, [theme, colour, back]);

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
      colour,
      setColour: (next) => {
        setColour(next);
        try {
          localStorage.setItem('cs.colour', next);
        } catch {
          /* ignore */
        }
      },
      back,
      setBack: (next) => {
        setBack(next);
        try {
          localStorage.setItem('cs.back', next);
        } catch {
          /* ignore */
        }
      },
      lang,
      setLang: (next) => fetchLanguage(next).then(() => i18n.changeLanguage(next)).catch(() => toast(i18n.t('errors.network'))),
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
    [theme, colour, back, lang, i18n, historyEnabled, health, toast, plan, planFailed, refreshPlan],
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
