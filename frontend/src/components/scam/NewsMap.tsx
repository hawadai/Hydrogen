/** Real news stories on the map of Nepal. Choose a province to read the ones that name a place in it. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { NewsData } from '../../services/scam';
import { dateOnly, number } from '../../utils/format';
import { NEPAL_PATHS, NEPAL_VIEWBOX } from '../../utils/nepalMap';
import { Section } from './shared';

// room for long province names at the edges
const [minX, minY, boxWidth, boxHeight] = NEPAL_VIEWBOX.split(' ').map(Number);
const WIDER = `${minX - 16} ${minY} ${boxWidth + 32} ${boxHeight}`;
const FILLS = ['var(--map1)', 'var(--map2)', 'var(--map3)', 'var(--map4)'];

export function NewsMap({ data }: { data: NewsData }) {
  const { t } = useTranslation();
  const [hovered, setHovered] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const byKey = new Map(data.provinces.map((p) => [p.key, p]));
  const max = Math.max(1, ...data.provinces.map((p) => p.count));
  const step = Math.ceil(max / FILLS.length);
  // until one is chosen, the province with the most news is shown
  const busiest = data.provinces.reduce((best, p) => (p.count > best.count ? p : best), data.provinces[0]);
  const key = picked ?? busiest?.key ?? 'bagmati';
  const shown = byKey.get(key);
  const name = (k: string) => t(`provinces.${k}`);
  const describe = (k: string) => `${name(k)}: ${t('site.provinceNews.stories', { total: byKey.get(k)?.count ?? 0 })}`;

  return (
    <Section id="province-news" title={t('site.provinceNews.title')} note={t('site.provinceNews.note')}>
      <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
        <div className="min-w-0">
          <svg viewBox={WIDER} className="h-auto w-full" role="group" aria-label={t('site.provinceNews.title')}>
            {Object.entries(NEPAL_PATHS).map(([k, shape]) => {
              const count = byKey.get(k)?.count ?? 0;
              const on = k === (hovered ?? key);
              return (
                <path
                  key={k}
                  d={shape.d}
                  fill={count ? FILLS[Math.min(FILLS.length - 1, Math.floor((count - 1) / step))] : 'var(--raised)'}
                  stroke={on ? 'var(--fg)' : 'var(--unknown)'}
                  strokeWidth={on ? 3 : 1}
                  tabIndex={0}
                  role="button"
                  aria-label={describe(k)}
                  aria-pressed={key === k}
                  className="cursor-pointer outline-none"
                  onMouseEnter={() => setHovered(k)}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => setHovered(k)}
                  onBlur={() => setHovered(null)}
                  onClick={() => setPicked(k)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setPicked(k);
                    }
                  }}
                >
                  <title>{describe(k)}</title>
                </path>
              );
            })}
            {Object.entries(NEPAL_PATHS).map(([k, shape]) => (
              <text key={k} x={shape.x} y={shape.y} textAnchor="middle" fontWeight="600" fill="var(--fg)" stroke="var(--card)" strokeWidth="3" paintOrder="stroke" className="pointer-events-none text-[15px] max-sm:text-[20px]">
                {name(k)} {byKey.get(k)?.count ? number(byKey.get(k)!.count) : ''}
              </text>
            ))}
          </svg>
          <p className="mt-2 text-xs text-muted">{t('site.provinceNews.located', { located: data.located, total: data.total })}</p>
        </div>
        <div className="glass min-w-0 rounded-2xl p-4 text-sm" aria-live="polite">
          <h3 className="text-base font-semibold">{name(key)}</h3>
          <p className="text-muted">{t('site.provinceNews.stories', { total: shown?.count ?? 0 })}</p>
          {!shown?.stories.length ? (
            <p className="mt-3 text-muted">{t('site.provinceNews.none')}</p>
          ) : (
            <ul className="mt-2 max-h-80 divide-y divide-line overflow-y-auto">
              {shown.stories.map((s) => (
                <li key={s.id}>
                  <a href={s.url} target="_blank" rel="noopener noreferrer" className="block py-3 hover:text-link">
                    <span className="font-medium">{s.title}</span>
                    <span className="mt-0.5 block text-xs text-muted">{s.source}{s.date && `, ${dateOnly(s.date)}`}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Section>
  );
}
