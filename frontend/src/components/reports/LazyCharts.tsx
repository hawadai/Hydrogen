/** The chart library is large, so the page opens first and the chart follows into the space kept for it. */
import { lazy, Suspense } from 'react';
import type { Stats } from '../../types/api';

const charts = () => import('./Charts');
const Category = lazy(() => charts().then((m) => ({ default: m.CategoryChart })));
const Trend = lazy(() => charts().then((m) => ({ default: m.TrendChart })));

/** Title, chart and the "show as table" line. */
const Space = ({ height }: { height: number }) => <div aria-hidden className="animate-pulse rounded-xl bg-raised/60" style={{ height: height + 88 }} />;

export const CategoryChart = ({ stats }: { stats: Stats }) => (
  <Suspense fallback={<Space height={stats.by_category.length * 34 + 10} />}>
    <Category stats={stats} />
  </Suspense>
);

export const TrendChart = ({ stats }: { stats: Stats }) => (
  <Suspense fallback={<Space height={220} />}>
    <Trend stats={stats} />
  </Suspense>
);
