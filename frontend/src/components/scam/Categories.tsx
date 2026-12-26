import { ExternalLink, GraduationCap, Siren } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAsync } from '../../hooks/useAsync';
import { scam, type CategoryInfo, type Meta, type Ranked } from '../../services/scam';
import { number, percent } from '../../utils/format';
import { Modal } from '../ui/feedback';
import { ButtonLink } from '../ui/primitives';
import { RiskBadge, Section, StatusBadge } from './shared';

export const CYBER_BUREAU = 'https://cyberbureau.nepalpolice.gov.np/';

export function ChangeNote({ row }: { row: Ranked }) {
  const { t } = useTranslation();
  if (row.change === null) return <span className="text-xs text-muted">{t('scam.categories.fresh')}</span>;
  const key = row.change > 0 ? 'up' : row.change < 0 ? 'down' : 'flat';
  return <span className="text-xs text-muted">{row.change > 0 ? '▲ ' : row.change < 0 ? '▼ ' : ''}{t(`scam.categories.${key}`, { value: number(Math.abs(row.change)) })}</span>;
}

function List({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h3 className="font-semibold">{title}</h3>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">{items.map((i) => <li key={i}>{i}</li>)}</ul>
    </div>
  );
}

function CategoryDetail({ info, row }: { info: CategoryInfo; row?: Ranked }) {
  const { t, i18n } = useTranslation();
  const warnings = useAsync(() => scam.warnings({ category: info.slug, limit: 3 }), [info.slug, i18n.language]);
  const examples = useAsync(() => scam.messages({ category: info.slug, limit: 3 }), [info.slug, i18n.language]);
  return (
    <div className="space-y-4 text-sm">
      {row && (
        <p className="rounded-xl border border-line p-3">
          {t('scam.detail.stats')}: <strong>{t('scam.categories.reports', { total: number(row.count) })}</strong> · {number(row.percent)}% · <ChangeNote row={row} />
        </p>
      )}
      <div>
        <h3 className="font-semibold">{t('scam.detail.how')}</h3>
        <p className="mt-1">{info.how}</p>
      </div>
      {info.example && (
        <div>
          <h3 className="font-semibold">{t('scam.detail.example')}</h3>
          <p className="mt-1 rounded-xl border border-dashed border-line bg-raised p-3">{info.example}</p>
        </div>
      )}
      <List title={t('scam.detail.signs')} items={info.signs} />
      <List title={t('scam.detail.tips')} items={info.tips} />
      <div>
        <h3 className="font-semibold">{t('scam.detail.warnings')}</h3>
        {warnings.data?.items.length ? (
          <ul className="mt-1 space-y-2">
            {warnings.data.items.map((w) => (
              <li key={w.id} className="rounded-xl border border-line p-3">
                <p className="font-medium">{w.title}</p>
                <div className="mt-1 flex flex-wrap gap-1"><RiskBadge risk={w.risk} /><StatusBadge status={w.status} /></div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-muted">{t('scam.detail.noWarnings')}</p>
        )}
      </div>
      <div>
        <h3 className="font-semibold">{t('scam.detail.anonymised')}</h3>
        {examples.data?.items.length ? (
          <ul className="mt-1 space-y-2">{examples.data.items.map((m) => <li key={m.id} className="break-words rounded-xl border border-line p-3">{m.text}</li>)}</ul>
        ) : (
          <p className="mt-1 text-muted">{t('scam.detail.noExamples')}</p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <ButtonLink to="/report-scam" state={{ category: info.slug }}>{t('scam.detail.report')}</ButtonLink>
        <ButtonLink to="/academy" variant="secondary"><GraduationCap className="size-4" aria-hidden />{t('scam.detail.quiz')}</ButtonLink>
        <ButtonLink to="/emergency" variant="danger"><Siren className="size-4" aria-hidden />{t('scam.detail.after')}</ButtonLink>
      </div>
      <a href={CYBER_BUREAU} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 font-medium text-link">
        {t('scam.detail.police')}<ExternalLink className="size-4" aria-hidden />
      </a>
    </div>
  );
}

export function Categories({ meta, ranked }: { meta: Meta; ranked: Ranked[] }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<string | null>(null);
  const info = new Map(meta.categories.map((c) => [c.slug, c]));
  const selected = open ? info.get(open) : undefined;
  const max = ranked[0]?.count ?? 1;
  const rest = meta.categories.filter((c) => !ranked.some((r) => r.key === c.slug));
  return (
    <Section id="categories" title={t('scam.categories.title')}>
      {ranked.length > 0 ? (
        <ol className="space-y-2">
          {ranked.map((row) => (
            <li key={row.key}>
              <button type="button" onClick={() => setOpen(row.key)} className="w-full cursor-pointer rounded-xl border border-line p-3 text-left transition-colors hover:border-electric">
                <span className="flex items-center gap-2">
                  <span aria-hidden className="text-xl">{info.get(row.key)?.icon ?? '🚨'}</span>
                  <span className="min-w-0 flex-1 font-medium">{info.get(row.key)?.name ?? row.key}</span>
                  <span className="text-right text-sm tabular-nums"><strong>{number(row.count)}</strong> <span className="text-muted">({number(row.percent)}%)</span></span>
                </span>
                <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-raised">
                  <span className="block h-full rounded-full bg-electric transition-[width] duration-700 motion-reduce:transition-none" style={{ width: `${(row.count * 100) / max}%` }} />
                </span>
                <span className="mt-1 block"><ChangeNote row={row} />{row.change !== null && <span className="sr-only"> {percent(row.change)}</span>}</span>
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted">{t('scam.categories.none')}</p>
      )}
      <h3 className="mb-2 mt-4 text-sm font-semibold">{t('scam.categories.learn')}</h3>
      <ul className="flex flex-wrap gap-2">
        {rest.map((c) => (
          <li key={c.slug}>
            <button type="button" onClick={() => setOpen(c.slug)} className="min-h-10 cursor-pointer rounded-full border border-line px-3 text-sm text-muted hover:border-electric hover:text-fg">
              <span aria-hidden>{c.icon}</span> {c.name}
            </button>
          </li>
        ))}
      </ul>
      {selected && (
        <Modal open title={`${selected.icon} ${selected.name}`} onClose={() => setOpen(null)}>
          <CategoryDetail info={selected} row={ranked.find((r) => r.key === selected.slug)} />
        </Modal>
      )}
    </Section>
  );
}
