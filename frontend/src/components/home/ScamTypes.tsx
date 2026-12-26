/** Twelve tricks, one line each. Choosing one opens how it works, a made-up message and what to do. */
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Siren } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import type { SiteMessages } from '../../locales/site.en';
import type { Meta } from '../../services/scam';
import { ButtonLink, cx } from '../ui/primitives';
import { iconFor } from './icons';
import { Marked } from './Marked';

type Types = SiteMessages['types'];

function Detail({ slug, message, after, meta }: { slug: string; message: string; after: string; meta: Meta | null }) {
  const { t } = useTranslation();
  // how, signs and tips come from the server's category list; "pressure and manipulation" is not one of them
  const known = slug === 'social' ? (t('site.types.social', { returnObjects: true }) as Types['social']) : meta?.categories.find((c) => c.slug === slug);
  const head = 'text-sm font-semibold';
  return (
    <div className="grid gap-5 px-5 pb-5 text-sm md:grid-cols-2">
      <div className="space-y-4">
        {known && (
          <div>
            <h4 className={head}>{t('site.types.how')}</h4>
            <p className="mt-1 text-muted">{known.how}</p>
          </div>
        )}
        <div>
          <h4 className={cx(head, 'mb-1.5')}>{t('site.types.message')}</h4>
          <Marked text={message} />
          <p className="mt-1 text-xs text-muted">{t('site.types.fake')}</p>
        </div>
      </div>
      <div className="space-y-4">
        {known && known.signs.length > 0 && (
          <div>
            <h4 className={cx(head, 'text-high')}>{t('site.types.signs')}</h4>
            <ul className="mt-1 list-disc pl-5">{known.signs.map((s) => <li key={s}>{s}</li>)}</ul>
          </div>
        )}
        {known && known.tips.length > 0 && (
          <div>
            <h4 className={head}>{t('site.types.protect')}</h4>
            <ul className="mt-1 list-disc pl-5">{known.tips.map((s) => <li key={s}>{s}</li>)}</ul>
          </div>
        )}
        <div>
          <h4 className={head}>{t('site.types.after')}</h4>
          <p className="mt-1 text-muted">{after}</p>
          <ButtonLink to="/emergency" variant="danger" className="mt-3"><Siren className="size-4" aria-hidden />{t('site.types.emergency')}</ButtonLink>
        </div>
      </div>
    </div>
  );
}

export function ScamTypes({ meta }: { meta: Meta | null }) {
  const { t } = useTranslation();
  const { hash } = useLocation();
  const items = Object.entries(t('site.types.items', { returnObjects: true }) as Types['items']);
  const [open, setOpen] = useState<string | null>(null);

  // search results link straight to one kind of scam
  useEffect(() => {
    const slug = hash.startsWith('#type-') ? hash.slice(6) : null;
    if (!slug) return;
    setOpen(slug);
    const timer = window.setTimeout(() => document.getElementById(`type-${slug}`)?.scrollIntoView(), 150);
    return () => window.clearTimeout(timer);
  }, [hash]);

  return (
    <ul className="grid grid-flow-row-dense items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(([slug, item]) => {
        const Icon = iconFor(slug);
        const active = open === slug;
        return (
          <li key={slug} id={`type-${slug}`} className={cx('scroll-mt-24 rounded-2xl border transition-colors duration-300', active ? 'glass sm:col-span-2 lg:col-span-3' : 'border-line hover:border-electric hover:bg-raised/60')}>
            <button type="button" aria-expanded={active} onClick={() => setOpen(active ? null : slug)} className="group flex w-full cursor-pointer items-start gap-3 p-5 text-left">
              <Icon className="mt-0.5 size-5 shrink-0 text-link transition-transform duration-200 group-hover:-translate-y-0.5" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold sm:text-lg">{item.title}</span>
                <span className="mt-0.5 block text-sm text-muted">{item.line}</span>
              </span>
              <ChevronDown className={cx('mt-1 size-4 shrink-0 text-muted transition-transform duration-300', active && 'rotate-180')} aria-hidden />
            </button>
            <AnimatePresence initial={false}>
              {active && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3 }} className="overflow-hidden">
                  <Detail slug={slug} message={item.message} after={item.after} meta={meta} />
                </motion.div>
              )}
            </AnimatePresence>
          </li>
        );
      })}
    </ul>
  );
}
