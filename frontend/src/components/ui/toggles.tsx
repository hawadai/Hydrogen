import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { COLOURS, useApp, type Colour } from '../../context/AppContext';
import { EASE_OUT } from '../../animations';
import { Button, cx } from './primitives';

/** Cross-fades the page into its new colours, where the browser can. */
function fadeInto(set: 'theme' | 'colour', value: string, still: boolean | null, update: () => void) {
  const doc = document as Document & { startViewTransition?: (update: () => void) => void };
  if (still || !doc.startViewTransition) return update();
  doc.startViewTransition(() => {
    document.documentElement.dataset[set] = value;
    update();
  });
}

const SWATCHES: Record<Colour, string[]> = {
  green: ['#d1f2eb', '#50c878', '#0b6e4f', '#013220'],
  blue: ['#e8f4f6', '#6fd6de', '#0d8ea3', '#07222b'],
};

export function ColourChoice() {
  const { colour, setColour } = useApp();
  const { t } = useTranslation();
  const still = useReducedMotion();
  return (
    <fieldset>
      <legend className="font-semibold">{t('settings.colour')}</legend>
      <p className="text-sm text-muted">{t('settings.colourText')}</p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {COLOURS.map((name) => (
          <label key={name} className={cx('cursor-pointer rounded-2xl border p-3 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-electric', colour === name ? 'border-electric bg-raised' : 'border-line hover:border-electric')}>
            <input type="radio" name="colour" value={name} checked={colour === name} onChange={() => fadeInto('colour', name, still, () => setColour(name))} className="sr-only" />
            <span aria-hidden className="flex h-12 overflow-hidden rounded-xl border border-line">
              {SWATCHES[name].map((tone) => <span key={tone} className="flex-1" style={{ background: tone }} />)}
            </span>
            <span className="mt-2 flex min-h-6 items-center justify-between gap-2 text-sm font-medium">
              {t(`settings.colours.${name}`)}
              {colour === name && <Check className="size-4 shrink-0 text-link" aria-hidden />}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function ThemeToggle() {
  const { theme, toggleTheme } = useApp();
  const { t } = useTranslation();
  const Icon = theme === 'dark' ? Sun : Moon;
  const still = useReducedMotion();
  const change = () => fadeInto('theme', theme === 'dark' ? 'light' : 'dark', still, toggleTheme);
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
