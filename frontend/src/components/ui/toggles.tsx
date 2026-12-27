import { AnimatePresence, m, useReducedMotion } from 'framer-motion';
import { Check, Moon, Sun } from 'lucide-react';
import type { MouseEvent, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BACKS, COLOURS, useApp, type Colour } from '../../context/AppContext';
import { EASE_OUT } from '../../animations';
import { fetchLanguage } from '../../locales';
import type { Lang } from '../../types/api';
import { Button, cx } from './primitives';

type Turn = { finished: Promise<unknown> };

/** Cross-fades the page into its new look, where the browser can. With `from`, the new look opens as a circle around it. */
function fadeInto(set: 'theme' | 'colour' | 'back' | 'lang', value: string, still: boolean | null, update: () => unknown, from?: Element) {
  const doc = document as Document & { startViewTransition?: (update: () => unknown) => Turn };
  if (still || !doc.startViewTransition) return void update();
  const root = document.documentElement;
  if (from) {
    const box = from.getBoundingClientRect();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    root.style.setProperty('--wipe-x', `${x}px`);
    root.style.setProperty('--wipe-y', `${y}px`);
    root.style.setProperty('--wipe-r', `${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))}px`);
    root.dataset.wipe = '';
  } else delete root.dataset.wipe;
  doc.startViewTransition(() => {
    if (set === 'lang') root.lang = value;
    else root.dataset[set] = value;
    return update();
  }).finished.catch(() => undefined);
}

/** A row of pictures to pick one look from. */
function LookChoice<T extends string>({ set, options, value, label, onPick, preview }: { set: 'colour' | 'back'; options: readonly T[]; value: T; label: (option: T) => string; onPick: (option: T) => void; preview: (option: T) => ReactNode }) {
  const { t } = useTranslation();
  const still = useReducedMotion();
  return (
    <fieldset>
      <legend className="font-semibold">{t(`settings.${set}`)}</legend>
      <p className="text-sm text-muted">{t(`settings.${set}Text`)}</p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {options.map((name) => (
          <label key={name} className={cx('cursor-pointer rounded-2xl border p-3 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-electric', value === name ? 'border-electric bg-raised' : 'border-line hover:border-electric')}>
            <input type="radio" name={set} value={name} checked={value === name} onChange={() => fadeInto(set, name, still, () => onPick(name))} className="sr-only" />
            {preview(name)}
            <span className="mt-2 flex min-h-6 items-center justify-between gap-2 text-sm font-medium">
              {label(name)}
              {value === name && <Check className="size-4 shrink-0 text-link" aria-hidden />}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const SWATCHES: Record<Colour, string[]> = {
  green: ['#0b0d0d', '#15976a', '#2a37a6', '#6eeade'],
  blue: ['#07222b', '#0d8ea3', '#6fd6de', '#e8f4f6'],
};

export function ColourChoice() {
  const { t } = useTranslation();
  const { colour, setColour } = useApp();
  return (
    <LookChoice set="colour" options={COLOURS} value={colour} label={(name) => t(`settings.colours.${name}`)} onPick={setColour} preview={(name) => (
      <span aria-hidden className="flex h-12 overflow-hidden rounded-xl border border-line">
        {SWATCHES[name].map((tone) => <span key={tone} className="flex-1" style={{ background: tone }} />)}
      </span>
    )} />
  );
}

export function BackChoice() {
  const { t } = useTranslation();
  const { back, setBack } = useApp();
  return (
    <LookChoice set="back" options={BACKS} value={back} label={(name) => t(`settings.backs.${name}`)} onPick={setBack} preview={(name) => (
      <span aria-hidden className={cx('relative block h-20 overflow-hidden rounded-xl border border-line', name === 'glow' ? 'glow-still' : 'mesh')}>
        <span className={name === 'glow' ? 'grain' : 'ribs'} />
      </span>
    )} />
  );
}

export function ThemeToggle() {
  const { theme, toggleTheme } = useApp();
  const { t } = useTranslation();
  const Icon = theme === 'dark' ? Sun : Moon;
  const still = useReducedMotion();
  // a key press gets the plain cross-fade
  const change = (e: MouseEvent<HTMLButtonElement>) => fadeInto('theme', theme === 'dark' ? 'light' : 'dark', still, toggleTheme, e.detail ? e.currentTarget : undefined);
  return (
    <Button variant="ghost" onClick={change} aria-label={t('nav.theme')} title={t('nav.theme')} className="relative size-11 shrink-0 overflow-hidden p-0!">
      <AnimatePresence initial={false} mode="popLayout">
        <m.span key={theme} initial={still ? false : { y: 18, rotate: -60, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1 }} exit={{ y: -18, rotate: 60, opacity: 0 }} transition={{ duration: 0.2, ease: EASE_OUT }}>
          <Icon className="size-5" />
        </m.span>
      </AnimatePresence>
    </Button>
  );
}

export function LanguageSwitcher() {
  const { lang, setLang } = useApp();
  const { t } = useTranslation();
  const still = useReducedMotion();
  // downloaded first, so the page never waits half changed; pointing at the button already starts it
  const get = (code: Lang) => void fetchLanguage(code).catch(() => undefined);
  const change = (code: Lang) => void fetchLanguage(code).then(() => fadeInto('lang', code, still, () => setLang(code)), () => setLang(code));
  return (
    <div role="group" aria-label={t('nav.language')} className="flex shrink-0 rounded-full border border-line p-0.5">
      {(['en', 'ne'] as const).map((code) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-pressed={lang === code}
          onPointerEnter={() => get(code)}
          onClick={() => lang !== code && change(code)}
          className={cx('min-h-9 min-w-10 cursor-pointer rounded-full px-2 text-sm font-medium', lang === code ? 'bg-primary text-on-primary' : 'text-muted hover:text-fg')}
        >
          {code === 'en' ? 'EN' : 'ने'}
        </button>
      ))}
    </div>
  );
}
