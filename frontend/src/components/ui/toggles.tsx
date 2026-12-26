import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../../context/AppContext';
import { EASE_OUT } from '../../animations';
import { Button, cx } from './primitives';

export function ThemeToggle() {
  const { theme, toggleTheme } = useApp();
  const { t } = useTranslation();
  const Icon = theme === 'dark' ? Sun : Moon;
  const still = useReducedMotion();
  const change = () => {
    const doc = document as Document & { startViewTransition?: (update: () => void) => void };
    if (still || !doc.startViewTransition) return toggleTheme();
    doc.startViewTransition(() => {
      document.documentElement.dataset.theme = theme === 'dark' ? 'light' : 'dark';
      toggleTheme();
    });
  };
  return (
    <Button variant="ghost" onClick={change} aria-label={t('nav.theme')} title={t('nav.theme')} className="relative size-11 shrink-0 overflow-hidden p-0!">
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span key={theme} initial={still ? false : { y: 18, rotate: -60, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1 }} exit={{ y: -18, rotate: 60, opacity: 0 }} transition={{ duration: 0.2, ease: EASE_OUT }}>
          <Icon className="size-5" />
        </motion.span>
      </AnimatePresence>
    </Button>
  );
}

export function LanguageSwitcher() {
  const { lang, setLang } = useApp();
  const { t } = useTranslation();
  return (
    <div role="group" aria-label={t('nav.language')} className="flex shrink-0 rounded-full border border-line p-0.5">
      {(['en', 'ne'] as const).map((code) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-pressed={lang === code}
          onClick={() => setLang(code)}
          className={cx('min-h-9 min-w-10 cursor-pointer rounded-full px-2 text-sm font-medium', lang === code ? 'bg-primary text-on-primary' : 'text-muted hover:text-fg')}
        >
          {code === 'en' ? 'EN' : 'ने'}
        </button>
      ))}
    </div>
  );
}
