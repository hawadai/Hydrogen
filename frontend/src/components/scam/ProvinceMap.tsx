import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { DashboardData, ProvinceStat } from '../../services/scam';
import { NEPAL_PATHS, NEPAL_VIEWBOX } from '../../utils/nepalMap';
import { number, rupees } from '../../utils/format';
import { Button } from '../ui/primitives';
import { Section } from './shared';

// room for long province names at the edges
const [minX, minY, boxWidth, boxHeight] = NEPAL_VIEWBOX.split(' ').map(Number);
const WIDER = `${minX - 16} ${minY} ${boxWidth + 32} ${boxHeight}`;

const FILLS = ['var(--map1)', 'var(--map2)', 'var(--map3)', 'var(--map4)'];

interface Props {
  data: DashboardData;
  categoryName: (slug: string) => string;
  selected: string;
  onFilter: (province: string) => void;
}

export function ProvinceMap({ data, categoryName, selected, onFilter }: Props) {
  const { t } = useTranslation();
  const [active, setActive] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const provinces = data.provinces;
  if (!provinces) {
    return (
      <Section id="map" title={t('scam.map.title')}>
        <p className="text-sm text-muted">{t('scam.map.unavailable')}</p>
      </Section>
    );
  }
  const byKey = new Map(provinces.map((p) => [p.key, p]));
  const counted = provinces.some((p) => !p.suppressed && p.count);
  const max = Math.max(1, ...provinces.map((p) => p.count ?? 0));
  const step = Math.ceil(max / 4);
  const fill = (p?: ProvinceStat) => (!p || p.suppressed ? 'url(#hidden)' : FILLS[Math.min(3, Math.floor(((p.count ?? 1) - 1) / step))]);
  const shown = byKey.get(active ?? picked ?? (selected || ''));
  const name = (key: string) => t(`provinces.${key}`);
  const describe = (p: ProvinceStat) => `${name(p.key)}: ${p.suppressed ? t('scam.map.notShown') : `${t('scam.map.count')} ${number(p.count ?? 0)}`}`;

  return (
    <Section id="map" title={t('scam.map.title')} note={t('scam.map.note')}>
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <div className="min-w-0">
          <svg viewBox={WIDER} className="h-auto w-full" role="group" aria-label={t('scam.map.title')}>
            <defs>
              <pattern id="hidden" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="8" height="8" fill="var(--raised)" />
                <line x1="0" y1="0" x2="0" y2="8" stroke="var(--unknown)" strokeWidth="2" opacity="0.5" />
              </pattern>
            </defs>
            {Object.entries(NEPAL_PATHS).map(([key, shape]) => {
              const p = byKey.get(key);
              const on = key === (active ?? picked ?? selected);
              return (
                <path
                  key={key}
                  d={shape.d}
                  fill={fill(p)}
                  stroke={on ? 'var(--fg)' : 'var(--card)'}
                  strokeWidth={on ? 3 : 2}
                  tabIndex={0}
                  role="button"
                  aria-label={p ? describe(p) : name(key)}
                  aria-pressed={picked === key}
                  className="cursor-pointer outline-none"
                  onMouseEnter={() => setActive(key)}
                  onMouseLeave={() => setActive(null)}
                  onFocus={() => setActive(key)}
                  onBlur={() => setActive(null)}
                  onClick={() => setPicked(key)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setPicked(key);
                    }
                  }}
                >
                  <title>{p ? describe(p) : name(key)}</title>
                </path>
              );
            })}
            {Object.entries(NEPAL_PATHS).map(([key, shape]) => (
              <text key={key} x={shape.x} y={shape.y} textAnchor="middle" fontWeight="600" fill="var(--fg)" stroke="var(--card)" strokeWidth="3" paintOrder="stroke" className="pointer-events-none text-[15px] max-sm:text-[25px]">
                {name(key)}
              </text>
            ))}
          </svg>
          <ul className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            {counted && <li className="font-medium">{t('scam.map.legend')}:</li>}
            {counted && FILLS.map((color, i) => {
              const low = i * step + 1;
              return low > max ? null : (
                <li key={color} className="flex items-center gap-1">
                  <span aria-hidden className="size-3 rounded-sm" style={{ background: color }} />
                  {Math.min(max, (i + 1) * step) === low ? number(low) : `${number(low)}–${number(Math.min(max, (i + 1) * step))}`}
                </li>
              );
            })}
            <li className="flex items-center gap-1">
              <span aria-hidden className="size-3 rounded-sm border border-line" style={{ background: 'repeating-linear-gradient(45deg, var(--raised) 0 2px, var(--unknown) 2px 3px)' }} />
              {t('scam.map.hidden', { min: data.min_group })}
            </li>
          </ul>
        </div>
        <div className="rounded-xl border border-line p-4 text-sm" aria-live="polite">
          {!shown ? (
            <p className="text-muted">{t('scam.map.select')}</p>
          ) : (
            <>
              <h3 className="text-base font-bold">{name(shown.key)}</h3>
              {shown.suppressed ? (
                <p className="mt-1 text-muted">{t('scam.map.hidden', { min: data.min_group })}</p>
              ) : (
                <dl className="mt-2 space-y-1.5">
                  {([
                    [t('scam.map.count'), number(shown.count ?? 0)],
                    [t('scam.map.verified'), shown.verified === null ? t('scam.map.notShown') : number(shown.verified)],
                    [t('scam.map.loss'), shown.loss === null ? t('scam.map.notShown') : rupees(shown.loss)],
                    [t('scam.map.top'), shown.top ? categoryName(shown.top) : t('scam.map.notShown')],
                  ] as const).map(([term, value]) => (
                    <div key={term} className="flex justify-between gap-3">
                      <dt className="text-muted">{term}</dt>
                      <dd className="text-right font-semibold">{value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              <Button variant="secondary" className="mt-3 w-full" onClick={() => onFilter(shown.key)}>{t('scam.map.filter')}</Button>
            </>
          )}
        </div>
      </div>
      <details className="mt-3 text-sm">
        <summary className="min-h-11 cursor-pointer py-2 font-medium text-muted">{t('scam.map.compare')}</summary>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[30rem] text-left">
            <thead>
              <tr className="border-b border-line">
                {[t('scam.filters.province'), t('scam.map.count'), t('scam.map.verified'), t('scam.map.loss'), t('scam.map.top')].map((h) => <th key={h} className="py-1 pr-3 font-medium">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {provinces.map((p) => (
                <tr key={p.key} className="border-b border-line/60">
                  <td className="py-1.5 pr-3">{name(p.key)}</td>
                  <td className="py-1.5 pr-3 tabular-nums">{p.count === null ? '–' : number(p.count)}</td>
                  <td className="py-1.5 pr-3 tabular-nums">{p.verified === null ? '–' : number(p.verified)}</td>
                  <td className="py-1.5 pr-3 tabular-nums">{p.loss === null ? '–' : rupees(p.loss)}</td>
                  <td className="py-1.5 pr-3">{p.top ? categoryName(p.top) : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </Section>
  );
}
