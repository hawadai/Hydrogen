import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAsync } from '../../hooks/useAsync';
import { scam, type BrandInfo, type Meta, type Ranked } from '../../services/scam';
import { number } from '../../utils/format';
import { Modal } from '../ui/feedback';
import { ChangeNote } from './Categories';
import { RiskBadge, Section } from './shared';

function BrandDetail({ brand, row }: { brand: BrandInfo; row?: Ranked }) {
  const { t, i18n } = useTranslation();
  const warnings = useAsync(() => scam.warnings({ brand: brand.slug, limit: 3 }), [brand.slug, i18n.language]);
  const news = useAsync(() => scam.articles({ brand: brand.slug, limit: 3 }), [brand.slug]);
  return (
    <div className="space-y-4 text-sm">
      <p className="rounded-xl border border-line p-3">{t('scam.brands.note')}</p>
      {row && (
        <p>
          <strong>{t('scam.categories.reports', { count: row.count, total: number(row.count) })}</strong> · {t('scam.detail.share', { value: number(row.percent) })} · <ChangeNote row={row} />
        </p>
      )}
      <div>
        <h3 className="font-semibold">{t('scam.detail.methods')}</h3>
        <ul className="mt-1 list-disc pl-5">{brand.methods.map((m) => <li key={m}>{m}</li>)}</ul>
      </div>
      <div>
        <h3 className="font-semibold">{t('scam.detail.tips')}</h3>
        <ul className="mt-1 list-disc pl-5">{brand.precautions.map((m) => <li key={m}>{m}</li>)}</ul>
      </div>
      <div>
        <h3 className="font-semibold">{t('scam.detail.warnings')}</h3>
        {warnings.data?.items.length ? (
          <ul className="mt-1 space-y-2">{warnings.data.items.map((w) => <li key={w.id} className="rounded-xl border border-line p-3"><p className="mb-1 font-medium">{w.title}</p><RiskBadge risk={w.risk} /></li>)}</ul>
        ) : (
          <p className="mt-1 text-muted">{t('scam.detail.noWarnings')}</p>
        )}
      </div>
      {news.data && news.data.items.length > 0 && (
        <div>
          <h3 className="font-semibold">{t('scam.detail.activity')}</h3>
          <ul className="mt-1 space-y-1">{news.data.items.map((a) => <li key={a.id}><a className="text-link underline" href={a.url} target="_blank" rel="noopener noreferrer">{a.title}</a> <span className="text-muted">({a.source})</span></li>)}</ul>
        </div>
      )}
      {brand.official_url && (
        <a href={brand.official_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 font-medium text-link">
          {t('scam.detail.official')}<ExternalLink className="size-4" aria-hidden />
        </a>
      )}
    </div>
  );
}

export function Brands({ meta, ranked }: { meta: Meta; ranked: Ranked[] }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<string | null>(null);
  const info = new Map(meta.brands.map((b) => [b.slug, b]));
  const selected = open ? info.get(open) : undefined;
  const rest = meta.brands.filter((b) => b.slug !== 'other' && !ranked.some((r) => r.key === b.slug));
  return (
    <Section id="brands" title={t('scam.brands.title')} note={t('scam.brands.note')}>
      {ranked.length > 0 ? (
        <ol className="space-y-1.5">
          {ranked.map((row, i) => (
            <li key={row.key}>
              <button type="button" onClick={() => setOpen(row.key)} className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl border border-line px-3 py-2 text-left hover:border-electric">
                <span className="w-5 text-sm text-muted tabular-nums">{number(i + 1)}</span>
                <span className="min-w-0 flex-1"><span className="block font-medium">{info.get(row.key)?.name ?? row.key}</span><ChangeNote row={row} /></span>
                <span className="text-sm tabular-nums"><strong>{number(row.count)}</strong> <span className="text-muted">({number(row.percent)}%)</span></span>
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted">{t('scam.brands.none')}</p>
      )}
      <h3 className="mb-2 mt-4 text-sm font-semibold">{t('scam.brands.others')}</h3>
      <ul className="flex flex-wrap gap-2">
        {rest.map((b) => (
          <li key={b.slug}><button type="button" onClick={() => setOpen(b.slug)} className="min-h-10 cursor-pointer rounded-full border border-line px-3 text-sm text-muted hover:border-electric hover:text-fg">{b.name}</button></li>
        ))}
      </ul>
      {selected && (
        <Modal open title={selected.name} onClose={() => setOpen(null)}>
          <BrandDetail brand={selected} row={ranked.find((r) => r.key === selected.slug)} />
        </Modal>
      )}
    </Section>
  );
}
