import { ExternalLink, Pin, Share2, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../../context/AppContext';
import { useAsync } from '../../hooks/useAsync';
import { scam, type Warning } from '../../services/scam';
import { dateOnly } from '../../utils/format';
import { EmptyState, ErrorState, Modal, SkeletonLoader } from '../ui/feedback';
import { Button } from '../ui/primitives';
import { RiskBadge, Section, StatusBadge } from './shared';

interface Props {
  filters: { q: string; category: string; province: string; risk: string; brand: string };
  categoryName: (slug: string) => string;
  version: number;
  openId: number | null;
}

export function Warnings({ filters, categoryName, version, openId, hideWhenEmpty }: Props & { hideWhenEmpty?: boolean }) {
  const { t, i18n } = useTranslation();
  const { toast } = useApp();
  const list = useAsync(() => scam.warnings(clean(filters)), [JSON.stringify(filters), version, i18n.language]);
  const [open, setOpen] = useState<Warning | null>(null);

  useEffect(() => {
    if (openId) scam.warning(openId).then((r) => setOpen(r.item)).catch(() => undefined);
  }, [openId, i18n.language]);

  const share = async (w: Warning) => {
    const url = `${location.origin}/scam-dashboard?warning=${w.id}`;
    try {
      if (navigator.share) await navigator.share({ title: w.title, url });
      else {
        await navigator.clipboard.writeText(url);
        toast(t('scam.filters.copied'));
      }
    } catch {
      /* the visitor closed the share sheet */
    }
  };

  const meta = (w: Warning) => (
    <p className="mt-2 text-xs text-muted">
      {categoryName(w.category)} · {t(`scam.platforms.${w.platform}`)} · {dateOnly(w.published_at)} · {t('scam.warnings.by', { name: w.source_name })}
    </p>
  );

  // on the short page, an empty box only gets in the way
  if (hideWhenEmpty && !openId && !list.data?.items.length) return null;

  return (
    <Section id="warnings" title={t('scam.warnings.title')}>
      {list.error && !list.data ? (
        <ErrorState message={list.error} onRetry={list.retry} />
      ) : !list.data ? (
        <SkeletonLoader />
      ) : !list.data.items.length ? (
        <EmptyState icon={ShieldAlert} title={t('scam.warnings.none')} />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {list.data.items.map((w) => (
            <li key={w.id} className="flex flex-col rounded-xl border border-line p-4">
              <div className="flex flex-wrap gap-1">
                {w.pinned && <span className="inline-flex items-center gap-1 text-xs font-semibold text-link"><Pin className="size-3" aria-hidden />{t('scam.warnings.pinned')}</span>}
                <RiskBadge risk={w.risk} />
                <StatusBadge status={w.status} />
              </div>
              <h3 className="mt-2 font-semibold">{w.title}</h3>
              <p className="mt-1 line-clamp-3 text-sm text-muted">{w.description}</p>
              {meta(w)}
              <div className="mt-auto flex flex-wrap gap-2 pt-3">
                <Button variant="secondary" onClick={() => setOpen(w)}>{t('scam.warnings.details')}</Button>
                <Button variant="ghost" onClick={() => share(w)}><Share2 className="size-4" aria-hidden />{t('scam.warnings.share')}</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {open && (
        <Modal open title={open.title} onClose={() => setOpen(null)}>
          <div className="space-y-3 text-sm">
            <div className="flex flex-wrap gap-1"><RiskBadge risk={open.risk} /><StatusBadge status={open.status} /></div>
            <p className="whitespace-pre-line">{open.description}</p>
            {open.example && (
              <div><h3 className="font-semibold">{t('scam.warnings.example')}</h3><p className="mt-1 break-words rounded-xl border border-line bg-raised p-3">{open.example}</p></div>
            )}
            {open.signs.length > 0 && (
              <div><h3 className="font-semibold">{t('scam.warnings.signs')}</h3><ul className="list-disc pl-5">{open.signs.map((s) => <li key={s}>{s}</li>)}</ul></div>
            )}
            {open.actions.length > 0 && (
              <div><h3 className="font-semibold">{t('scam.warnings.actions')}</h3><ul className="list-disc pl-5">{open.actions.map((s) => <li key={s}>{s}</li>)}</ul></div>
            )}
            {meta(open)}
            <div className="flex flex-wrap gap-2">
              {open.source_url && (
                <a href={open.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 font-medium text-link">
                  {t('scam.warnings.source')}<ExternalLink className="size-4" aria-hidden />
                </a>
              )}
              <Button variant="secondary" onClick={() => share(open)}><Share2 className="size-4" aria-hidden />{t('scam.warnings.share')}</Button>
            </div>
          </div>
        </Modal>
      )}
    </Section>
  );
}

export const clean = (values: Record<string, string>) => Object.fromEntries(Object.entries(values).filter(([, v]) => v));
