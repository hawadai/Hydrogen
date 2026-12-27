import { Flag, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CategoryChart, TrendChart } from '../components/reports/LazyCharts';
import { ReportCard } from '../components/reports/ReportCard';
import { ReportForm } from '../components/reports/ReportForm';
import { EmptyState, ErrorState, Modal, SkeletonLoader } from '../components/ui/feedback';
import { Button, Card, cx, Input, Select } from '../components/ui/primitives';
import { useAsync } from '../hooks/useAsync';
import { api } from '../services/api';
import { CATEGORIES, PROVINCES, type Category, type Province } from '../types/api';

export default function Reports() {
  const { t } = useTranslation();
  const [demo, setDemo] = useState(false);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [category, setCategory] = useState<Category | ''>('');
  const [province, setProvince] = useState<Province | ''>('');
  const [sort, setSort] = useState('newest');
  const [limit, setLimit] = useState(12);
  const [modal, setModal] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const id = window.setTimeout(() => setQ(search.trim()), 300);
    return () => window.clearTimeout(id);
  }, [search]);

  const list = useAsync(
    () => api.reports({ q: q || undefined, category: category || undefined, province: province || undefined, sort, demo, limit }),
    [q, category, province, sort, demo, limit, version],
  );
  const stats = useAsync(() => api.stats(demo), [demo, version]);
  const filtered = Boolean(q || category || province);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="page-title">{t('reports.title')}</h1>
          <p className="mt-1 text-muted">{t('reports.desc')}</p>
        </div>
        <Button onClick={() => setModal(true)}>
          <Plus className="size-4" aria-hidden />
          {t('nav.report')}
        </Button>
      </header>

      <div role="group" aria-label={t('common.demoData')} className="inline-flex rounded-xl border border-line p-1">
        {[false, true].map((value) => (
          <button key={String(value)} type="button" aria-pressed={demo === value} onClick={() => { setDemo(value); setLimit(12); }} className={cx('min-h-10 cursor-pointer rounded-lg px-4 text-sm font-semibold', demo === value ? 'bg-primary text-on-primary' : 'text-muted')}>
            {t(value ? 'reports.demo' : 'reports.real')}
          </button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Input label={t('reports.searchLabel')} type="search" value={search} maxLength={100} onChange={(e) => setSearch(e.target.value)} />
        <Select label={t('reports.category')} value={category} onChange={(e) => setCategory(e.target.value as Category | '')} options={[{ value: '', label: t('common.all') }, ...CATEGORIES.map((v) => ({ value: v, label: t(`categories.${v}`) }))]} />
        <Select label={t('reports.province')} value={province} onChange={(e) => setProvince(e.target.value as Province | '')} options={[{ value: '', label: t('common.all') }, ...PROVINCES.map((v) => ({ value: v, label: t(`provinces.${v}`) }))]} />
        <Select label={t('reports.sort')} value={sort} onChange={(e) => setSort(e.target.value)} options={[{ value: 'newest', label: t('reports.newest') }, { value: 'oldest', label: t('reports.oldest') }]} />
      </div>

      {list.error ? (
        <ErrorState message={list.error} onRetry={list.retry} />
      ) : !list.data ? (
        <SkeletonLoader lines={8} />
      ) : list.data.items.length === 0 ? (
        <Card>
          {filtered ? (
            <EmptyState icon={Flag} title={t('reports.noMatch')}>
              <Button variant="secondary" onClick={() => { setSearch(''); setCategory(''); setProvince(''); }}>
                {t('common.clear')}
              </Button>
            </EmptyState>
          ) : (
            <EmptyState icon={Flag} title={t('reports.empty')} text={t('reports.emptyText')}>
              <Button onClick={() => setModal(true)}>{t('nav.report')}</Button>
              <Button variant="secondary" onClick={() => setDemo(true)}>
                {t('reports.showDemo')}
              </Button>
            </EmptyState>
          )}
        </Card>
      ) : (
        <>
          <p className="text-sm text-muted" aria-live="polite">
            {t('reports.total', { count: list.data.total })}
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            {list.data.items.map((r) => (
              <ReportCard key={r.id} report={r} />
            ))}
          </div>
          {list.data.total > list.data.items.length && limit < 50 && (
            <Button variant="secondary" onClick={() => setLimit(Math.min(limit + 12, 50))} disabled={list.loading}>
              {t('reports.more')}
            </Button>
          )}
        </>
      )}

      {/* last on the page: it arrives late and would push the search boxes away */}
      {stats.data && stats.data.total > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="min-w-0">
            <CategoryChart stats={stats.data} />
          </Card>
          <Card className="min-w-0">
            <TrendChart stats={stats.data} />
          </Card>
        </div>
      )}

      <Modal open={modal} title={t('nav.report')} onClose={() => setModal(false)}>
        <ReportForm
          onSubmitted={() => {
            setDemo(false);
            setVersion((v) => v + 1);
          }}
        />
      </Modal>
    </div>
  );
}
