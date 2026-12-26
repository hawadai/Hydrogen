/** Finds pages, kinds of scam and news stories from one box. */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { scam, type Story } from '../../services/scam';
import { Modal } from '../ui/feedback';
import { Input } from '../ui/primitives';
import { NO_FILTERS } from '../scam/Latest';
import { MORE } from './tools';
import type { SiteMessages } from '../../locales/site.en';

export function SearchDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const [news, setNews] = useState<Story[]>([]);
  const words = q.trim().toLowerCase();
  const long = words.length >= 2;

  useEffect(() => {
    setNews([]);
    if (words.length < 2) return;
    let current = true;
    const timer = window.setTimeout(() => {
      scam.latest({ ...NO_FILTERS, q: words }).then((r) => current && setNews(r.stories.slice(0, 5))).catch(() => undefined);
    }, 300);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [words]);

  const pages = [
    { to: '/', label: t('site.nav.home') },
    { to: '/scam-dashboard', label: t('site.nav.dashboard') },
    { to: '/academy', label: t('site.nav.learn') },
    { to: '/report-scam', label: t('site.nav.report') },
    { to: '/dashboard', label: t('nav.dashboard') },
    ...MORE.map((m) => ({ to: m.to, label: t(`nav.${m.key}`) })),
  ].filter((p) => long && p.label.toLowerCase().includes(words));
  const types = Object.entries(t('site.types.items', { returnObjects: true }) as SiteMessages['types']['items']).filter(
    ([, item]) => long && `${item.title} ${item.line}`.toLowerCase().includes(words),
  );
  const heading = 'mb-1 mt-4 text-xs font-semibold text-muted';
  const row = 'flex min-h-11 items-center rounded-xl px-3 py-1.5 text-sm hover:bg-raised';

  return (
    <Modal open title={t('site.search.title')} onClose={onClose}>
      <Input label={t('site.search.label')} type="search" data-autofocus maxLength={80} value={q} onChange={(e) => setQ(e.target.value)} />
      <div aria-live="polite">
        {!long && <p className="mt-3 text-sm text-muted">{t('site.search.hint')}</p>}
        {long && !pages.length && !types.length && !news.length && <p className="mt-3 text-sm text-muted">{t('site.search.none', { q: q.trim() })}</p>}
        {pages.length > 0 && (
          <>
            <h3 className={heading}>{t('site.search.pages')}</h3>
            <ul>{pages.map((p) => <li key={p.to}><Link to={p.to} onClick={onClose} className={row}>{p.label}</Link></li>)}</ul>
          </>
        )}
        {types.length > 0 && (
          <>
            <h3 className={heading}>{t('site.search.types')}</h3>
            <ul>{types.map(([key, item]) => <li key={key}><Link to={`/academy#type-${key}`} onClick={onClose} className={row}>{item.title}</Link></li>)}</ul>
          </>
        )}
        {news.length > 0 && (
          <>
            <h3 className={heading}>{t('site.search.news')}</h3>
            <ul>
              {news.map((s) => (
                <li key={s.id}>
                  <a href={s.url} target="_blank" rel="noopener noreferrer" className={row}>
                    <span>{s.title}<span className="block text-xs text-muted">{s.source}</span></span>
                  </a>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Modal>
  );
}
