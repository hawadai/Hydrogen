import { CalendarPlus, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Action, Provider, Region, Request } from '../../services/cleanup';
import { downloadText } from '../../utils/storage';
import { Button, Card, cx, Input, Select, Textarea } from '../ui/primitives';
import { ExternalA, Resources, SeverityBadge, StatusBadge } from './shared';

export function ProviderCard({ provider, children }: { provider: Provider; children?: React.ReactNode }) {
  const { t } = useTranslation();
  return (
    <Card className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{provider.name}</h3>
        <span className="rounded-full border border-line px-2.5 py-0.5 text-xs">{t(`cleanup.effects.${provider.effect}`)}</span>
      </div>
      <p className="text-sm text-muted">{provider.verification}</p>
      <details className="text-sm">
        <summary className="min-h-11 cursor-pointer py-2 font-medium text-link">{t('cleanup.howTo')}</summary>
        <ol className="list-decimal space-y-1 pl-5">
          {provider.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </details>
      <p className="text-xs text-muted">
        {t('cleanup.manual')}
        {provider.processing_time && ` ${t('cleanup.time', { time: provider.processing_time })}`}{' '}
        {provider.checked_on ? t('cleanup.checked', { date: provider.checked_on }) : t('cleanup.unchecked')}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        {provider.removal_url && <ExternalA href={provider.removal_url}>{t('cleanup.openOfficial')}</ExternalA>}
        {children}
      </div>
    </Card>
  );
}

export function ActionItem({ action, region, onChange, disabled }: { action: Action; region: Region; onChange: (status: Action['status']) => void; disabled: boolean }) {
  const { t } = useTranslation();
  const id = `action-${action.id}`;
  const skipped = action.status === 'not_applicable';
  return (
    <li className={cx('rounded-xl border border-line bg-surface p-3.5', skipped && 'opacity-60')}>
      <div className="flex items-start gap-3">
        <input id={id} type="checkbox" className="mt-1 size-5 shrink-0 accent-[var(--accent)]" checked={action.status === 'done'} disabled={disabled || skipped} onChange={(e) => onChange(e.target.checked ? 'done' : 'todo')} />
        <div className="min-w-0 flex-1">
          <label htmlFor={id} className={cx('font-semibold', action.status === 'done' && 'line-through')}>
            {t(`cleanup.actions.${action.key}.title`)}
          </label>
          <p className="text-sm text-muted">{t(`cleanup.actions.${action.key}.text`)}</p>
          {['fraud_resources', 'identity_theft', 'credit_protection', 'contact_bank'].includes(action.key) && <Resources region={region} />}
          <button type="button" disabled={disabled} onClick={() => onChange(skipped ? 'todo' : 'not_applicable')} className="min-h-11 cursor-pointer text-xs text-link underline underline-offset-4">
            {t(skipped ? 'cleanup.applies' : 'cleanup.notApplicable')}
          </button>
        </div>
        <SeverityBadge level={action.priority} />
      </div>
    </li>
  );
}

function calendarFile(title: string, day: string) {
  const stamp = day.replaceAll('-', '');
  downloadText('cybersaathi-follow-up.ics', ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CyberSaathi//Privacy Cleanup//EN', 'BEGIN:VEVENT', `UID:${stamp}-${Date.now()}@cybersaathi`, `DTSTAMP:${stamp}T000000Z`, `DTSTART;VALUE=DATE:${stamp}`, `SUMMARY:${title.replace(/[,;\\]/g, ' ')}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'));
}

export function RequestCard({ request, provider, onUpdate, busy }: { request: Request; provider?: Provider; busy: boolean; onUpdate: (change: { status?: string; follow_up_on?: string; clear_follow_up?: boolean; evidence?: string; notes?: string }) => void }) {
  const { t, i18n } = useTranslation();
  const [evidence, setEvidence] = useState(request.evidence);
  const [notes, setNotes] = useState(request.notes);
  const [next, setNext] = useState('');
  const name = provider?.name ?? request.provider_id;
  const when = (value: string) => new Date(value).toLocaleString(i18n.language === 'ne' ? 'ne-NP' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  const retry = request.status === 'failed' || request.status === 'rejected';
  const needsEvidence = next === 'confirmed' && !evidence.trim();

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="break-words font-semibold">
          {name}
          {request.target && <span className="font-normal text-muted"> · {request.target}</span>}
        </h3>
        <StatusBadge status={request.status} />
      </div>
      <p className="text-xs text-muted">
        {t(`cleanup.types.${request.request_type}`)} · {t(`cleanup.categories.${request.data_category}`)} · {t('cleanup.ref')} {request.id.slice(0, 8)}
        <br />
        {request.submitted_at ? `${t('cleanup.sentOn')} ${when(request.submitted_at)} · ` : ''}
        {t('cleanup.updatedOn')} {when(request.updated_at)}
      </p>
      {request.status === 'confirmed' && <p className="text-xs text-moderate">{t('cleanup.selfReported')}</p>}
      {provider?.removal_url && <ExternalA href={provider.removal_url}>{t('cleanup.openOfficial')}</ExternalA>}

      <div className="flex flex-wrap items-end gap-2">
        {retry ? (
          <Button variant="secondary" disabled={busy} onClick={() => onUpdate({ status: 'in_progress' })}>
            <RotateCcw className="size-4" aria-hidden />
            {t('cleanup.tryAgain')}
          </Button>
        ) : (
          request.allowed.length > 0 && (
            <>
              <div className="min-w-52 flex-1">
                <Select label={t('cleanup.changeStatus')} value={next} onChange={(e) => setNext(e.target.value)} options={[{ value: '', label: t('cleanup.choose') }, ...request.allowed.map((s) => ({ value: s, label: t(`cleanup.status.${s}`) }))]} />
              </div>
              <Button disabled={busy || !next || needsEvidence} onClick={() => { onUpdate({ status: next, evidence }); setNext(''); }}>
                {t('cleanup.update')}
              </Button>
            </>
          )
        )}
      </div>
      {needsEvidence && <p role="alert" className="text-sm text-moderate">{t('cleanup.needEvidence')}</p>}

      <details className="text-sm">
        <summary className="min-h-11 cursor-pointer py-2 font-medium text-link">{t('cleanup.details')}</summary>
        <div className="space-y-3">
          <Input label={t('cleanup.evidence')} hint={t('cleanup.evidenceHint')} value={evidence} maxLength={500} onChange={(e) => setEvidence(e.target.value)} />
          <Textarea label={t('cleanup.notes')} hint={t('cleanup.notesHint')} value={notes} maxLength={1000} className="min-h-20!" onChange={(e) => setNotes(e.target.value)} />
          <Button variant="secondary" disabled={busy} onClick={() => onUpdate({ evidence, notes })}>
            {t('cleanup.save')}
          </Button>
          <Input label={t('cleanup.followUp')} type="date" value={request.follow_up_on ?? ''} disabled={busy} onChange={(e) => onUpdate(e.target.value ? { follow_up_on: e.target.value } : { clear_follow_up: true })} />
          {request.follow_up_on && (
            <Button variant="secondary" onClick={() => calendarFile(`${t('cleanup.followUp')}: ${name}`, request.follow_up_on!)}>
              <CalendarPlus className="size-4" aria-hidden />
              {t('cleanup.calendar')}
            </Button>
          )}
          <p className="font-medium">{t('cleanup.timeline')}</p>
          <ol className="space-y-1 border-l border-line pl-4">
            {request.timeline.map((e, i) => (
              <li key={i}>
                {t(`cleanup.status.${e.to}`)} <span className="text-muted">{when(e.at)}</span>
              </li>
            ))}
          </ol>
        </div>
      </details>
    </Card>
  );
}
