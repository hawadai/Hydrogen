import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmationDialog } from '../components/ui/feedback';
import { Button, Card, cx } from '../components/ui/primitives';
import { BackChoice, ColourChoice, LanguageSwitcher, ThemeToggle } from '../components/ui/toggles';
import { useApp } from '../context/AppContext';
import { askOnline, ONLINE_KEY, save } from '../utils/storage';

export default function Settings() {
  const { t } = useTranslation();
  const { theme, historyEnabled, setHistoryEnabled, health, toast } = useApp();
  const [confirm, setConfirm] = useState(false);
  const [online, setOnline] = useState(askOnline);

  const erase = () => {
    ['cs.history', 'cs.historyOn', 'cs.academy', 'cs.lang', 'cs.look', 'cs.colour', 'cs.back', 'cs.theme', 'cs.visitor', 'cs.ai', 'cs.aiHello', 'cs.aiMic', ONLINE_KEY].forEach((key) => localStorage.removeItem(key));
    setHistoryEnabled(false);
    setOnline(true);
    setConfirm(false);
    toast(t('settings.erased'));
  };

  const service = (label: string, note: string, on: boolean | undefined) => (
    <li className="flex justify-between gap-4 py-3 first:pt-0 last:pb-0">
      <span>
        <span className="block font-medium">{label}</span>
        <span className="text-muted">{note}</span>
      </span>
      <span className={cx('shrink-0', on ? 'text-low' : 'text-muted')}>{t(on ? 'settings.on' : 'settings.off')}</span>
    </li>
  );

  return (
    <div className="mx-auto max-w-2xl lg:mx-0 space-y-4">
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
        <ColourChoice />
      </Card>
      <Card>
        <BackChoice />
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
        <label className="flex cursor-pointer items-center justify-between gap-3">
          <span>
            <span className="block font-semibold">{t('settings.online')}</span>
            <span className="text-sm text-muted">{t('settings.onlineText')}</span>
          </span>
          <input type="checkbox" checked={online} onChange={(e) => { setOnline(e.target.checked); save(ONLINE_KEY, e.target.checked); }} className="size-6 shrink-0 accent-[var(--accent)]" />
        </label>
      </Card>
      <Card>
        <h2 className="mb-2 font-semibold">{t('settings.services')}</h2>
        <ul className="divide-y divide-line text-sm">
          {service(t('settings.free'), t('settings.freeText'), health ? true : undefined)}
          {service(t('settings.ai'), t('settings.aiText'), health?.ai_available)}
          {service(t('settings.rep'), t('settings.repText'), health?.reputation_available)}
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
