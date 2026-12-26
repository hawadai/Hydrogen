import { Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../../context/AppContext';
import { Button, cx } from './primitives';

export function ThemeToggle() {
  const { theme, toggleTheme } = useApp();
  const { t } = useTranslation();
  const Icon = theme === 'dark' ? Sun : Moon;
  return (
    <Button variant="ghost" onClick={toggleTheme} aria-label={t('nav.theme')} title={t('nav.theme')} className="size-11 shrink-0 p-0!">
      <Icon className="size-5" />
    </Button>
  );
}

export function LanguageSwitcher() {
  const { lang, setLang } = useApp();
  const { t } = useTranslation();
  return (
    <div role="group" aria-label={t('nav.language')} className="flex shrink-0 rounded-xl border border-line p-0.5">
      {(['en', 'ne'] as const).map((code) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-pressed={lang === code}
          onClick={() => setLang(code)}
          className={cx('min-h-9 min-w-10 cursor-pointer rounded-[10px] px-2 text-sm font-medium', lang === code ? 'bg-primary text-white' : 'text-muted hover:text-fg')}
        >
          {code === 'en' ? 'EN' : 'ने'}
        </button>
      ))}
    </div>
  );
}
