import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmationDialog } from '../components/ui/feedback';
import { Button, Card } from '../components/ui/primitives';
import { LanguageSwitcher, ThemeToggle } from '../components/ui/toggles';
import { useApp } from '../context/AppContext';

export default function Settings() {
  const { t } = useTranslation();
  const { theme, historyEnabled, setHistoryEnabled, health, toast } = useApp();
  const [confirm, setConfirm] = useState(false);

  const erase = () => {
    ['cs.history', 'cs.historyOn', 'cs.academy', 'cs.lang', 'cs.look', 'cs.theme', 'cs.visitor'].forEach((key) => localStorage.removeItem(key));
    setHistoryEnabled(false);
    setConfirm(false);
    toast(t('settings.erased'));
  };

  const service = (label: string, on: boolean | undefined) => (
    <li className="flex justify-between gap-3">
      <span>{label}</span>
      <span className={on ? 'text-low' : 'text-muted'}>{t(on ? 'settings.on' : 'settings.off')}</span>
    </li>
  );

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <header>
        <h1 className="page-title">{t('settings.title')}</h1>
        <p className="mt-1 text-muted">{t('settings.desc')}</p>
      </header>
      <Card className="flex items-center justify-between gap-3">
        <span className="font-semibold">{t('nav.language')}</span>
        <LanguageSwitcher />
      </Card>
      <Card className="flex items-center justify-between gap-3">
        <span>
          <span className="block font-semibold">{t('settings.theme')}</span>
          <span className="text-sm text-muted">{t(`settings.${theme}`)}</span>
        </span>
        <ThemeToggle />
      </Card>
      <Card>
        <label className="flex cursor-pointer items-center justify-between gap-3">
          <span>
            <span className="block font-semibold">{t('settings.history')}</span>
            <span className="text-sm text-muted">{t('settings.historyText')}</span>
          </span>
          <input type="checkbox" checked={historyEnabled} onChange={(e) => setHistoryEnabled(e.target.checked)} className="size-6 shrink-0 accent-[var(--accent)]" />
        </label>
      </Card>
      <Card>
        <h2 className="mb-2 font-semibold">{t('settings.services')}</h2>
        <ul className="space-y-1 text-sm">
          {service(t('settings.ai'), health?.ai_available)}
          {service(t('settings.rep'), health?.reputation_available)}
        </ul>
      </Card>
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <span>
          <span className="block font-semibold">{t('settings.data')}</span>
          <span className="text-sm text-muted">{t('settings.dataText')}</span>
        </span>
        <Button variant="danger" onClick={() => setConfirm(true)}>
          {t('settings.erase')}
        </Button>
      </Card>
      <ConfirmationDialog open={confirm} title={t('settings.erase')} message={t('settings.eraseConfirm')} onConfirm={erase} onCancel={() => setConfirm(false)} />
    </div>
  );
}
