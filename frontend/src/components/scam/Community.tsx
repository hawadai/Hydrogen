/** Charts, map, names and messages from visitors' reports. Closed until asked for, so it never crowds the news. */
import { ChevronDown } from 'lucide-react';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { useAsync } from '../../hooks/useAsync';
import { scam, type Meta } from '../../services/scam';
import { ErrorState, SkeletonLoader } from '../ui/feedback';
import { cx } from '../ui/primitives';
import { Brands } from './Brands';
import { Categories } from './Categories';
import { FILTER_KEYS, Filters, type FilterKey, type FilterValues } from './Filters';
import { Messages } from './Messages';
import { Overview } from './Overview';
import { ProvinceMap } from './ProvinceMap';
import { Trends } from './Trends';
import { clean } from './Warnings';

const HASHES = ['#community', '#trends', '#map', '#categories', '#brands', '#messages'];

function Reports({ meta, version, values, onChange, onReset }: { meta: Meta; version: number; values: FilterValues; onChange: (key: FilterKey, value: string) => void; onReset: () => void }) {
  const { t } = useTranslation();
  const [bucket, setBucket] = useState('');
  const query = { ...clean(values), ...(bucket && { bucket }) };
  const data = useAsync(() => scam.data(query), [JSON.stringify(query), version]);
  const names = new Map(meta.categories.map((c) => [c.slug, c.name]));
  const categoryName = (slug: string) => names.get(slug) ?? slug;

  return (
    <div className="space-y-10">
      <Filters meta={meta} values={values} onChange={onChange} onReset={onReset} />
      {data.error && !data.data ? (
        <ErrorState message={data.error} onRetry={data.retry} />
      ) : !data.data ? (
        <SkeletonLoader lines={8} />
      ) : (
        <>
          {data.data.suppressed && <p role="status" className="rounded-2xl border border-line p-4 text-sm">{t('scam.suppressed', { min: data.data.min_group })}</p>}
          <Overview data={data.data} categoryName={categoryName} />
          <Trends data={data.data} bucket={bucket || data.data.range.bucket} onBucket={setBucket} categoryName={categoryName} />
          <ProvinceMap data={data.data} categoryName={categoryName} selected={values.province} onFilter={(p) => onChange('province', p)} />
          <Categories meta={meta} ranked={data.data.categories} />
          <Brands meta={meta} ranked={data.data.brands} />
          <Messages filters={{ q: values.q, category: values.category, lang: values.language }} categoryName={categoryName} version={version} />
        </>
      )}
    </div>
  );
}

export default function Community({ meta, version, hash }: { meta: Meta; version: number; hash: string }) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const values = Object.fromEntries(FILTER_KEYS.map((key) => [key, params.get(key) ?? ''])) as FilterValues;
  // a shared link with filters, or one pointing inside, arrives with the section open
  const [open, setOpen] = useState(() => HASHES.includes(hash) || FILTER_KEYS.some((key) => params.has(key)));

  const onChange = useCallback(
    (key: FilterKey, value: string) =>
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          if (value) next.set(key, value);
          else next.delete(key);
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );
  const onReset = () => setParams({}, { replace: true });

  return (
    <section id="community" aria-labelledby="community-title" className="scroll-mt-24 border-t border-line pt-8 sm:pt-10">
      <h2 id="community-title">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 text-left text-xl font-semibold sm:text-2xl">
          {t('site.board.community')}
          <ChevronDown className={cx('size-5 shrink-0 transition-transform duration-200 ease-out', open && 'rotate-180')} aria-hidden />
        </button>
      </h2>
      <p className="max-w-2xl text-sm text-muted">{t('site.board.communityNote')}</p>
      {open && (
        <div className="mt-6">
          <Reports meta={meta} version={version} values={values} onChange={onChange} onReset={onReset} />
        </div>
      )}
    </section>
  );
}
