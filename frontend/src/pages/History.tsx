import { History as HistoryIcon, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RiskBadge } from '../components/scanners/RiskAssessment';
import { ConfirmationDialog, EmptyState } from '../components/ui/feedback';
import { Button, Card, Input, Select } from '../components/ui/primitives';
import { useApp } from '../context/AppContext';
import { getHistory, setHistory } from '../utils/storage';

export default function History() {
  const { t, i18n } = useTranslation();
  const { historyEnabled, setHistoryEnabled } = useApp();
  const [items, setItems] = useState(getHistory);
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [level, setLevel] = useState('');
  const [confirm, setConfirm] = useState(false);

  const update = (next: typeof items) => {
    setItems(next);
    setHistory(next);
  };
  const needle = q.trim().toLowerCase();
  const shown = items.filter(
    (i) => (!type || i.type === type) && (!level || i.level === level) && (!needle || `${i.summary} ${i.signals.join(' ')}`.toLowerCase().includes(needle)),
  );

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{t('history.title')}</h1>
          <p className="mt-1 text-muted">{t('history.desc')}</p>
        </div>
        {items.length > 0 && (
          <Button variant="danger" onClick={() => setConfirm(true)}>
            <Trash2 className="size-4" aria-hidden />
            {t('history.clearAll')}
          </Button>
        )}
      </header>

      {!historyEnabled && (
        <Card>
          <EmptyState icon={HistoryIcon} title={t('history.off')} text={t('history.offText')}>
            <Button onClick={() => setHistoryEnabled(true)}>{t('history.enable')}</Button>
          </EmptyState>
        </Card>
      )}

      {items.length > 0 ? (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input label={t('common.search')} type="search" value={q} onChange={(e) => setQ(e.target.value)} />
            <Select label={t('history.type')} value={type} onChange={(e) => setType(e.target.value)} options={[{ value: '', label: t('common.all') }, ...(['url', 'message', 'email', 'phone', 'qr', 'media'] as const).map((v) => ({ value: v, label: t(`history.types.${v}`) }))]} />
            <Select label={t('history.level')} value={level} onChange={(e) => setLevel(e.target.value)} options={[{ value: '', label: t('common.all') }, ...(['high', 'moderate', 'low', 'unknown'] as const).map((v) => ({ value: v, label: t(`risk.${v}`) }))]} />
          </div>
          <ul className="space-y-3">
            {shown.map((item) => (
              <li key={item.id}>
                <Card className="flex items-start gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{t(`history.types.${item.type}`)}</span>
                      <RiskBadge level={item.level} />
                      <time className="text-xs text-muted" dateTime={item.at}>
                        {new Date(item.at).toLocaleString(i18n.language === 'ne' ? 'ne-NP' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })}
                      </time>
                    </div>
                    <p className="mt-1.5 text-sm">{item.summary}</p>
                    {item.signals.length > 0 && <p className="text-xs text-muted">{item.signals.join(', ')}</p>}
                  </div>
                  <Button variant="ghost" className="size-11 shrink-0 p-0!" aria-label={t('common.delete')} onClick={() => update(items.filter((i) => i.id !== item.id))}>
                    <Trash2 className="size-4" />
                  </Button>
                </Card>
              </li>
            ))}
          </ul>
        </>
      ) : (
        historyEnabled && (
          <Card>
            <EmptyState icon={HistoryIcon} title={t('history.empty')} text={t('history.emptyText')} />
          </Card>
        )
      )}

      <ConfirmationDialog
        open={confirm}
        title={t('history.clearAll')}
        message={t('history.confirm')}
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          update([]);
          setConfirm(false);
        }}
      />
    </div>
  );
}
